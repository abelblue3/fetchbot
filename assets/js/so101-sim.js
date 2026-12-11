/* Live 3D simulation of the real SO-101, loaded from TheRobotStudio's URDF + STL meshes
   (assets/so101/, Apache-2.0), mounted on a simplified TurtleBot3.
   - joint sliders (limits from the URDF)
   - drag-to-reach IK: damped least squares over pan/lift/elbow/wrist-flex,
     gripper held pointing straight down
   - pick-and-place sequence driven by the same IK
   Everything inside `world` is built in ROS conventions: meters, Z up, x forward.
   window.SO101Sim exposes read-only hooks for tests. */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import URDFLoader from "urdf-loader";

const R = window.ROBOT;
const $ = (id) => document.getElementById(id);
const view = $("sim-view");
const overlay = $("sim-overlay");
const statusEl = $("sim-status");
const pill = (cls, text) => `<span class="status-pill ${cls}">${text}</span>`;
let lastStatus = "";
const setStatus = (cls, text) => {
  const html = pill(cls, text);
  if (html !== lastStatus) statusEl.innerHTML = lastStatus = html;
};
const fail = (msg) => { overlay.hidden = false; overlay.textContent = msg; setStatus("bad", "Simulation unavailable"); };

const JOINTS = [
  ["shoulder_pan", "Shoulder pan"], ["shoulder_lift", "Shoulder lift"], ["elbow_flex", "Elbow flex"],
  ["wrist_flex", "Wrist flex"], ["wrist_roll", "Wrist roll"], ["gripper", "Gripper"],
];
const IK_JOINTS = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex"];
const CUBE = 0.03; // cube edge (m)
let mountBox = null; // arm base_link visuals' bounding box, arm frame (test hook)
// start and drop spots, relative to the shoulder-pan axis (checked reachable with the real limits)
// Distances are in the ARM's frame (x = outward from the shoulder-pan axis, y = arm's left):
// see armPt(). Checked reachable with the real joint limits.
const CUBE_HOME = { x: 0.2, y: -0.03 }, DROP = { x: 0.08, y: 0.19 };
const MOUNT_YAW = ((window.ROBOT.arm.mountYaw || 0) * Math.PI) / 180; // π: arm on the back
// gripper joint (rad), measured against the jaw meshes: −0.17 jaws touch, ~0.3 ≈ one cube apart
const GRIP_OPEN = 0.6, GRIP_CLOSED = 0.2;
const DOWN = new THREE.Vector3(0, 0, -1);
// Weight of "point down" vs. position error (≈ meters per unit of direction error). Kept soft: the
// real wrist-flex limit (±95°) can't hold the gripper vertical close to the base, so position wins
// and the gripper tilts as little as it can.
let W_DIR = 0.02;
const MAX_TILT = 45; // degrees from vertical still counted as a top-down grasp
const EPS = 1e-4;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  fail("WebGL isn't available in this browser, so the 3D simulation can't run.");
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0c0e12");
const camera = new THREE.PerspectiveCamera(38, 4 / 3, 0.01, 20);
camera.position.set(-0.78, 0.44, 0.6); // behind-right of the robot, looking at the arm side
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(-0.26, 0.07, 0);
orbit.enableDamping = true;
orbit.minDistance = 0.2;
orbit.maxDistance = 2.5;
orbit.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight(0xdfe7ff, 0x1a1d24, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(0.5, 1.2, 0.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 3 });
scene.add(sun);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ color: "#111419", roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(4, 80, 0x3a4a1a, 0x1c2029);
grid.position.y = 0.0005;
scene.add(grid);

// ROS frame: Z up
const world = new THREE.Group();
world.rotation.x = -Math.PI / 2;
scene.add(world);
world.updateMatrixWorld(true);
// The robot (base_footprint): everything that drives with the TurtleBot lives in here. It sits
// at the world origin in Arm mode; the full-mission sim (so101-mission.js) drives it around.
const base = new THREE.Group();
world.add(base);
sun.target.position.set(0, 0, 0);
scene.add(sun.target);

