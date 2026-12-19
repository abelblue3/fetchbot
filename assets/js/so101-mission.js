/* Full-mission simulation: the TurtleBot + SO-101 runs our mission state machine
   (mobile_manipulation/state_machine.py on branch servo-backup) on an open floor.

   What the robot knows comes only from its wrist camera, as on the real robot:
   - a virtual camera rides on the camera box with the real intrinsics (cam_wrist.yaml) and
     renders the scene at 10 Hz;
   - the "detector" takes the plushie's visible pixels in that image (a stand-in for
     YOLO-World: occlusion, leaving the frame and getting small far away all apply), boxes
     them and applies yolo_world.yaml's rules (min area, jaw masks, aspect, size);
   - the box center is back-projected through the intrinsics and intersected with the plane
     z = object_height / 2 using the camera pose at the image's time (yolo_world_node);
   - the mission samples, filters and acts on those estimates exactly as the node does.
   No step reads the plushie's true position, except the gripper itself: at "close" the
   plushie is held only if it really is between the jaws.
   Numbers come from window.ROBOT (robot-params.js), each tagged with its pipeline.yaml key.
   window.SO101Mission exposes hooks for tests. */
import * as THREE from "three";
import { sim } from "./so101-sim.js?v=20261216"; // same URL as simulation.html's script tag: one shared instance

const R = window.ROBOT;
const M = R.mission, SV = R.servo, PO = R.poses, VI = R.vision, CAM = R.camera, G = R.gripper;
const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const deg = (r) => (r * 180) / Math.PI;
const ARM = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex", "wrist_roll"];

/* ---------- constants ---------- */
const PHYS_DT = 0.02; // s, integration step
const TICK = 0.1; // s, the node's 10 Hz timers (servo, turn, sampling)
const H_OBJ = R.objectHeight; // 0.063 m: detector plane at H_OBJ / 2
const PLUSH_SCALE = 2.33; // the sim's plushie scaled to ~8 × 7 × 6.3 cm (real: ~10 × 6.3 cm)
const FLOOR_HALF = 1.75; // m, the open floor is 3.5 × 3.5 m
const NAV = { v: 0.2, w: 1.0, xyTol: M.xyTol, yawTol: 0.25 }; // Nav2 stand-in (TB3 limits; yaw tol = Nav2 default)
const SPIN_W = 0.8; // rad/s, Nav2 Spin
const GRIP_MOVE = 1.0; // s, gripper open/close
const REAL_HOLD = -0.55; // real servo reading when the jaws stop on the plush (> −0.909: holding)
const CAM_W = 320, CAM_H = 180; // rendered at half of 640 × 360; intrinsics scaled to match
const SCALE = CAM.width / CAM_W;

const S = {
  IDLE: "IDLE", PERCEIVE: "PERCEIVE_OBJECT", STANDOFF: "COMPUTE_STANDOFF", APPROACH: "NAV2_APPROACH",
  IK: "COMPUTE_ARM_IK", GRASP: "EXECUTE_GRASP", DELIVER: "NAV2_DELIVER", DONE: "IDLE (done)", FAILED: "FAILED",
};
const STATE_LIST = [S.PERCEIVE, S.STANDOFF, S.APPROACH, S.IK, S.GRASP, S.DELIVER];

/* ---------- ports of servo_backup.py and geometry.py (same names, same math) ---------- */
export function bearingError(robotXy, robotYaw, blockXy, back = true) {
  const dx = blockXy[0] - robotXy[0], dy = blockXy[1] - robotXy[1];
  const dist = Math.hypot(dx, dy);
  const ahead = Math.atan2(dy, dx) - robotYaw;
  return [dist, wrap(back ? ahead - Math.PI : ahead)];
}
export function servoCommand(dist, err, p, back = true) {
  let w = Math.max(-p.wMax, Math.min(p.wMax, p.kw * err));
  const dErr = dist - p.stopDist;
  const atGoal = Math.abs(dErr) <= p.distTol && Math.abs(err) <= p.angleTol;
  let speed;
  if (Math.abs(dErr) <= p.distTol || Math.abs(err) > p.turnFirst) speed = 0;
  else {
    speed = Math.min(p.vMax, Math.max(p.vMin, p.kv * Math.abs(dErr)));
    speed = Math.sign(dErr) * speed || speed; // math.copysign(speed, d_err)
  }
  const v = back ? -speed : speed;
  if (Math.abs(err) <= p.angleTol) w = atGoal ? 0 : w;
  return [v, w, atGoal];
}
export const rampToward = (value, target, step) => (Math.abs(target - value) <= step ? target : value + Math.sign(target - value) * step);
export const tiltStep = (s, vert, dt, p) => clamp(s + clamp(p.kTilt * vert, -p.tiltRateMax, p.tiltRateMax) * dt, p.sMin, p.sMax);
export const panStep = (pan, horiz, dt, p) => clamp(pan + clamp(p.kPan * horiz, -p.panRateMax, p.panRateMax) * dt, p.panMin, p.panMax);
export class JumpFilter {
  constructor(alpha = 0.5, maxJump = 0.15, resetAfter = 3) { Object.assign(this, { alpha, maxJump, resetAfter, value: null, jumps: 0 }); }
  update(xy) {
    const [x, y] = xy;
    if (this.value === null) { this.value = [x, y]; return true; }
    if (Math.hypot(x - this.value[0], y - this.value[1]) > this.maxJump) {
      this.jumps += 1;
      if (this.jumps < this.resetAfter) return false;
      this.value = [x, y];
      this.jumps = 0;
      return true;
    }
    this.jumps = 0;
    const a = this.alpha;
    this.value = [a * x + (1 - a) * this.value[0], a * y + (1 - a) * this.value[1]];
    return true;
  }
}
export function searchPlan(baseTurns, useArm, useBase) {
  const sweep = useArm ? [["scan_left"], ["scan_right"]] : [];
  const plan = sweep.map((a) => [...a]);
  if (useBase) {
    const center = useArm ? ["search_pose"] : [];
    for (let i = 0; i < baseTurns; i++) { plan.push([...center, "turn"]); sweep.forEach((a) => plan.push([...a])); }
  }
  return plan;
}
export function turnCommand(yawError, kp, maxW, minW, tol) {
  const err = wrap(yawError);
  if (Math.abs(err) <= tol) return [0, true];
  let w = clamp(kp * err, -maxW, maxW);
  if (Math.abs(w) < minW) w = Math.sign(err) * minW;
  return [w, false];
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const median3 = (pts) => [0, 1, 2].map((k) => median(pts.map((p) => p[k])));
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function robustCenter(points, maxSpread, minInlierFrac = 1.0) {
  if (!points.length) return [null, Infinity];
  let center = median3(points);
  const d = points.map((p) => dist3(p, center));
  const need = Math.max(1, Math.ceil(minInlierFrac * points.length - 1e-9));
  const inl = points.filter((p, i) => d[i] <= maxSpread);
  if (inl.length < need) return [null, [...d].sort((a, b) => a - b)[need - 1]];
  center = median3(inl);
  return [center, Math.max(...inl.map((p) => dist3(p, center)))];
}
// geometry.standoff_along_line: d back from the object on the robot→object line, facing it
function standoffAlongLine(obj, robot, d) {
  const th = Math.atan2(obj[1] - robot[1], obj[0] - robot[0]);
  return [obj[0] - d * Math.cos(th), obj[1] - d * Math.sin(th), th];
}
const facingYaw = (r, t, back) => { const y = Math.atan2(t[1] - r[1], t[0] - r[0]); return back ? wrap(y + Math.PI) : y; };

/* ---------- mission state ---------- */
const ms = {
  active: false, running: false, speed: 1, follow: true, t: 0, nextTick: 0, nextFrame: 0, gen: null,
  pose: { x: 0, y: 0, yaw: 0 }, start: null, cmd: { v: 0, w: 0 },
  arm: null, grip: null, track: { active: false, last: -1, pan: 0 },
  det: null, frames: 0, camErrDeg: 0, noisePx: 1.0,
  state: S.IDLE, label: "IDLE", log: [], attempts: 0, holding: false, taken: false, takeReq: false,
  servo: null, estimate: null, lastTarget: null, result: null, approach: M.approachMode,
};
let seeded = 1;
const rand = () => { seeded = (seeded * 16807) % 2147483647; return (seeded - 1) / 2147483646; };
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

class Fail extends Error {}
const fail = (msg) => { throw new Fail(msg); };

/* ---------- scene additions (layer 1: drawn for you, invisible to the robot's camera) ---------- */
const { world, base, cube, scene, camera, orbit, tc, renderer, sun } = sim;
camera.layers.enable(1);
const helper = (obj) => { obj.traverse((o) => o.layers.set(1)); world.add(obj); return obj; };
const floorEdge = helper(new THREE.LineLoop(
  new THREE.BufferGeometry().setFromPoints([V(-FLOOR_HALF, -FLOOR_HALF, 0.002), V(FLOOR_HALF, -FLOOR_HALF, 0.002), V(FLOOR_HALF, FLOOR_HALF, 0.002), V(-FLOOR_HALF, FLOOR_HALF, 0.002)]),
  new THREE.LineBasicMaterial({ color: 0x5d6b7a })));
const startMark = helper(new THREE.Mesh(new THREE.RingGeometry(0.16, 0.18, 48), new THREE.MeshBasicMaterial({ color: 0x3ad6ff, transparent: true, opacity: 0.7 })));
const estMark = helper(new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 32), new THREE.MeshBasicMaterial({ color: 0xff5c5c, transparent: true, opacity: 0.9 })));
const goalMark = helper(new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 3), new THREE.MeshBasicMaterial({ color: 0xffb020 })));
const trail = helper(new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x3ad6ff, transparent: true, opacity: 0.5 })));
const trailPts = [];
[floorEdge, startMark, estMark, goalMark, trail].forEach((o) => (o.visible = false));

