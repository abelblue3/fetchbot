/* =========================================================================
   ROBOT PARAMETERS — shared by every interactive widget, the home-page robot
   and the 3D arm model. Where a value comes from the team workspace
   (github.com/pitothepi/eecs-206-final-project-ws, branch servo-backup) the file is named.
   ⚠ Values marked "estimate" are not measured yet.

   Robot frame (top-down): origin at the center of the wheel axle (base_footprint),
   x forward, y left, z up. Units: meters, kilograms, degrees.
   ========================================================================= */
window.ROBOT = {
  // TurtleBot3 Burger body (rough box), in the robot frame
  body: { xMin: -0.101, xMax: 0.037, yHalf: 0.069, height: 0.19 },
  wheelRadius: 0.033,
  wheelTrack: 0.16, // distance between wheel contact points
  caster: { x: -0.081, y: 0 }, // stock rear ball caster
  // Caster platform under the back-mounted arm (caster position is an estimate)
  addedCaster: { x: -0.22, y: 0 },
  // Nav2 footprint: TurtleBot + caster platform + tucked arm (mission.launch.py, from CAD)
  footprint: { xMax: 0.110, xMin: -0.365, yHalf: 0.121 },
  baseMass: 1.0, // TurtleBot3 Burger incl. battery
  baseCom: { x: -0.035, y: 0, z: 0.08 },

  // SO-101 follower arm, mounted on the BACK
  arm: {
    mountX: -0.102, // robot_bringup.launch.py mount_x = -0.101882 (from CAD)
    mountZ: 0.012, // robot_bringup.launch.py mount_z = 0.011610 above base_link (from CAD)
    mountYaw: 180, // robot_bringup.launch.py mount_yaw = π: the arm faces backward
    shoulderZ: 0.12, // shoulder-lift axis height above the floor (estimate)
    L1: 0.116, // shoulder → elbow (so101_new_calib.urdf)
    L2: 0.135, // elbow → wrist (so101_new_calib.urdf)
    L3: 0.10, // wrist → fingertip, gripper pointing straight down
    panLimit: 110, // ± shoulder pan range (URDF)
    minReach: 0.08, // closest the gripper can get to its own base (self-collision)
    // Farthest floor grasp from the arm base (pick_ik on the real config, commit 07491a1/da2efb4):
    // straight down ~0.30 m; tilted outward 30° → 0.38 m, 45° → 0.40 m; 0.45 m fails.
    // Measured for tilts ≤ 45°; the planner now tries 75°, 60°, 45°, 30° (pipeline.yaml).
    carryJoints: [0.0, -1.57, 1.3, 0.27, 0.0], // ~/carry: gripper level, ~0.20 m up
    presentJoints: [0.0, -0.25, -1.3, -0.05, 0.0], // ~/present: arm straight up for the hand-off
    reach: { down: 0.30, tilt30: 0.38, tilt45: 0.40 },
    holdHeight: 0.02, // fingertip height above the floor while carrying (tip-over widget)
    // masses for the stability widget (estimates)
    baseMass: 0.15, // base servo + mount bracket, sits at the mount point
    linkMass: 0.2, // upper arm + forearm, split evenly at each link midpoint
    gripperMass: 0.08, // wrist + gripper, midway between wrist and fingertip
  },

  // 130° UVC wrist camera at 640×360 (so101_bringup/config/cameras/calibrations/cam_wrist.yaml:
  // ChArUco calibration at 640×360, 2026-12-07). Mounted on gripper_link at cam_wrist_xyz /
  // cam_wrist_rpy (follower_split.launch.py, from CAD).
  camera: {
    x: 0.0, // measured from the point on the floor below the camera
    z: 0.30, // height above the floor (starts in the search pose)
    tilt: 0, // pitch down from horizontal
    width: 640,
    height: 360,
    fx: 410.87,
    fy: 410.91,
    cx: 328.91,
    cy: 185.9,
    k1: -0.444, // radial distortion (plumb_bob); the real node undistorts, the widget doesn't
    mountXyz: [0.002669, 0.068404, 0.002895], // cam_wrist_xyz on gripper_link (m)
    mountRpy: [-90, 65, -90], // cam_wrist_rpy (deg): -π/2, 1.134464 rad, -π/2
    // The three arm poses the camera looks from (pipeline.yaml; heights and tilts from the
    // team's forward kinematics, approximate)
    presets: {
      search: { z: 0.30, tilt: 0, label: "Search", joints: "search_joints" }, // first look, level camera
      approach: { z: 0.27, tilt: 35, label: "Approach", joints: "approach_joints" }, // re-measure from staging
      scan: { z: 0.23, tilt: 46, label: "Scan", joints: "scan_joints" }, // close-up before grasping
    },
  },

  // Target: yellow plushie, 10 × 6.3 cm. mission.launch.py object_height (0.063): vision
  // intersects the floor-parallel plane at half this height, and it sets the grasp height.
  objectHeight: 0.063,

  // Mission / Nav2 numbers (config/pipeline.yaml, mission.launch.py)
  mission: {
    dStandoff: 0.40, // base_footprint → target when parked (target ≈ 0.30 m from the arm base)
    staging: 0.7, // staging pose distance before the Spin + BackUp
    xyTol: 0.15, // Nav2 xy_goal_tolerance
    deliverTol: 0.35, // drop-off counts as reached within this distance
    approachMode: "servo", // pipeline.yaml approach_mode: camera-guided backup (or "staged")
    servoVmax: 0.12, // m/s, servo backing speed
  },
};