/* ---------- simplified TurtleBot3 Burger ---------- */
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, ...extra });
function part(geo, material, x, y, z) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  base.add(m);
  return m;
}
const b = R.body;
const bodyLen = b.xMax - b.xMin, bodyCx = (b.xMax + b.xMin) / 2, bodyW = 2 * b.yHalf;
const PLATES = [0.035, 0.09, 0.145];
for (const z of PLATES) part(new THREE.BoxGeometry(bodyLen, bodyW, 0.006), mat("#2a2f3a"), bodyCx, 0, z);
for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
  part(new THREE.CylinderGeometry(0.004, 0.004, PLATES[2] - PLATES[0], 10), mat("#8790a0"), bodyCx + sx * (bodyLen / 2 - 0.01), sy * (b.yHalf - 0.01), (PLATES[0] + PLATES[2]) / 2).rotation.x = Math.PI / 2;
part(new THREE.BoxGeometry(0.09, 0.07, 0.03), mat("#1b1f28"), bodyCx, 0, 0.06); // battery
part(new THREE.BoxGeometry(0.1, 0.09, 0.012), mat("#1d4a3a"), bodyCx, 0, 0.11); // OpenCR / Pi
const lidar = part(new THREE.CylinderGeometry(0.035, 0.035, 0.028, 32), mat("#15181e"), -0.032, 0, PLATES[2] + 0.017);
lidar.rotation.x = Math.PI / 2;
part(new THREE.CylinderGeometry(0.036, 0.036, 0.003, 32), mat("#3ad6ff", { emissive: "#0d3a46" }), -0.032, 0, PLATES[2] + 0.025).rotation.x = Math.PI / 2;
for (const sy of [1, -1]) {
  part(new THREE.CylinderGeometry(R.wheelRadius, R.wheelRadius, 0.018, 40), mat("#111318", { roughness: 0.95 }), 0, sy * R.wheelTrack / 2, R.wheelRadius);
  part(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 20), mat("#8790a0"), 0, sy * R.wheelTrack / 2, R.wheelRadius);
}
part(new THREE.SphereGeometry(0.008, 16, 12), mat("#8790a0"), R.caster.x, 0, 0.008);

/* ---------- objects: IK target, the plushie, drop spot ---------- */
const target = new THREE.Mesh(new THREE.SphereGeometry(0.011, 24, 16), new THREE.MeshStandardMaterial({ color: "#c8ff2e", emissive: "#4a5e10" }));
base.add(target);
// The target is a yellow plushie (a rounded stand-in sized to the sim's gripper calibration;
// the real one is ~10 cm). `cube` keeps its old name: it's the object being picked.
const cube = new THREE.Group();
{
  const fur = mat("#f2df7a", { roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(CUBE / 2, 28, 20), fur);
  body.scale.set(1.15, 1, 0.9);
  const ears = [-1, 1].map((s) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(CUBE * 0.17, 16, 12), mat("#e8d16a", { roughness: 0.95 }));
    e.position.set(0, s * CUBE * 0.3, CUBE * 0.4);
    return e;
  });
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(CUBE * 0.05, 10, 8), mat("#3a3420"));
    e.position.set(CUBE * 0.5, s * CUBE * 0.14, CUBE * 0.08);
    return e;
  });
  [body, ...ears, ...eyes].forEach((m) => { m.castShadow = m.receiveShadow = true; cube.add(m); });
}
world.add(cube);
const dropMarker = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.028, 40), new THREE.MeshBasicMaterial({ color: "#c8ff2e", transparent: true, opacity: 0.8 }));
base.add(dropMarker);

const tc = new TransformControls(camera, renderer.domElement);
tc.setSize(0.7);
scene.add(tc);
tc.addEventListener("dragging-changed", (e) => (orbit.enabled = !e.value));

/* ---------- load the real SO-101 ---------- */
const manager = new THREE.LoadingManager();
let robot = null, tipLink = null, gripLink = null, camBox = null, panX = 0;
const armMount = new THREE.Group();
base.add(armMount);
manager.onProgress = (url, loaded, total) => { overlay.textContent = `Loading SO-101 model… ${loaded}/${total}`; };
manager.onError = (url) => fail(`Couldn't load ${url.split("/").pop()}. Open this page through a local server (python -m http.server) or the live site; browsers block 3D model files on file:// pages.`);

