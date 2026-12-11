/* Top-down reach map for the back-mounted arm. After the approach (staging → Spin →
   re-measure → BackUp → check) the robot is parked with its back to the target, d_standoff
   away. Which floor points can the gripper grasp from there, and how much position error
   can it absorb? Reach limits are the team's pick_ik results (robot-params.js arm.reach):
   straight down out to ~0.30 m from the arm base, tilted up to 45° out to ~0.40 m. */
(function () {
  const canvas = document.getElementById("reach-canvas");
  if (!canvas) return;
  const R = window.ROBOT;
  const A = R.arm;
  const C = {
    accent: Site.css("--accent"), cyan: Site.css("--cyan"), strong: Site.css("--line-strong"),
    muted: Site.css("--muted"), text: Site.css("--text"), bad: Site.css("--fail-detect"),
    warn: Site.css("--fail-nav"), surface: Site.css("--surface-2"),
  };
  const rad = (d) => (d * Math.PI) / 180;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const yawA = rad(A.mountYaw); // arm direction in the robot frame (π = backward)
  const back = Math.cos(yawA) < 0 ? -1 : 1; // the target sits on this side of the robot

  // horizontal distance from the pan axis: closest grasp, straight-down limit, tilted limit
  const dz = A.L3 - A.shoulderZ;
  const rNear = Math.max(A.minReach, Math.sqrt(Math.max(0, (A.L1 - A.L2) ** 2 - dz * dz)));
  const rDown = A.reach.down;
  const rFar = A.reach.tilt45;
  const mountDist = Math.abs(A.mountX); // base_footprint → arm pan axis
  const sweet = mountDist + (rNear + rFar) / 2;

  let d = R.mission.dStandoff; // pipeline.yaml d_standoff
  let tol = 0.05;

  const inBody = (x, y) => x > R.body.xMin && x < R.body.xMax + 0.01 && Math.abs(y) < R.body.yHalf + 0.01;
  function inReach(x, y) {
    const dx = x - A.mountX;
    const r = Math.hypot(dx, y);
    const ang = Math.abs(wrap(Math.atan2(y, dx) - yawA));
    return r >= rNear && r <= rFar && ang <= rad(A.panLimit) && !inBody(x, y);
  }
  function coverage() {
    const cxw = back * d;
    const pts = [[cxw, 0]];
    for (let ring = 1; ring <= 3; ring++)
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2, r = (tol * ring) / 3;
        pts.push([cxw + r * Math.cos(a), r * Math.sin(a)]);
      }
    const okCount = pts.filter(([x, y]) => inReach(x, y)).length;
    return { center: inReach(cxw, 0), frac: okCount / pts.length };
  }

  const view = { xMin: -0.62, xMax: 0.14, yMin: -0.3, yMax: 0.3 };
  function draw(ctx, w, h) {
    const s = Math.min(w / (view.xMax - view.xMin), h / (view.yMax - view.yMin));
    const ox = (w - s * (view.xMax - view.xMin)) / 2, oy = (h - s * (view.yMax - view.yMin)) / 2;
    const X = (x) => ox + (x - view.xMin) * s, Y = (y) => oy + (view.yMax - y) * s;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.04)"; ctx.lineWidth = 1;
    for (let x = -0.6; x <= view.xMax; x += 0.05) { ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), h); ctx.stroke(); }
    for (let y = -0.3; y <= view.yMax; y += 0.05) { ctx.beginPath(); ctx.moveTo(0, Y(y)); ctx.lineTo(w, Y(y)); ctx.stroke(); }

    // reachable annular sector, centered on the arm's direction (canvas y is flipped)
    const mx = X(A.mountX), my = Y(0), lim = rad(A.panLimit);
    ctx.beginPath();
    ctx.arc(mx, my, rFar * s, -yawA - lim, -yawA + lim);
    ctx.arc(mx, my, rNear * s, -yawA + lim, -yawA - lim, true);
    ctx.closePath();
    ctx.fillStyle = "rgba(200,255,46,0.08)"; ctx.fill();
    ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5; ctx.stroke();
    // inner zone: reachable with the gripper straight down (no tilt needed)
    ctx.beginPath();
    ctx.arc(mx, my, rDown * s, -yawA - lim, -yawA + lim);
    ctx.arc(mx, my, rNear * s, -yawA + lim, -yawA - lim, true);
    ctx.closePath();
    ctx.fillStyle = "rgba(200,255,46,0.12)"; ctx.fill();
    ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(200,255,46,0.6)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(mx, my, rDown * s, -yawA - lim, -yawA + lim); ctx.stroke(); ctx.setLineDash([]);

    // caster platform + robot body (drawn over the sector = unreachable)
    const b = R.body;
    ctx.fillStyle = "#232833";
    ctx.fillRect(X(Math.min(A.mountX - 0.03, R.addedCaster.x)), Y(0.05), (b.xMin - Math.min(A.mountX - 0.03, R.addedCaster.x)) * s, 0.1 * s);
    ctx.fillStyle = "#1b1f28"; ctx.strokeStyle = C.strong; ctx.lineWidth = 1.5;
    ctx.fillRect(X(b.xMin), Y(b.yHalf), (b.xMax - b.xMin) * s, 2 * b.yHalf * s);
    ctx.strokeRect(X(b.xMin), Y(b.yHalf), (b.xMax - b.xMin) * s, 2 * b.yHalf * s);
    ctx.fillStyle = "#2a303c";
    [1, -1].forEach((sg) => ctx.fillRect(X(-R.wheelRadius), Y(sg * R.wheelTrack / 2 + 0.009), 2 * R.wheelRadius * s, 0.018 * s));
    ctx.beginPath(); ctx.arc(X(-0.032), Y(0), 0.035 * s, 0, Math.PI * 2); ctx.strokeStyle = C.strong; ctx.stroke();
    ctx.beginPath(); ctx.arc(X(R.caster.x), Y(0), 0.008 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = C.cyan;
    ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fill();

    // sweet-spot tick
    ctx.strokeStyle = C.muted; ctx.setLineDash([3, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(back * sweet), Y(view.yMax)); ctx.lineTo(X(back * sweet), Y(view.yMin)); ctx.stroke(); ctx.setLineDash([]);

    // target + error disc
    const cov = coverage();
    const col = cov.frac === 1 ? C.accent : cov.center ? C.warn : C.bad;
    const tx = X(back * d);
    ctx.strokeStyle = col; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(tx, Y(0), Math.max(tol * s, 0.5), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(242,223,122,0.9)";
    ctx.beginPath(); ctx.ellipse(tx, Y(0), 8, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    if (cov.center) {
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx + 10 * -back, Y(0)); ctx.stroke();
    }

    ctx.font = "10px JetBrains Mono, monospace"; ctx.fillStyle = C.muted;
    ctx.fillText("forward →", X(view.xMax) - 72, Y(view.yMin) - 8);
    ctx.fillText("← arm side", X(view.xMin) + 6, Y(view.yMin) - 8);
    ctx.fillText("sweet spot", X(back * sweet) + 4, Y(view.yMax) + 14);
    // label each limit where its arc crosses y = 0.17 m (inside the view)
    const arcLabel = (r, text) => {
      const yl = 0.17, xl = A.mountX + back * Math.sqrt(Math.max(0, r * r - yl * yl));
      ctx.textAlign = back < 0 ? "left" : "right";
      ctx.fillText(text, X(xl) + (back < 0 ? 6 : -6), Y(yl));
      ctx.textAlign = "left";
    };
    arcLabel(rDown, "straight down");
    arcLabel(rFar, "tilted (≤45°)");
    readout(cov);
  }

  const status = document.getElementById("reach-status");
  const out = document.getElementById("reach-readout");
  function readout(cov) {
    status.innerHTML = cov.frac === 1
      ? '<span class="status-pill good">Always reachable</span>'
      : cov.center
      ? `<span class="status-pill warn">Reachable ${Math.round(cov.frac * 100)}% of the time</span>`
      : '<span class="status-pill bad">Out of reach</span>';
    const rows = [
      ["reach band", `${((mountDist + rNear) * 100).toFixed(0)}–${((mountDist + rFar) * 100).toFixed(0)} cm`],
      ["straight down to", `${((mountDist + rDown) * 100).toFixed(0)} cm`],
      ["sweet spot", `${(sweet * 100).toFixed(1)} cm`],
      ["max error", `±${(((rFar - rNear) / 2) * 100).toFixed(1)} cm`],
    ];
    out.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  }

  const v = Site.canvas(canvas, draw);
  document.getElementById("reach-d").value = d;
  Site.slider("reach-d", (x) => { d = x; v.redraw(); }, (x) => `${(x * 100).toFixed(1)} cm`);
  document.getElementById("reach-tol").value = tol;
  Site.slider("reach-tol", (x) => { tol = x; v.redraw(); }, (x) => `±${(x * 100).toFixed(1)} cm`);
})();