/* ---------- the robot's camera ---------- */
const camOpt = new THREE.PerspectiveCamera();
camOpt.layers.set(0);
{
  // camera_link looks along the box's +x with +z up; a three.js camera looks along −z with +y up
  const m = new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0));
  camOpt.quaternion.setFromRotationMatrix(m);
  camOpt.position.set(0.012, 0, 0); // at the lens
  const n = 0.01, f = 8, W = CAM.width, H = CAM.height;
  camOpt.projectionMatrix.set(
    (2 * CAM.fx) / W, 0, 1 - (2 * CAM.cx) / W, 0,
    0, (2 * CAM.fy) / H, (2 * CAM.cy) / H - 1, 0,
    0, 0, -(f + n) / (f - n), (-2 * f * n) / (f - n),
    0, 0, -1, 0);
  camOpt.projectionMatrixInverse.copy(camOpt.projectionMatrix).invert();
  camOpt.updateProjectionMatrix = () => {}; // keep the intrinsics
}
const rtColor = new THREE.WebGLRenderTarget(CAM_W, CAM_H);
rtColor.texture.colorSpace = THREE.SRGBColorSpace;
const rtId = new THREE.WebGLRenderTarget(CAM_W, CAM_H);
const pix = new Uint8Array(CAM_W * CAM_H * 4);
const pixColor = new Uint8Array(CAM_W * CAM_H * 4);
const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
const lineBlack = new THREE.LineBasicMaterial({ color: 0x000000 });
const plushMeshes = new Set();
cube.traverse((o) => { if (o.isMesh) plushMeshes.add(o); });

// world (ROS) point → camera optical frame (x right, y down, z forward), camera pose now
function toOptical(pWorld) {
  const p = camOpt.worldToLocal(world.localToWorld(pWorld.clone()));
  return V(p.x, -p.y, -p.z);
}

function renderCamera(idPass) {
  const tcVis = tc.visible;
  tc.visible = false;
  const swapped = [];
  const bg = scene.background;
  if (idPass) {
    scene.background = null;
    scene.traverse((o) => {
      if (!o.material || !o.visible) return;
      swapped.push([o, o.material]);
      o.material = plushMeshes.has(o) ? white : o.isLine || o.isLineSegments ? lineBlack : black;
    });
  }
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  if (idPass) renderer.setClearColor(0x000000, 1);
  renderer.setRenderTarget(idPass ? rtId : rtColor);
  renderer.render(scene, camOpt);
  renderer.readRenderTargetPixels(idPass ? rtId : rtColor, 0, 0, CAM_W, CAM_H, idPass ? pix : pixColor);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  swapped.forEach(([o, m]) => (o.material = m));
  scene.background = bg;
  tc.visible = tcVis;
}

// One camera frame: render, find the plushie's box, apply the yolo_world.yaml rules, then
// back-project the box center onto z = h/2 (the block TF, stamped with the image time).
// YOLO-World's confidence, not min_area_px (40), is what limits the range: the team saw it find
// the plush out to ≈ 9 ft. Their earlier min_area_px of 150 cut boxes off at that range
// (yolo_world.yaml: "~1060/d² px² at d m … 150 cut off at ~2.7 m"), so boxes under 150 px²
// count as "not detected" here.
const RANGE_AREA_PX = VI.rangeAreaPx;
function captureFrame() {
  sim.camBox.updateWorldMatrix(true, true);
  camOpt.updateMatrixWorld(true);
  renderCamera(true);
  let x0 = CAM_W, x1 = -1, y0 = CAM_H, y1 = -1, n = 0;
  for (let r = 0; r < CAM_H; r++) {
    const row = r * CAM_W * 4;
    for (let c = 0; c < CAM_W; c++) {
      if (pix[row + c * 4] > 127) {
        n++;
        if (c < x0) x0 = c; if (c > x1) x1 = c;
        if (r < y0) y0 = r; if (r > y1) y1 = r;
      }
    }
  }
  ms.frames++;
  const frame = { stamp: ms.t, box: null, reason: "", masked: false };
  ms.lastFrame = frame;
  if (!n) { frame.reason = "no plushie in view"; return; }
  // to full-resolution pixels; image rows run top-down (the render target is bottom-up)
  const bx0 = x0 * SCALE, bx1 = (x1 + 1) * SCALE, by0 = (CAM_H - 1 - y1) * SCALE, by1 = (CAM_H - y0) * SCALE;
  const bw = bx1 - bx0, bh = by1 - by0;
  frame.box = [bx0, by0, bx1, by1];
  let u = (bx0 + bx1) / 2 + gauss() * ms.noisePx, v = (by0 + by1) / 2 + gauss() * ms.noisePx;
  const un = u / CAM.width, vn = v / CAM.height;
  if (bw * bh < VI.minAreaPx) { frame.reason = "box too small"; return; }
  if (bw * bh < RANGE_AREA_PX) { frame.reason = "too far for the detector"; return; }
  if (bw * bh > VI.maxAreaFrac * CAM.width * CAM.height) { frame.reason = "box too big"; return; }
  if (Math.max(bw / bh, bh / bw) > VI.maxAspect) { frame.reason = "box too long/thin"; return; }
  if (VI.ignoreRegions.some(([a, b, c, d]) => un >= a && un <= c && vn >= b && vn <= d)) { frame.reason = "masked (jaw region)"; frame.masked = true; return; }
  // pixel → ray (camera optical frame), with the optional calibration error as a pitch offset
  const ray = V((u - CAM.cx) / CAM.fx, (v - CAM.cy) / CAM.fy, 1);
  if (ms.camErrDeg) ray.applyAxisAngle(V(1, 0, 0), (ms.camErrDeg * Math.PI) / 180);
  const o = world.worldToLocal(camOpt.localToWorld(V(0, 0, 0)));
  const p = world.worldToLocal(camOpt.localToWorld(V(ray.x, -ray.y, -ray.z)));
  const d = p.sub(o);
  const zPlane = H_OBJ / 2;
  if (d.z >= -1e-6) { frame.reason = "ray misses the floor plane"; return; }
  const k = (zPlane - o.z) / d.z;
  const xyz = o.clone().addScaledVector(d, k);
  if (Math.hypot(xyz.x - ms.pose.x, xyz.y - ms.pose.y) > VI.maxRange) { frame.reason = "beyond vision_max_range"; return; }
  frame.ok = true;
  ms.det = { stamp: ms.t, world: [xyz.x, xyz.y, xyz.z], opt: toOptical(xyz) };
}