const loader = new URDFLoader(manager);
loader.load("assets/so101/so101_new_calib.urdf", (r) => { robot = r; }, undefined, () => {});
manager.onLoad = () => { if (robot) init(); else fail("The SO-101 URDF didn't load."); };

const state = { mode: "ik", playing: false, ready: false, seq: null, home: null };
const sliders = {};

function q(name) { return robot.joints[name].angle; }
function setQ(name, v) { robot.joints[name].setJointValue(v); }

const _a = V(), _b = V();
function readTool(pos, dir) {
  tipLink.updateWorldMatrix(true, false);
  pos.setFromMatrixPosition(tipLink.matrixWorld);
  base.worldToLocal(pos);
  if (dir) {
    gripLink.updateWorldMatrix(true, false);
    _a.setFromMatrixPosition(gripLink.matrixWorld);
    base.worldToLocal(_a);
    dir.subVectors(pos, _a).normalize();
  }
  return pos;
}

// Damped least squares: Δq = (JᵀJ + λ²I)⁻¹ Jᵀ e, with a numerical Jacobian.
function solveIK(goal, iters = 12) {
  const p = V(), d = V(), p2 = V(), d2 = V();
  const lim = IK_JOINTS.map((n) => robot.joints[n].limit);
  for (let it = 0; it < iters; it++) {
    readTool(p, d);
    const e = [goal.x - p.x, goal.y - p.y, goal.z - p.z, W_DIR * (DOWN.x - d.x), W_DIR * (DOWN.y - d.y), W_DIR * (DOWN.z - d.z)];
    if (Math.hypot(e[0], e[1], e[2]) < 1e-4 && d.z < -0.999) break;
    const J = IK_JOINTS.map((n) => {
      const q0 = q(n);
      setQ(n, q0 + EPS);
      readTool(p2, d2);
      setQ(n, q0);
      return [(p2.x - p.x) / EPS, (p2.y - p.y) / EPS, (p2.z - p.z) / EPS, (W_DIR * (d2.x - d.x)) / EPS, (W_DIR * (d2.y - d.y)) / EPS, (W_DIR * (d2.z - d.z)) / EPS];
    });
    const lambda2 = 2.5e-5;
    const A = J.map((ji, i) => J.map((jj, j) => ji.reduce((s, v, r) => s + v * jj[r], 0) + (i === j ? lambda2 : 0)));
    const g = J.map((ji) => ji.reduce((s, v, r) => s + v * e[r], 0));
    const dq = solveLinear(A, g);
    IK_JOINTS.forEach((name, k) => {
      const step = Math.max(-0.25, Math.min(0.25, dq[k]));
      setQ(name, Math.max(lim[k].lower, Math.min(lim[k].upper, q(name) + step)));
    });
  }
  readTool(p, d);
  return { err: p.distanceTo(goal), down: -d.z };
}

