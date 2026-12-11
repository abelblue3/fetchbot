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
    mountX: -0.1665, // robot_bringup.launch.py mount_x (measured Dec 10 with the jaw tip on the axle line; the CAD value was -0.101882)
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
    dStandoff: 0.465, // pipeline.yaml d_standoff: base_footprint → target when parked (target ≈ 0.30 m from the arm base). Was 0.40 with the CAD mount_x, the same real spot
    staging: 0.7, // staging pose distance before the Spin + BackUp
    xyTol: 0.15, // Nav2 xy_goal_tolerance
    deliverTol: 0, // pipeline.yaml deliver_xy_tolerance: 0 = Nav2's own goal tolerance (was 0.35 until Dec 10)
    approachMode: "servo", // pipeline.yaml approach_mode: servo (staging drive, then camera-guided backup) | direct (no staging drive) | staged (older open-loop)
    servoVmax: 0.12, // m/s, servo backing speed
    // The rest is used by the full-mission simulation (so101-mission.js). pipeline.yaml keys:
    faceTolerance: 0.26, // face_tolerance (rad): a Spin that stopped this close is OK
    turnKp: 1.5, turnMaxW: 0.5, turnMinW: 0.15, turnTol: 0.05, // turn_kp, turn_max_angular, turn_min_angular, turn_tolerance
    perceiveSamples: 5, // perceive_samples
    perceiveTimeout: 3.0, // perceive_timeout_sec, per view
    perceiveMaxSpread: 0.05, // perceive_max_spread (m) ...
    perceiveSpreadPerM2: 0.03, // ... or perceive_spread_per_m2 · d², whichever is larger
    perceiveMinInliers: 0.6, // perceive_min_inliers (3 of 5)
    blockMaxAge: 1.0, // block_max_age_sec
    searchBaseTurns: 5, searchTurnRad: 1.05, // search_base_turns, search_turn_rad
    searchPanOffset: 0.6, // so101_arm_planner search_pan_offset: scan_left / scan_right
    graspMaxAttempts: 6, // grasp_max_attempts
    gripperEmptyThreshold: -0.909, // gripper_empty_threshold (rad, real servo): below = empty
    regraspFallbackSec: 120, // so101_arm_planner regrasp_fallback_sec
    locate: { duration: 1.5, minSamples: 4, maxSpread: 0.02, timeout: 4.0, minInliers: 0.6 }, // BlockLocator.locate
    preGraspClearance: 0.05, tableClearance: -0.025, minFloorClearance: 0.01, // so101_arm_planner
    placeXy: [0.22, 0.0], placeClearance: 0.01, // so101_arm_planner place_xy (arm base frame), place_clearance
    moveDuration: 3.0, // so101_arm_planner move_duration_sec: every arm move
    handoffTimeout: 60, handoffReleaseWait: 2.0, // handoff_timeout_sec, handoff_release_wait_sec
  },

  // Camera-guided backup (servo_backup.py ServoParams, overridden by the servo_* keys in pipeline.yaml)
  servo: {
    vMax: 0.12, kv: 1.5, vMin: 0.03, kw: 1.5, wMax: 0.4, turnFirst: 0.35, // servo_v_max, _kv, _v_min, _kw (default), _w_max, _turn_first
    distTol: 0.01, angleTol: 0.05, // servo_dist_tol, servo_angle_tol
    kTilt: 3.0, tiltRateMax: 0.8, sMin: -1.0, sMax: 2.0, // servo_k_tilt, servo_tilt_rate_max; s range (defaults)
    kPan: 1.5, panRateMax: 0.5, panMin: -0.3, panMax: 0.6, // servo_k_pan, _pan_rate_max (defaults), servo_pan_min/max
    imageAngleDeg: -9, imageHAngleDeg: -14, // servo_image_angle_deg, servo_image_h_angle_deg
    lostSec: 0.8, searchRate: 0.4, lostFailSec: 6.0, lostOkDist: 0.10, // servo_lost_sec, _search_rate, _lost_fail_sec, _lost_ok_dist
    timeout: 90, settleCycles: 5, viewMargin: 0.0, // servo_timeout_sec, servo_settle_cycles, servo_view_margin
    startS: -1.0, // servo_start_s: direct mode, camera tilt before the first sighting (−1 = level search view)
    trackRateHz: 5, trackMoveSec: 0.35, // so101_arm_planner track_rate_hz, track_move_sec (defaults)
    jump: { alpha: 0.5, maxJump: 0.15, resetAfter: 3 }, // JumpFilter defaults
  },

  // Arm joint targets [pan, lift, elbow, wrist_flex, wrist_roll] (rad), so101_arm_planner in pipeline.yaml.
  // The arm joints of the workspace's so101_description match so101_new_calib.urdf, so they apply as-is.
  poses: {
    search: [-0.43, -0.97, 0.45, 0.5, 0.0], // search_joints (tracking s = −1)
    approach: [-0.54, -0.5, 0.1, 1.06, 0.0], // approach_joints (s = 0)
    scan: [0.0, -1.0, 0.6, 1.2, 0.0], // scan_joints (s = 1)
    close: [0.126, -1.545, 0.977, 1.467, 0.0], // close_joints (s = 2)
    tuck: [0.0, -1.57, 1.57, 0.75, 0.0], // tuck_joints
    carry: [0.0, -1.57, 1.3, 0.27, 0.0], // carry_joints
    present: [0.0, -0.25, -1.3, -0.05, 0.0], // present_joints
  },
  // Gripper (real servo radians). Our follower's URDF draws the jaw with a −0.8038 rad offset
  // (so101_ee_follower.xacro), so the upstream model used here = real + 0.8038.
  gripper: { open: 1.5, closed: -0.95, urdfOffset: 0.8038 }, // gripper_open, gripper_closed

  // yolo_world_node (vision/config/yolo_world.yaml) and mission.launch.py
  vision: {
    rateHz: 10, // max_rate_hz
    minAreaPx: 40, maxAreaFrac: 0.25, maxAspect: 2.5, maxRange: 5, // min_area_px, max_area_frac, max_aspect, vision_max_range
    // gripper jaws in the 640×360 image: boxes CENTERED here are rejected (normalized x1, y1, x2, y2)
    ignoreRegions: [[0.84, 0.0, 1.0, 1.0], [0.6, 0.62, 0.84, 0.73], [0.7, 0.73, 0.84, 1.0]],
    measuredRangeM: 2.75, // ≈ 9 ft: farthest the team saw YOLO-World find the plushie (slides)
    rangeAreaPx: 150, // box size at that range (the earlier min_area_px 150 "cut off at ~2.7 m")
  },
};