/* ---------- robot motion ---------- */
function applyPose() {
  base.position.set(ms.pose.x, ms.pose.y, 0);
  base.rotation.set(0, 0, ms.pose.yaw);
  base.updateMatrixWorld(true);
}
const armNow = () => ARM.map((n) => sim.q(n));
function setArm(q) { ARM.forEach((n, i) => sim.setQ(n, q[i])); }
function armGoal(q, dur) { ms.arm = { from: armNow(), to: [...q], t: 0, dur: Math.max(dur, 1e-3) }; }
const armBusy = () => ms.arm && ms.arm.t < ms.arm.dur;
const realGrip = () => sim.q("gripper") - G.urdfOffset; // what the servo would report
function gripGoal(real, dur = GRIP_MOVE) { ms.grip = { from: sim.q("gripper"), to: real + G.urdfOffset, t: 0, dur }; }
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function physics(dt) {
  // base: unicycle model of the diff drive
  const { v, w } = ms.cmd;
  ms.pose.yaw = wrap(ms.pose.yaw + w * dt);
  ms.pose.x += v * Math.cos(ms.pose.yaw) * dt;
  ms.pose.y += v * Math.sin(ms.pose.yaw) * dt;
  applyPose();
  pushPlush();
  if (ms.arm && ms.arm.t < ms.arm.dur) {
    const a = ms.arm;
    a.t = Math.min(a.dur, a.t + dt);
    const k = ease(a.t / a.dur);
    setArm(a.from.map((f, i) => f + (a.to[i] - f) * k));
  }
  if (ms.grip && ms.grip.t < ms.grip.dur) {
    const g = ms.grip;
    g.t = Math.min(g.dur, g.t + dt);
    sim.setQ("gripper", g.from + (g.to - g.from) * ease(g.t / g.dur));
  }
}

// The base can't drive through the plushie: if its body (TurtleBot + arm trailer, a rough box)
// runs into it, the plushie gets pushed out of the way.
const BODY = { xMin: -0.3, xMax: 0.05, yHalf: 0.1 }, PLUSH_R = 0.035;
function pushPlush() {
  if (cube.parent !== world || !cube.visible) return;
  const p = base.worldToLocal(world.localToWorld(cube.position.clone()));
  const x0 = BODY.xMin - PLUSH_R, x1 = BODY.xMax + PLUSH_R, y1 = BODY.yHalf + PLUSH_R;
  if (p.x <= x0 || p.x >= x1 || Math.abs(p.y) >= y1) return;
  const pen = [[p.x - x0, "x", x0], [x1 - p.x, "x", x1], [y1 - Math.abs(p.y), "y", Math.sign(p.y || 1) * y1]].sort((a, b) => a[0] - b[0])[0];
  if (pen[1] === "x") p.x = pen[2]; else p.y = pen[2];
  const w = world.worldToLocal(base.localToWorld(p));
  cube.position.set(w.x, w.y, H_OBJ / 2);
}

/* ---------- step helpers (generators advanced at the 10 Hz tick) ---------- */
function* waitS(sec) { const end = ms.t + sec; while (ms.t < end - 1e-9) yield; }
function* armTo(q, dur = M.moveDuration) { armGoal(q, dur); while (armBusy()) yield; }
function* gripTo(real) { gripGoal(real); while (ms.grip.t < ms.grip.dur) yield; }
const stop = () => { ms.cmd.v = ms.cmd.w = 0; };

function* turn(angle) { // state_machine._turn: P controller on odom yaw
  const target = wrap(ms.pose.yaw + angle);
  for (;;) {
    const [w, done] = turnCommand(target - ms.pose.yaw, M.turnKp, M.turnMaxW, M.turnMinW, M.turnTol);
    if (done) { stop(); return; }
    ms.cmd.w = w; ms.cmd.v = 0;
    yield;
  }
}
// Stand-in for Nav2 NavigateToPose on an open floor: turn toward the goal, drive, turn to
// the goal yaw. closeEnough: done as soon as the robot is that close (no final turn).
function* nav(goal, closeEnough = null) {
  goalMark.visible = true;
  goalMark.position.set(goal[0], goal[1], 0.003);
  goalMark.rotation.z = goal[2] - Math.PI / 2;
  for (;;) {
    const dx = goal[0] - ms.pose.x, dy = goal[1] - ms.pose.y, d = Math.hypot(dx, dy);
    if (closeEnough && d <= closeEnough) break;
    if (d <= NAV.xyTol * 0.6) break;
    const head = wrap(Math.atan2(dy, dx) - ms.pose.yaw);
    ms.cmd.w = clamp(2.0 * head, -NAV.w, NAV.w);
    ms.cmd.v = Math.abs(head) > 0.5 ? 0 : clamp(0.8 * d, 0.05, NAV.v) * Math.cos(head);
    yield;
  }
  stop();
  if (!closeEnough) {
    for (;;) {
      const e = wrap(goal[2] - ms.pose.yaw);
      if (Math.abs(e) <= NAV.yawTol * 0.5) break;
      ms.cmd.w = clamp(1.5 * e, -NAV.w, NAV.w);
      if (Math.abs(ms.cmd.w) < 0.2) ms.cmd.w = Math.sign(e) * 0.2;
      yield;
    }
  }
  stop();
  goalMark.visible = false;
}
function* spin(delta) { // Nav2 Spin: relative rotation, trapezoid speed
  const target = wrap(ms.pose.yaw + delta);
  for (;;) {
    const e = wrap(target - ms.pose.yaw);
    if (Math.abs(e) < 0.01) break;
    ms.cmd.v = 0;
    ms.cmd.w = Math.sign(e) * Math.min(SPIN_W, Math.max(0.1, 2.5 * Math.abs(e)));
    yield;
  }
  stop();
}
function* spinToFaceBlock(label = "face block") { // step 2: aim the arm side (arm_on_back)
  const want = facingYaw([ms.pose.x, ms.pose.y], ms.blockMap, true);
  const delta = wrap(want - ms.pose.yaw);
  log(`${label}: spin ${deg(delta).toFixed(1)} deg`);
  if (Math.abs(delta) < M.turnTol) return;
  yield* spin(delta);
}