function solveLinear(A, bv) {
  const n = bv.length, M = A.map((row, i) => [...row, bv[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

const reachableResult = (r) => r.err < 0.005 && r.down > Math.cos((MAX_TILT * Math.PI) / 180);
const tiltDeg = (r) => (Math.acos(Math.min(1, Math.max(-1, r.down))) * 180) / Math.PI;
const snapshot = () => Object.fromEntries(JOINTS.map(([n]) => [n, q(n)]));
const restore = (s) => JOINTS.forEach(([n]) => setQ(n, s[n]));
// A point `d` out from the shoulder-pan axis in the arm's facing direction, `lat` to the
// arm's left, at height z: everything the arm does is described in this frame.
// base frame (robot) → world frame (room), where the plushie lives
const toWorld = (v) => world.worldToLocal(base.localToWorld(v.clone()));
const armPt = (d, lat, z) => V(panX + Math.cos(MOUNT_YAW) * d - Math.sin(MOUNT_YAW) * lat, Math.sin(MOUNT_YAW) * d + Math.cos(MOUNT_YAW) * lat, z);

function init() {
  robot.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  armMount.add(robot);
  tipLink = robot.links.gripper_frame_link;
  gripLink = robot.links.gripper_link;

  // The arm is on the BACK (robot_bringup.launch.py: mount_yaw π). Rotate it to face
  // backward and put its base_link where the CAD-measured mount puts it: mount_x/mount_z
  // relative to the TurtleBot's base_link (which sits 1 cm above base_footprint).
  const box = new THREE.Box3();
  robot.updateMatrixWorld(true);
  const inv = robot.matrixWorld.clone().invert();
  robot.links.base_link.children.filter((c) => c.isURDFVisual).forEach((v) => {
    const bb = new THREE.Box3().setFromObject(v);
    box.union(bb.applyMatrix4(inv));
  });
  mountBox = box;
  const TB3_BASE_LINK_Z = 0.010; // turtlebot3_burger.urdf base_joint
  const mz = TB3_BASE_LINK_Z + (R.arm.mountZ || 0);
  const deck = mz + box.min.z; // platform top = underside of the arm's base
  armMount.rotation.z = MOUNT_YAW;
  armMount.position.set(R.arm.mountX, 0, mz);
  armMount.updateMatrixWorld(true);
  const px0 = armMount.position.x - box.max.x - 0.01, px1 = b.xMin + 0.01;
  part(new THREE.BoxGeometry(px1 - px0, Math.max(0.06, box.max.y - box.min.y), 0.006), mat("#2a2f3a"), (px0 + px1) / 2, 0, deck - 0.003);
  const cr = Math.min(0.012, Math.max(0.004, (deck - 0.006) / 2)); // platform caster radius
  part(new THREE.SphereGeometry(cr, 16, 12), mat("#8790a0"), px0 + 0.02, 0, cr); // platform caster
  if (deck - 2 * cr > 0.004)
    part(new THREE.CylinderGeometry(0.004, 0.004, deck - 2 * cr, 10), mat("#8790a0"), px0 + 0.02, 0, (deck + 2 * cr) / 2).rotation.x = Math.PI / 2;
  panX = armMount.position.x + Math.cos(MOUNT_YAW) * robot.joints.shoulder_pan.position.x;

  // Wrist camera at its CAD-measured pose on gripper_link (follower_split.launch.py
  // cam_wrist_xyz / cam_wrist_rpy). The upstream URDF has no camera mesh, so this box is a
  // stand-in. ROS fixed-axis rpy = R_z(yaw)·R_y(pitch)·R_x(roll) = three.js Euler order "ZYX";
  // the lens sits on the box's +x face (camera_link looks along +x).
  camBox = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.03, 0.022), mat("#1b1f28"));
  const cm = R.camera.mountXyz || [0.002669, 0.068404, -0.004105];
  const cr3 = (R.camera.mountRpy || [-90, 65, -90]).map((d) => (d * Math.PI) / 180);
  camBox.position.set(cm[0], cm[1], cm[2]);
  camBox.rotation.set(cr3[0], cr3[1], cr3[2], "ZYX");
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 16), mat("#3ad6ff", { emissive: "#0d3a46" }));
  lens.position.set(0.0105, 0, 0);
  lens.rotation.z = Math.PI / 2;
  camBox.add(lens);
  camBox.castShadow = true;
  gripLink.add(camBox);

  // seed an elbow-up configuration, then solve "home": gripper above the floor behind the robot
  setQ("shoulder_lift", -0.9); setQ("elbow_flex", 1.3); setQ("wrist_flex", 0.9); setQ("gripper", GRIP_OPEN);
  solveIK(armPt(0.16, 0, 0.16), 200);
  state.home = snapshot();

  cube.position.copy(toWorld(armPt(CUBE_HOME.x, CUBE_HOME.y, CUBE / 2)));
  dropMarker.position.copy(armPt(DROP.x, DROP.y, 0.001));
  readTool(target.position);
  tc.attach(target);

  buildSliders();
  overlay.hidden = true;
  state.ready = true;
  setStatus("good", "Ready: drag the lime target");
  hooks.ready = true;
  readyFns.splice(0).forEach((fn) => fn());
}

/* ---------- UI ---------- */
function buildSliders() {
  const host = $("sim-joints");
  host.innerHTML = JOINTS.map(([n, label]) => {
    const l = robot.joints[n].limit;
    return `<div class="control"><label for="j-${n}">${label} <output for="j-${n}"></output></label>
      <input type="range" id="j-${n}" min="${l.lower}" max="${l.upper}" step="0.001" value="${q(n)}"></div>`;
  }).join("");
  for (const [n] of JOINTS) {
    const input = $(`j-${n}`);
    sliders[n] = { input, out: host.querySelector(`output[for="j-${n}"]`) };
    input.addEventListener("input", () => {
      stopPlay();
      state.mode = "manual";
      setQ(n, parseFloat(input.value));
      readTool(target.position);
      setStatus("warn", "Manual: joint sliders");
    });
  }
}

function syncUI() {
  for (const [n] of JOINTS) {
    const s = sliders[n];
    const v = q(n);
    if (document.activeElement !== s.input && Math.abs(parseFloat(s.input.value) - v) > 1e-3) s.input.value = v;
    s.out.textContent = `${((v * 180) / Math.PI).toFixed(1)}°`;
  }
  const p = readTool(V());
  $("sim-readout").innerHTML =
    `<dt>gripper x</dt><dd>${(p.x * 100).toFixed(1)} cm</dd><dt>gripper y</dt><dd>${(p.y * 100).toFixed(1)} cm</dd>` +
    `<dt>gripper z</dt><dd>${(p.z * 100).toFixed(1)} cm</dd><dt>holding plushie</dt><dd>${cube.parent === tipLink ? "yes" : "no"}</dd>`;
}

const modeTarget = $("sim-mode-target"), modeCube = $("sim-mode-cube");
function setDragMode(which) {
  modeTarget.setAttribute("aria-pressed", which === "target");
  modeCube.setAttribute("aria-pressed", which === "cube");
  if (which === "cube") { tc.attach(cube); tc.showY = false; } // Y in three = up: keep the cube on the floor
  else { tc.attach(target); tc.showY = true; }
}
modeTarget.addEventListener("click", () => setDragMode("target"));
modeCube.addEventListener("click", () => { if (state.mode !== "mission" && !state.playing && cube.parent === world) setDragMode("cube"); });
tc.addEventListener("objectChange", () => {
  if (state.mode === "mission") return; // the mission module handles its own gizmos
  if (tc.object === target) { stopPlay(); state.mode = "ik"; }
  if (tc.object === cube) cube.position.z = CUBE / 2;
});

$("sim-play").addEventListener("click", () => play());
$("sim-reset").addEventListener("click", reset);

function reset() {
  if (!state.ready) return;
  stopPlay();
  if (cube.parent !== world) world.attach(cube);
  cube.quaternion.identity();
  cube.position.copy(toWorld(armPt(CUBE_HOME.x, CUBE_HOME.y, CUBE / 2)));
  restore(state.home);
  readTool(target.position);
  state.mode = "ik";
  setDragMode("target");
  setStatus("good", "Ready: drag the lime target");
}

/* ---------- pick and place ---------- */
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

// The URDF's gripper_frame_link sits at the fixed jaw's tip, so to center the cube between the
// jaws the tool point goes half a cube (plus clearance) away from the moving jaw.
function jawOffset() {
  const tip = readTool(V());
  const jaw = new THREE.Box3().setFromObject(robot.links.moving_jaw_so101_v1_link).getCenter(V());
  base.worldToLocal(jaw);
  const dir = V(jaw.x - tip.x, jaw.y - tip.y, 0);
  if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
  return dir.normalize().multiplyScalar(-(CUBE / 2 + 0.004));
}