// state_machine._sample_block: perceive_samples fresh fixes that agree, within one view
function* sampleBlock() {
  const samples = [], stamps = new Set(), deadline = ms.t + M.perceiveTimeout;
  for (;;) {
    const d = ms.det;
    if (d && ms.t - d.stamp <= M.blockMaxAge && !stamps.has(d.stamp)) { stamps.add(d.stamp); samples.push(d.world); }
    if (samples.length >= M.perceiveSamples) {
      const mid = median3(samples), dd = Math.hypot(mid[0] - ms.pose.x, mid[1] - ms.pose.y);
      const limit = Math.max(M.perceiveMaxSpread, M.perceiveSpreadPerM2 * dd * dd);
      const [center, spread] = robustCenter(samples, limit, M.perceiveMinInliers);
      if (!center) { log(`block samples disagree (${(spread * 100).toFixed(1)} cm > ${(limit * 100).toFixed(0)} cm), sliding`, "warn"); samples.shift(); }
      else { log(`Block in map: (${center[0].toFixed(2)}, ${center[1].toFixed(2)})`); return center; }
    }
    if (ms.t > deadline) return null;
    yield;
  }
}
// BlockLocator.locate: 1.5 s of fresh samples (≥ 4) that agree within 2 cm (60 % inliers)
function* locate(notBefore) {
  const L = M.locate, samples = [], stamps = new Set(), t0 = ms.t;
  for (;;) {
    const el = ms.t - t0;
    if (el > L.timeout) break;
    if (el > L.duration && samples.length >= L.minSamples) break;
    const d = ms.det;
    if (d && ms.t - d.stamp <= M.blockMaxAge && d.stamp > notBefore && !stamps.has(d.stamp)) { stamps.add(d.stamp); samples.push(d.world); }
    yield;
  }
  if (samples.length < L.minSamples) { log(`BlockLocator: only ${samples.length} fresh samples`, "warn"); return null; }
  const [c, spread] = robustCenter(samples, L.maxSpread, L.minInliers);
  if (!c) { log(`BlockLocator: samples disagree (spread ${(spread * 100).toFixed(1)} cm)`, "warn"); return null; }
  return c;
}

// planner _track_point: s ∈ [−1, 2] along search (−1) → approach (0) → scan (1) → close (2), plus pan
function trackPoint(s, pan) {
  s = clamp(s, -1, 2);
  pan = clamp(pan, SV.panMin, SV.panMax);
  let a, b, k;
  if (s > 1) { a = PO.scan; b = PO.close; k = s - 1; }
  else { a = PO.approach; b = s >= 0 ? PO.scan : PO.search; k = Math.abs(s); }
  const q = a.map((x, i) => x + k * (b[i] - x));
  q[0] += pan;
  return q;
}
function publishTrack(s, pan) { // ~/track_pan then ~/track_s: the planner follows at ≤ track_rate_hz
  ms.track.pan = pan;
  if (!ms.track.active || ms.t - ms.track.last < 1 / SV.trackRateHz - 1e-9) return;
  armGoal(trackPoint(s, ms.track.pan), SV.trackMoveSec);
  ms.track.last = ms.t;
}

// state_machine._servo_backup / _servo_tick / _servo_sweep (servo_view_margin 0: no blind part)
function* servoBackup(label = "servo backup", startS = null) {
  const p = { ...SV, stopDist: M.dStandoff + Math.max(SV.viewMargin, 0) };
  const st = { t0: ms.t, seen: null, s: 0, pan: 0, stamp: null, startT: ms.t, filter: new JumpFilter(SV.jump.alpha, SV.jump.maxJump, SV.jump.resetAfter), settle: 0, dErr: null, logT: -1, sweepDir: null, hErr: 0, sStart: startS };
  ms.servo = st;
  log(`${label}: backing in to ${p.stopDist.toFixed(2)} m, tracking the block`);
  try {
    for (;;) {
      const now = ms.t;
      if (now - st.t0 > SV.timeout) { log(`${label}: timed out`, "error"); return false; }
      let fresh = false;
      const d = ms.det;
      if (d && d.stamp !== st.stamp && d.stamp > st.startT) {
        st.stamp = d.stamp;
        if (st.filter.update([d.world[0], d.world[1]])) { st.seen = now; fresh = true; }
      }
      const since = now - (st.seen !== null ? st.seen : st.t0);
      if (st.filter.value === null || since > SV.lostSec) {
        stop(); // hold still until it's seen again
        let ramped = false;
        if (st.seen === null && st.sStart !== null) { // direct: never seen yet, tilt toward servo_start_s
          const s = rampToward(st.s, st.sStart, SV.tiltRateMax * TICK);
          ramped = s !== st.s; st.s = s;
        }
        if (since > SV.lostSec) sweep(st, label); // publishes s too
        else if (ramped) publishTrack(st.s, st.pan);
        const span = SV.panMax - SV.panMin;
        const failAfter = Math.max(SV.lostFailSec, SV.lostSec + 0.5 + (2 * span) / Math.max(SV.searchRate, 1e-3));
        if (since > failAfter) {
          const close = st.dErr !== null && Math.abs(st.dErr) <= SV.lostOkDist;
          log(`${label}: block lost for ${since.toFixed(1)} s` + (close ? `, ${(st.dErr * 100).toFixed(0)} cm from the goal: grasping anyway` : ""), "warn");
          if (close) ms.estimate = st.filter.value;
          return close;
        }
        yield;
        continue;
      }
      const [dist, err] = bearingError([ms.pose.x, ms.pose.y], ms.pose.yaw, st.filter.value, true);
      st.dErr = dist - p.stopDist;
      const [v, w, done] = servoCommand(dist, err, p, true);
      st.settle = done ? st.settle + 1 : 0;
      st.dist = dist; st.err = err;
      if (now - st.logT >= 1.0) {
        st.logT = now;
        log(`${label}: block ${dist.toFixed(2)} m, bearing ${deg(err) >= 0 ? "+" : ""}${deg(err).toFixed(0)} deg, tilt s ${st.s >= 0 ? "+" : ""}${st.s.toFixed(2)}, pan ${st.pan >= 0 ? "+" : ""}${st.pan.toFixed(2)}`);
      }
      if (st.settle >= SV.settleCycles) {
        log(`${label}: in place, block ${dist.toFixed(2)} m, bearing ${deg(err).toFixed(1)} deg`);
        stop();
        ms.estimate = st.filter.value;
        return true;
      }
      ms.cmd.v = v; ms.cmd.w = w;
      st.sweepDir = null;
      if (fresh && d.opt.z > 0) { // tilt the camera toward the block's image position
        const c = d.opt;
        st.s = tiltStep(st.s, Math.atan2(c.y, c.z) - (SV.imageAngleDeg * Math.PI) / 180, TICK, SV);
        st.hErr = Math.atan2(c.x, c.z) - (SV.imageHAngleDeg * Math.PI) / 180;
        st.pan = panStep(st.pan, st.hErr, TICK, SV);
        publishTrack(st.s, st.pan);
      }
      yield;
    }
  } finally {
    stop();
    ms.servo = null;
  }
}
function sweep(st, label) {
  let d = st.sweepDir;
  if (d === null) { d = st.hErr >= 0 ? 1 : -1; log(`${label}: block not in view; sweeping the arm pan`); }
  let pan = st.pan + d * SV.searchRate * TICK;
  if (pan >= SV.panMax) { pan = SV.panMax; d = -1; } else if (pan <= SV.panMin) { pan = SV.panMin; d = 1; }
  st.pan = pan; st.sweepDir = d;
  publishTrack(st.s, pan);
}

// planner _compute_grasp_ik: fresh fix (or the remembered one), then IK for pre-grasp and grasp
function* computeIK(notBefore) {
  let block = yield* locate(notBefore);
  if (block) ms.lastTarget = { xyz: block, t: ms.t };
  else if (ms.lastTarget && ms.t - ms.lastTarget.t <= M.regraspFallbackSec) {
    block = ms.lastTarget.xyz;
    log(`block not located; re-grasping at the last target (${(ms.t - ms.lastTarget.t).toFixed(0)} s old)`, "warn");
  }
  if (!block) return { error: "block not visible in follower/base_link" };
  // wrist_z_targets with gripper_length 0, clamped above the floor
  const zPre = Math.max(block[2] + M.preGraspClearance, M.minFloorClearance);
  const zLow = Math.max(block[2] + M.tableClearance, M.minFloorClearance);
  const toBase = (x, y, z) => base.worldToLocal(world.localToWorld(V(x, y, z)));
  const saved = sim.snapshot();
  const solve = (goal) => { const r = sim.solveIK(goal, 250); return r.err < 0.01 ? { q: armNow(), tilt: deg(Math.acos(clamp(r.down, -1, 1))) } : null; };
  const pre = solve(toBase(block[0], block[1], zPre));
  const low = pre && solve(toBase(block[0], block[1], zLow));
  sim.restore(saved);
  const rArm = Math.hypot(...(() => { const p = sim.robot.worldToLocal(world.localToWorld(V(block[0], block[1], 0))); return [p.x, p.y]; })());
  if (!pre || !low) return { error: `IK failed (block ${rArm.toFixed(2)} m from the arm base); re-park closer` };
  log(`block (${block[0].toFixed(3)}, ${block[1].toFixed(3)}, ${block[2].toFixed(3)}); z_pre ${zPre.toFixed(3)}, z_grasp ${zLow.toFixed(3)}, tilt ${low.tilt.toFixed(0)} deg`);
  return { pre: pre.q, low: low.q };
}

// Does closing the jaws now catch the plushie? (the one place the true position is used:
// it's the physical contact the real gripper feels)
function jawsCatch() {
  if (cube.parent !== world) return false;
  const tip = world.worldToLocal(sim.tipLink.getWorldPosition(V()));
  const c = cube.position;
  const top = c.z + H_OBJ / 2;
  return Math.hypot(tip.x - c.x, tip.y - c.y) < 0.04 && tip.z < top - 0.01;
}

function* placeSteps() { // planner _place (place_xy in the arm base frame), then open, lift, tuck
  ms.lastTarget = null;
  const z = H_OBJ / 2 + M.placeClearance;
  const toBase = (p) => base.worldToLocal(sim.robot.localToWorld(p));
  const saved = sim.snapshot();
  const sol = (p) => { const r = sim.solveIK(p, 250); return r.err < 0.01 ? armNow() : null; };
  const pre = sol(toBase(V(M.placeXy[0], M.placeXy[1], z + M.preGraspClearance)));
  const low = pre && sol(toBase(V(M.placeXy[0], M.placeXy[1], z)));
  sim.restore(saved);
  if (!pre || !low) fail("place IK failed; adjust place_xy");
  yield* armTo(pre); yield* armTo(low);
  yield* gripTo(G.open);
  release();
  yield* armTo(pre); yield* armTo(PO.tuck);
}
function release() {
  if (cube.parent === world) return;
  world.attach(cube);
  cube.quaternion.identity();
  cube.position.z = H_OBJ / 2;
  ms.holding = false;
}

/* ---------- the mission (state_machine.py: _start → … → _done) ---------- */
function* mission() {
  ms.attempts = 0; ms.lastTarget = null; ms.blockMap = null; ms.estimate = null;
  ms.start = { ...ms.pose };
  log(`drop-off = start pose (${ms.start.x.toFixed(2)}, ${ms.start.y.toFixed(2)}, yaw ${ms.start.yaw.toFixed(2)})`);
  const search = searchPlan(M.searchBaseTurns, true, true), total = search.length;
  enter(S.PERCEIVE);
  yield* gripTo(G.open);
  yield* armTo(PO.search);
  for (;;) {
    const block = yield* sampleBlock();
    if (block) { ms.blockMap = block; break; }
    if (!search.length) fail("block not found (searched every direction)");
    const actions = search.shift(), n = total - search.length;
    log(`Block not in view; search ${n}/${total}: ${actions.join(" + ")}`);
    publish(`PERCEIVE_OBJECT (search ${n}/${total})`);
    for (const a of actions) {
      if (a === "turn") yield* turn(M.searchTurnRad);
      else {
        const q = [...PO.search];
        if (a === "scan_left") q[0] += M.searchPanOffset; // +pan turns the arm left
        if (a === "scan_right") q[0] -= M.searchPanOffset;
        yield* armTo(q);
      }
    }
  }
  showEstimate(ms.blockMap);

  // _compute_standoff
  enter(S.STANDOFF);
  if (ms.approach === "direct") {
    // No staging drive: the far estimate is only trusted for the heading. Face the
    // block from here and servo the whole way in.
    const g = standoffAlongLine(ms.blockMap, [ms.pose.x, ms.pose.y], -M.dStandoff);
    log(`Standoff: target (${ms.blockMap[0].toFixed(2)}, ${ms.blockMap[1].toFixed(2)}) -> goal (${g[0].toFixed(2)}, ${g[1].toFixed(2)}) (marker only)`);
    yield* waitS(0.2);
    enter(S.APPROACH);
    publish("NAV2_APPROACH (face block)"); yield* spinToFaceBlock();
    publish("NAV2_APPROACH (open)"); yield* gripTo(G.open);
    publish("NAV2_APPROACH (track_start)"); yield* armTo(PO.approach);
    ms.track.active = true; ms.track.pan = 0; ms.track.last = -1;
    publish("NAV2_APPROACH (servo backup)");
    const okD = yield* servoBackup("servo backup", SV.startS);
    ms.track.active = false;
    if (!okD) fail("servo backup failed");
  } else {
  // staging pose staging_distance out, FACING the block
  const goal = standoffAlongLine(ms.blockMap, [ms.pose.x, ms.pose.y], Math.max(M.staging, M.dStandoff));
  log(`Standoff: target (${ms.blockMap[0].toFixed(2)}, ${ms.blockMap[1].toFixed(2)}) -> goal (${goal[0].toFixed(2)}, ${goal[1].toFixed(2)}, yaw ${deg(goal[2]).toFixed(0)} deg)`);
  yield* waitS(0.2);

  // approach_mode servo
  enter(S.APPROACH);
  publish("NAV2_APPROACH (tuck)"); ms.lastTarget = null; yield* armTo(PO.tuck);
  publish("NAV2_APPROACH (staging)"); yield* nav(goal);
  publish("NAV2_APPROACH (face block)"); yield* spinToFaceBlock();
  publish("NAV2_APPROACH (open)"); yield* gripTo(G.open);
  publish("NAV2_APPROACH (track_start)"); yield* armTo(PO.approach);
  ms.track.active = true; ms.track.pan = 0; ms.track.last = -1;
  publish("NAV2_APPROACH (servo backup)");
  const ok = yield* servoBackup();
  ms.track.active = false;
  if (!ok) fail("servo backup failed");
  }
  if (ms.estimate) showEstimate([ms.estimate[0], ms.estimate[1]]);
  publish("NAV2_APPROACH (remember_target)");
  { const fix = yield* locate(ms.t); if (fix) { ms.lastTarget = { xyz: fix, t: ms.t }; log(`remembered block (${fix[0].toFixed(3)}, ${fix[1].toFixed(3)}, ${fix[2].toFixed(3)})`); } else log("block not located; the grasp will need a fresh detection"); }

  // _compute_arm_ik → _execute_grasp → monitored lift, with retries (verify_grasp)
  for (;;) {
    ms.attempts += 1;
    log(`Grasp attempt ${ms.attempts}/${M.graspMaxAttempts}`);
    enter(S.IK);
    yield* gripTo(G.open);
    yield* armTo(PO.scan);
    const ik = yield* computeIK(ms.t);
    if (ik.error) fail(`compute_ik failed: ${ik.error}`);
    enter(S.GRASP);
    yield* armTo(ik.pre);
    yield* armTo(ik.low);
    if (jawsCatch()) { // close on the plush: the jaws stop on it
      gripGoal(REAL_HOLD);
      while (ms.grip.t < ms.grip.dur) yield;
      sim.tipLink.attach(cube);
      ms.holding = true;
    } else yield* gripTo(G.closed);
    yield* armTo(ik.pre); // ~/lift
    if (realGrip() <= M.gripperEmptyThreshold) {
      yield* waitS(0.5); // grasp_loss_duration_sec of "empty" readings
      if (ms.attempts < M.graspMaxAttempts) { log(`Confirmed missed/lost grasp (gripper ${realGrip().toFixed(3)} rad); reacquiring object`, "warn"); continue; }
      fail(`grasp attempts exhausted: gripper ${realGrip().toFixed(3)} rad`);
    }
    publish("EXECUTE_GRASP (verifying after lift)"); yield* waitS(1.0);
    log(`Grasp angle verified: ${realGrip().toFixed(3)} rad`);
    yield* armTo(PO.carry);
    publish("EXECUTE_GRASP (verifying after carry)"); yield* waitS(1.0);
    break;
  }

  // _deliver (drop_at_start, deliver_mode handoff)
  enter(S.DELIVER);
  publish("NAV2_DELIVER (deliver)");
  yield* nav([ms.start.x, ms.start.y, ms.start.yaw], M.deliverTol || null); // 0: Nav2's own tolerance
  publish("NAV2_DELIVER (present)");
  yield* armTo(PO.present);
  publish("NAV2_DELIVER (handoff: take it)");
  log("Holding the block up: take it, or call ~/release");
  ms.takeReq = false;
  const deadline = ms.t + M.handoffTimeout;
  setTakeEnabled(true);
  while (!ms.takeReq && ms.t < deadline) yield;
  setTakeEnabled(false);
  if (ms.takeReq) {
    log("Handoff: taken (release)");
    // the person takes it: it leaves the jaws (we set it down beside the robot)
    const p = world.worldToLocal(sim.tipLink.getWorldPosition(V()));
    release();
    cube.position.set(p.x, p.y, H_OBJ / 2);
    cube.visible = false;
    ms.taken = true;
    yield* gripTo(G.open);
    yield* waitS(M.handoffReleaseWait);
    yield* armTo(PO.tuck);
  } else {
    log(`Handoff: nobody took it in ${M.handoffTimeout} s; placing it on the floor`, "warn");
    yield* placeSteps();
  }
  log("Task complete");
  ms.state = S.DONE;
  publish(S.DONE);
}