// Returns the waypoint list, or null if any waypoint is out of reach. Solves the poses once
// (from the current configuration) to measure the jaw offset and check reachability.
function planPick() {
  const saved = snapshot();
  const c = cubeInRobot(), d = dropMarker.position.clone();
  const reach = (p) => reachableResult(solveIK(p, 200));
  setQ("gripper", GRIP_OPEN);
  let ok = reach(V(c.x, c.y, 0.09));
  const off = ok ? jawOffset() : V();
  const grasp = V(c.x + off.x, c.y + off.y, CUBE / 2);
  ok = ok && reach(V(grasp.x, grasp.y, 0.09)) && reach(grasp) && reach(V(grasp.x, grasp.y, 0.12));
  // the drop is planned for the cube, so check the matching tool positions
  ok = ok && reach(V(d.x + off.x, d.y + off.y, 0.12)) && reach(V(d.x + off.x, d.y + off.y, CUBE / 2 + 0.002));
  restore(saved);
  if (!ok) return null;
  return [
    { grip: GRIP_OPEN, dur: 0.3 },
    { move: V(grasp.x, grasp.y, 0.09), dur: 1.1 },
    { move: grasp, dur: 0.8 },
    { grip: GRIP_CLOSED, dur: 0.5 },
    { attach: true },
    { moveCube: V(c.x, c.y, 0.11), dur: 0.7 },
    { moveCube: V(d.x, d.y, 0.11), dur: 1.3 },
    { moveCube: V(d.x, d.y, CUBE / 2 + 0.002), dur: 0.8 },
    { grip: GRIP_OPEN, dur: 0.4 },
    { detach: true },
    { move: null, lift: 0.08, dur: 0.6 },
    { home: true, dur: 1.0 },
  ];
}

function cubeInRobot() {
  const p = V();
  cube.getWorldPosition(p);
  return base.worldToLocal(p);
}

let playResolve = null;
function play() {
  if (!state.ready || state.playing) return Promise.resolve(false);
  if (cube.parent !== world) { reset(); }
  const steps = planPick();
  if (!steps) {
    setStatus("bad", "Plushie out of reach: move it closer");
    return Promise.resolve(false);
  }
  setDragMode("target");
  tc.detach(); // no gizmo while the demo drives the arm (sliders or Reset interrupt it)
  state.playing = true;
  state.mode = "play";
  state.seq = { steps, i: 0, t: 0, from: null, gFrom: 0 };
  setStatus("warn", "Running pick-and-place…");
  return new Promise((res) => (playResolve = res));
}

function stopPlay(done = false) {
  if (!state.playing) return;
  state.playing = false;
  state.seq = null;
  setDragMode("target");
  if (playResolve) { playResolve(done); playResolve = null; }
}

function stepPlay(dt) {
  const s = state.seq;
  const step = s.steps[s.i];
  if (!step) {
    stopPlay(true);
    state.mode = "ik";
    readTool(target.position);
    setStatus("good", "Delivered: try moving the plushie and play again");
    return;
  }
  if (step.attach) { tipLink.attach(cube); s.i++; return; }
  if (step.detach) {
    world.attach(cube);
    cube.quaternion.identity();
    cube.position.z = CUBE / 2;
    s.i++;
    return;
  }
  if (s.t === 0) {
    s.from = target.position.clone();
    s.cubeFrom = cubeInRobot();
    s.gFrom = q("gripper");
    s.qFrom = snapshot();
    if (step.lift) step.move = V(s.from.x, s.from.y, s.from.z + step.lift);
  }
  s.t = Math.min(step.dur, s.t + dt);
  const k = ease(s.t / step.dur);
  if (step.move) {
    target.position.lerpVectors(s.from, step.move, k);
    solveIK(target.position, 10);
  } else if (step.moveCube) {
    // move so the held cube follows the path; the tool→cube offset rotates as the arm pans
    const want = V().lerpVectors(s.cubeFrom, step.moveCube, k);
    for (let i = 0; i < 3; i++) {
      const tool = readTool(V());
      target.position.copy(want).add(tool.sub(cubeInRobot()));
      solveIK(target.position, 4);
    }
  } else if (step.grip !== undefined) {
    setQ("gripper", s.gFrom + (step.grip - s.gFrom) * k);
  } else if (step.home) {
    for (const [n] of JOINTS) setQ(n, s.qFrom[n] + (state.home[n] - s.qFrom[n]) * k);
    readTool(target.position);
  }
  if (s.t >= step.dur) { s.i++; s.t = 0; }
}