/* ---------- logging / HUD ---------- */
function log(msg, level = "info") {
  ms.log.push({ t: ms.t, msg, level });
  if (ms.log.length > 60) ms.log.shift();
  logDirty = true;
}
function enter(state) { ms.state = state; publish(state); }
function publish(label) { ms.label = label; hudDirty = true; }
function showEstimate(xy) { estMark.visible = true; estMark.position.set(xy[0], xy[1], 0.004); }

/* ---------- run control ---------- */
let accum = 0;
function tick(realDt) {
  if (!ms.active) return;
  followRobot();
  // the plushie's gizmo only while it's on the floor (not in the gripper, not handed over)
  const onFloor = cube.parent === world && cube.visible;
  if (ms.drag === "plush" && !tc.dragging) {
    if (tc.object === cube && !onFloor) tc.detach();
    else if (!tc.object && onFloor) tc.attach(cube);
  }
  if (!ms.running) { hud(); return; }
  accum += realDt * ms.speed;
  let steps = 0;
  while (accum >= PHYS_DT && steps < 600) {
    accum -= PHYS_DT; steps++;
    ms.t += PHYS_DT;
    physics(PHYS_DT);
    if (ms.t >= ms.nextFrame) { ms.nextFrame += 1 / VI.rateHz; captureFrame(); }
    if (ms.t >= ms.nextTick) {
      ms.nextTick += TICK;
      advance();
      if (!ms.running) break;
    }
    if (steps % 5 === 0) pushTrail();
  }
  hud();
}
function advance() {
  try {
    const r = ms.gen.next();
    if (r.done) finish(true);
  } catch (e) {
    if (e instanceof Fail) { log(e.message, "error"); ms.state = S.FAILED; publish(`FAILED: ${e.message}`); finish(false); }
    else { console.error(e); ms.state = S.FAILED; publish("FAILED (sim error)"); finish(false); }
  }
}
function finish(ok) {
  stop();
  ms.running = false;
  ms.track.active = false;
  ms.result = ok ? "done" : "failed";
  setTakeEnabled(false);
  ui.run.textContent = "▶ Run mission";
  ms.gen = null;
  goalMark.visible = false;
  hudDirty = true;
}

function run() {
  if (!ms.active || ms.running) return false;
  if (ms.result) resetRun(); // second run from the same setup
  ms.running = true;
  ms.result = null;
  ms.t = 0; ms.nextTick = 0; ms.nextFrame = 0.05; accum = 0;
  ms.log = []; ms.det = null; ms.frames = 0; ms.taken = false; ms.holding = false;
  trailPts.length = 0;
  ms.gen = mission();
  ui.run.textContent = "■ Stop";
  setDrag("plush");
  startMark.visible = true;
  startMark.position.set(ms.pose.x, ms.pose.y, 0.003);
  estMark.visible = false;
  hudDirty = true;
  return true;
}
function stopRun() {
  if (!ms.running) return;
  try { ms.gen.return(); } catch (e) { /* finally blocks only */ }
  log("Stopped by you", "warn");
  ms.state = S.IDLE; publish("IDLE (stopped)");
  finish(false);
  ms.result = "stopped";
}
// Back to the setup the run started from (or the default one)
function resetRun() {
  stopRun();
  release();
  cube.visible = true;
  if (ms.start) { ms.pose = { ...ms.start }; }
  if (ms.setupPlush) cube.position.set(ms.setupPlush[0], ms.setupPlush[1], H_OBJ / 2);
  applyPose();
  setArm(PO.tuck); sim.setQ("gripper", G.open + G.urdfOffset);
  ms.arm = ms.grip = null;
  ms.state = S.IDLE; publish("IDLE"); ms.result = null; ms.attempts = 0;
  [startMark, estMark, goalMark].forEach((o) => (o.visible = false));
  trailPts.length = 0; trail.geometry.setFromPoints([]);
  hudDirty = true;
}
function pushTrail() {
  const last = trailPts[trailPts.length - 1];
  if (last && Math.hypot(last.x - ms.pose.x, last.y - ms.pose.y) < 0.02) return;
  trailPts.push(V(ms.pose.x, ms.pose.y, 0.004));
  if (trailPts.length > 1500) trailPts.shift();
  trail.geometry.setFromPoints(trailPts);
  trail.visible = true;
}

/* ---------- camera follow ---------- */
const lastFollow = V();
function followRobot() {
  const p = base.getWorldPosition(V());
  sun.position.set(p.x + 0.5, 1.2, p.z + 0.7);
  sun.target.position.copy(p);
  sun.target.updateMatrixWorld();
  if (ms.follow) {
    const d = p.clone().sub(lastFollow);
    camera.position.add(d);
    orbit.target.add(d);
  }
  lastFollow.copy(p);
}