/* ---------- render loop (only while the viewport is on screen) ---------- */
let lastSize = "";
function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  if (!w || !h) return;
  const key = `${w}x${h}`;
  if (key === lastSize) return; // ResizeObserver can fire again for the same size
  lastSize = key;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
resize();

let visible = true, last = performance.now();
new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) loop(); }).observe(view);
let rafId = 0;
function loop() {
  if (rafId) return;
  rafId = requestAnimationFrame(function frame(now) {
    rafId = 0;
    const dt = Math.min(0.1, (now - last) / 1000); // capped so a slow frame never jumps a whole step
    last = now;
    if (state.ready) {
      for (const fn of tickFns) fn(dt);
      if (state.mode === "play" && state.seq) stepPlay(dt);
      else if (state.mode === "ik") {
        const r = solveIK(target.position, 6);
        if (!tc.dragging) {
          if (reachableResult(r)) setStatus("good", `Reachable · gripper ${Math.round(tiltDeg(r))}° from vertical`);
          else setStatus("bad", "Out of reach (best effort)");
        }
      }
      syncUI();
    }
    orbit.update();
    renderer.render(scene, camera);
    if (visible && !document.hidden) loop();
  });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = performance.now(); loop(); } });
loop();

/* ---------- test hooks ---------- */
const hooks = {
  ready: false,
  joints: () => (robot ? snapshot() : null),
  tip: () => { const p = readTool(V()); return { x: p.x, y: p.y, z: p.z }; },
  solveTo(x, y, z) {
    stopPlay();
    state.mode = "ik";
    target.position.set(x, y, z);
    const r = solveIK(target.position, 300);
    return { err: r.err, down: r.down, tilt: tiltDeg(r), reachable: reachableResult(r) };
  },
  _view(px, py, pz, tx, ty, tz) { camera.position.set(px, py, pz); orbit.target.set(tx, ty, tz); orbit.update(); },
  _weight(w) { W_DIR = w; },
  setJoint(n, v) { const el = $(`j-${n}`); el.value = v; el.dispatchEvent(new Event("input")); return q(n); },
  setCube(x, y) { if (cube.parent === world) cube.position.copy(toWorld(V(x, y, CUBE / 2))); },
  play,
  reset,
  get panX() { return panX; },
  get mount() { return { x: armMount.position.x, z: armMount.position.z, box: mountBox && { min: mountBox.min.toArray(), max: mountBox.max.toArray() } }; },
  armPt: (d, lat = 0, z = 0) => { const p = armPt(d, lat, z); return { x: p.x, y: p.y, z: p.z }; },
  get state() {
    const c = V();
    cube.getWorldPosition(c);
    base.worldToLocal(c);
    return { mode: state.mode, playing: state.playing, holding: cube.parent === tipLink, cube: { x: c.x, y: c.y, z: c.z }, drop: { x: dropMarker.position.x, y: dropMarker.position.y } };
  },
};
window.SO101Sim = hooks;

/* ---------- shared with so101-mission.js (same module instance) ---------- */
const tickFns = [], readyFns = [];
export const sim = {
  THREE, V, R, scene, world, base, cube, camera, orbit, tc, renderer, sun, target, dropMarker, state, JOINTS, CUBE,
  get robot() { return robot; }, get tipLink() { return tipLink; }, get gripLink() { return gripLink; },
  get camBox() { return camBox; }, get panX() { return panX; },
  q, setQ, solveIK, readTool, snapshot, restore, armPt, toWorld, setStatus, setDragMode, stopPlay, reset, syncUI,
  registerTick(fn) { tickFns.push(fn); },
  whenReady(fn) { if (state.ready) fn(); else readyFns.push(fn); },
  setWeight(w) { const old = W_DIR; W_DIR = w; return old; },
};