/* ---------- setup gizmos ---------- */
function setDrag(which) {
  ui.dragRobot.setAttribute("aria-pressed", which === "robot");
  ui.dragTurn.setAttribute("aria-pressed", which === "turn");
  ui.dragPlush.setAttribute("aria-pressed", which === "plush");
  ms.drag = which;
  if (which === "plush") {
    if (cube.parent === world && cube.visible) { tc.setMode("translate"); tc.attach(cube); tc.showX = tc.showZ = true; tc.showY = false; }
    else tc.detach();
  } else if (ms.running) { tc.detach(); }
  else {
    tc.attach(base);
    if (which === "turn") { tc.setMode("rotate"); tc.showX = tc.showZ = false; tc.showY = true; }
    else { tc.setMode("translate"); tc.showX = tc.showZ = true; tc.showY = false; }
  }
}
tc.addEventListener("objectChange", () => {
  if (!ms.active) return;
  if (tc.object === cube) {
    cube.position.x = clamp(cube.position.x, -FLOOR_HALF, FLOOR_HALF);
    cube.position.y = clamp(cube.position.y, -FLOOR_HALF, FLOOR_HALF);
    cube.position.z = H_OBJ / 2;
    if (!ms.running) ms.setupPlush = [cube.position.x, cube.position.y];
  } else if (tc.object === base) {
    base.position.x = clamp(base.position.x, -FLOOR_HALF, FLOOR_HALF);
    base.position.y = clamp(base.position.y, -FLOOR_HALF, FLOOR_HALF);
    base.position.z = 0;
    const e = new THREE.Euler().setFromQuaternion(base.quaternion, "ZYX");
    ms.pose = { x: base.position.x, y: base.position.y, yaw: wrap(e.z) };
    applyPose();
    ms.start = null;
  }
});

/* ---------- mode switch ---------- */
const savedView = {};
function enterMission() {
  if (ms.active) return;
  sim.stopPlay();
  sim.state.mode = "mission";
  ms.active = true;
  sim.target.visible = sim.dropMarker.visible = false;
  cube.scale.setScalar(PLUSH_SCALE);
  if (cube.parent !== world) world.attach(cube);
  cube.quaternion.identity();
  if (!ms.setupPlush) ms.setupPlush = [-1.1, 0.45];
  ms.pose = ms.start ? { ...ms.start } : { x: 0, y: 0, yaw: 0 };
  cube.position.set(ms.setupPlush[0], ms.setupPlush[1], H_OBJ / 2);
  applyPose();
  setArm(PO.tuck); sim.setQ("gripper", G.open + G.urdfOffset);
  floorEdge.visible = true;
  Object.assign(savedView, { cam: camera.position.clone(), tgt: orbit.target.clone(), max: orbit.maxDistance, shadow: { ...sun.shadow.camera } });
  orbit.maxDistance = 7;
  camera.position.set(0.9, 2.2, 2.4); orbit.target.set(-0.4, 0, -0.2); orbit.update();
  lastFollow.copy(base.getWorldPosition(V()));
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2 });
  sun.shadow.camera.updateProjectionMatrix();
  document.querySelectorAll("#sim-joints input").forEach((i) => (i.disabled = true));
  ui.armPanel.hidden = true; ui.missionPanel.hidden = false; ui.feedWrap.hidden = false;
  ui.hint.textContent = "Drag the robot or the plushie, then Run (you can move the plushie while it runs). Blue ring: start and drop-off · red ring: where the robot thinks the plushie is.";
  ui.widget.classList.add("is-mission");
  ui.modeArm.setAttribute("aria-pressed", "false"); ui.modeMission.setAttribute("aria-pressed", "true");
  ms.state = S.IDLE; publish("IDLE");
  setDrag("plush");
  hudDirty = true;
}
function exitMission() {
  if (!ms.active) return;
  stopRun();
  release();
  cube.visible = true;
  ms.active = false;
  ms.pose = { x: 0, y: 0, yaw: 0 }; applyPose();
  cube.scale.setScalar(1);
  sim.target.visible = sim.dropMarker.visible = true;
  [floorEdge, startMark, estMark, goalMark, trail].forEach((o) => (o.visible = false));
  camera.position.copy(savedView.cam); orbit.target.copy(savedView.tgt); orbit.maxDistance = savedView.max; orbit.update();
  sun.position.set(0.5, 1.2, 0.7); sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6 }); sun.shadow.camera.updateProjectionMatrix();
  tc.setMode("translate"); tc.showX = tc.showY = tc.showZ = true;
  document.querySelectorAll("#sim-joints input").forEach((i) => (i.disabled = false));
  ui.armPanel.hidden = false; ui.missionPanel.hidden = true; ui.feedWrap.hidden = true;
  ui.hint.textContent = ui.hintArm;
  ui.widget.classList.remove("is-mission");
  ui.modeArm.setAttribute("aria-pressed", "true"); ui.modeMission.setAttribute("aria-pressed", "false");
  sim.state.mode = "ik";
  sim.reset();
}

/* ---------- UI ---------- */
const ui = {};
let hudDirty = true, logDirty = true, feedT = 0;
function bindUI() {
  Object.assign(ui, {
    modeArm: $("sim-tab-arm"), modeMission: $("sim-tab-mission"), armPanel: $("sim-arm-panel"), missionPanel: $("sim-mission-panel"),
    run: $("mission-run"), reset: $("mission-reset"), take: $("mission-take"), states: $("mission-states"), readout: $("mission-readout"),
    log: $("mission-log"), dragRobot: $("mission-drag-robot"), dragTurn: $("mission-drag-turn"), dragPlush: $("mission-drag-plush"),
    feedWrap: $("sim-feed"), feed: $("sim-feed-canvas"), feedNote: $("sim-feed-note"), hint: document.querySelector("#sim-view .sim-hint"),
    follow: $("mission-follow"), widget: document.querySelector(".widget.sim"),
  });
  if (!ui.modeMission) return false;
  ui.hintArm = ui.hint.textContent;
  ui.modeArm.addEventListener("click", exitMission);
  ui.modeMission.addEventListener("click", enterMission);
  ui.run.addEventListener("click", () => (ms.running ? stopRun() : run()));
  ui.reset.addEventListener("click", () => { resetRun(); setDrag(ms.drag || "plush"); });
  ui.take.addEventListener("click", () => { ms.takeReq = true; });
  ui.dragRobot.addEventListener("click", () => !ms.running && setDrag("robot"));
  ui.dragTurn.addEventListener("click", () => !ms.running && setDrag("turn"));
  ui.dragPlush.addEventListener("click", () => setDrag("plush"));
  ui.follow.addEventListener("change", () => (ms.follow = ui.follow.checked));
  document.querySelectorAll("[data-mission-speed]").forEach((b) => b.addEventListener("click", () => {
    ms.speed = Number(b.dataset.missionSpeed);
    document.querySelectorAll("[data-mission-speed]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
  document.querySelectorAll("[data-mission-approach]").forEach((b) => b.addEventListener("click", () => {
    if (ms.running) return; // like the real node: only between runs
    ms.approach = b.dataset.missionApproach;
    document.querySelectorAll("[data-mission-approach]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
  document.querySelectorAll("[data-mission-camerr]").forEach((b) => b.addEventListener("click", () => {
    ms.camErrDeg = Number(b.dataset.missionCamerr);
    document.querySelectorAll("[data-mission-camerr]").forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
  ui.states.innerHTML = STATE_LIST.map((s) => `<li data-state="${s}">${s}</li>`).join("");
  return true;
}
function setTakeEnabled(on) { if (ui.take) ui.take.disabled = !on; }

const fmt = (v, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? "–" : v.toFixed(d));
function hud() {
  if (!ui.readout) return;
  if (hudDirty) {
    hudDirty = false;
    const cls = ms.state === S.FAILED ? "bad" : ms.state === S.DONE ? "good" : ms.running ? "warn" : "good";
    sim.setStatus(cls, ms.label);
    const idx = STATE_LIST.indexOf(ms.state);
    ui.states.querySelectorAll("li").forEach((li, i) => {
      li.className = ms.state === S.DONE || (idx >= 0 && i < idx) ? "done" : i === idx ? (ms.state === S.FAILED ? "fail" : "now") : "";
    });
    if (ms.state === S.FAILED) {
      const at = STATE_LIST.indexOf(ms.failedIn);
      if (at >= 0) ui.states.children[at].className = "fail";
    }
  }
  const st = ms.servo;
  const truth = cube.getWorldPosition(V()); world.worldToLocal(truth);
  const est = ms.estimate || ms.blockMap;
  const estErr = est && cube.parent === world && cube.visible ? Math.hypot(est[0] - truth.x, est[1] - truth.y) : null;
  ui.readout.innerHTML =
    `<dt>sim time</dt><dd>${ms.t.toFixed(1)} s</dd>` +
    `<dt title="linear m/s · angular rad/s">v · ω</dt><dd>${fmt(ms.cmd.v)} · ${fmt(ms.cmd.w)}</dd>` +
    `<dt>camera</dt><dd>${ms.lastFrame ? (ms.lastFrame.ok ? "plushie detected" : ms.lastFrame.reason) : "–"}</dd>` +
    `<dt>block (servo)</dt><dd>${st && st.dist !== undefined ? `${fmt(st.dist)} m · ${fmt(deg(st.err), 0)}°` : "–"}</dd>` +
    `<dt>tilt s · pan</dt><dd>${st ? `${fmt(st.s)} · ${fmt(st.pan)}` : "–"}</dd>` +
    `<dt title="servo reading; below −0.909 rad = empty">gripper</dt><dd>${fmt(realGrip())} rad${ms.holding ? " ✓" : ""}</dd>` +
    `<dt>grasp attempts</dt><dd>${ms.attempts}/${M.graspMaxAttempts}</dd>` +
    `<dt title="for you: the robot never sees this">estimate error*</dt><dd>${estErr === null ? "–" : `${(estErr * 100).toFixed(1)} cm`}</dd>`;
  if (logDirty) {
    logDirty = false;
    ui.log.innerHTML = ms.log.slice(-8).map((l) => `<li class="${l.level}"><span>${l.t.toFixed(1)}</span> ${l.msg.replace(/</g, "&lt;")}</li>`).join("");
    ui.log.scrollTop = ui.log.scrollHeight;
  }
  drawFeed();
}

// The wrist-camera panel: what the camera sees, the detector's box and the jaw masks
function drawFeed() {
  if (!ui.feed || ui.feedWrap.hidden) return;
  const now = performance.now();
  if (now - feedT < 100) return; // ≤ 10 Hz
  feedT = now;
  renderCamera(false);
  const ctx = ui.feed.getContext("2d");
  const img = ctx.createImageData(CAM_W, CAM_H);
  for (let r = 0; r < CAM_H; r++) img.data.set(pixColor.subarray((CAM_H - 1 - r) * CAM_W * 4, (CAM_H - r) * CAM_W * 4), r * CAM_W * 4);
  ctx.putImageData(img, 0, 0);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.setLineDash([3, 3]);
  VI.ignoreRegions.forEach(([a, b, c, d]) => ctx.strokeRect(a * CAM_W + 0.5, b * CAM_H + 0.5, (c - a) * CAM_W - 1, (d - b) * CAM_H - 1));
  ctx.setLineDash([]);
  const f = ms.lastFrame;
  if (f && f.box) {
    const [x0, y0, x1, y1] = f.box.map((v) => v / SCALE);
    ctx.strokeStyle = f.ok ? "#c8ff2e" : "#ff5c5c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = f.ok ? "#c8ff2e" : "#ff5c5c";
    ctx.font = "10px monospace";
    ctx.fillText(f.ok ? "stuffed animal" : f.reason, Math.min(x0, CAM_W - 110), Math.max(10, y0 - 3));
  }
  // target image position the servo holds the block at (−14°, −9° from center)
  if (ms.servo) {
    const u = CAM.cx + CAM.fx * Math.tan((SV.imageHAngleDeg * Math.PI) / 180), v = CAM.cy + CAM.fy * Math.tan((SV.imageAngleDeg * Math.PI) / 180);
    ctx.strokeStyle = "#3ad6ff";
    ctx.beginPath(); ctx.arc(u / SCALE, v / SCALE, 4, 0, 2 * Math.PI); ctx.stroke();
  }
  ui.feedNote.textContent = ms.running || ms.active ? `wrist camera · frame ${ms.frames}` : "wrist camera";
}

// failure bookkeeping for the state list
function trackFailState() { if (ms.state !== S.FAILED) ms.failedIn = ms.state; }

/* ---------- boot ---------- */
sim.registerTick((dt) => { trackFailState(); tick(dt); });
sim.whenReady(() => {
  sim.camBox.add(camOpt);
  if (!bindUI()) return;
  ui.modeMission.disabled = false;
  enterMission(); // open in Full mission mode; the Arm tab switches back
});

/* ---------- test hooks ---------- */
window.SO101Mission = {
  enter: enterMission, exit: exitMission, run, stop: stopRun, reset: resetRun,
  take() { ms.takeReq = true; },
  setSpeed(s) { ms.speed = s; },
  setCamErr(d) { ms.camErrDeg = d; },
  setApproach(m) { if (ms.running || !["servo", "direct"].includes(m)) return false; ms.approach = m; document.querySelectorAll("[data-mission-approach]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.missionApproach === m)); return true; },
  setRobot(x, y, yawDeg) { if (ms.running) return false; ms.pose = { x, y, yaw: (yawDeg * Math.PI) / 180 }; ms.start = null; applyPose(); return true; },
  setPlushie(x, y) { if (cube.parent !== world) return false; cube.position.set(x, y, H_OBJ / 2); if (!ms.running) ms.setupPlush = [x, y]; return true; },
  get state() {
    const c = world.worldToLocal(cube.getWorldPosition(V()));
    return {
      active: ms.active, running: ms.running, state: ms.state, label: ms.label, result: ms.result, t: ms.t,
      pose: { ...ms.pose }, start: ms.start && { ...ms.start }, plush: { x: c.x, y: c.y, z: c.z }, holding: ms.holding, taken: ms.taken,
      attempts: ms.attempts, blockMap: ms.blockMap, estimate: ms.estimate, det: ms.det && { stamp: ms.det.stamp, world: ms.det.world },
      frame: ms.lastFrame && { ok: !!ms.lastFrame.ok, reason: ms.lastFrame.reason, box: ms.lastFrame.box },
      log: ms.log.map((l) => `${l.t.toFixed(1)} ${l.level} ${l.msg}`),
    };
  },
  frameNow() { captureFrame(); return this.state.frame; },
  setArm(q) { setArm(q); },
  _ports: { rampToward, bearingError, servoCommand, tiltStep, panStep, JumpFilter, searchPlan, turnCommand, robustCenter, trackPoint },
};
