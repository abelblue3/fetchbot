/* =========================================================================
   ROBOT PARAMETERS — shared by every interactive widget, the home-page robot
   and the 3D arm model. Where a value comes from the team workspace
   (github.com/pitothepi/eecs-206-final-project-ws, abel_branch) the file is named.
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
  // Caster platform under the back-mounted arm (estimate: measure the real one)
  addedCaster: { x: -0.22, y: 0 },
  baseMass: 1.0, // TurtleBot3 Burger incl. battery
  baseCom: { x: -0.035, y: 0, z: 0.08 },

  // SO-101 follower arm, mounted on the BACK
  arm: {
    mountX: -0.12, // robot_bringup.launch.py mount_x (TUNE in the repo)
    mountYaw: 180, // robot_bringup.launch.py mount_yaw = π: the arm faces backward
    shoulderZ: 0.12, // shoulder-lift axis height above the floor (estimate)
    L1: 0.116, // shoulder → elbow (so101_new_calib.urdf)
    L2: 0.135, // elbow → wrist (so101_new_calib.urdf)
    L3: 0.10, // wrist → fingertip, gripper pointing straight down
    panLimit: 110, // ± shoulder pan range (URDF)
    minReach: 0.08, // closest the gripper can get to its own base (self-collision)
    holdHeight: 0.02, // fingertip height above the floor while carrying (tip-over widget)
    // masses for the stability widget (estimates)
    baseMass: 0.15, // base servo + mount bracket, sits at the mount point
    linkMass: 0.2, // upper arm + forearm, split evenly at each link midpoint
    gripperMass: 0.08, // wrist + gripper, midway between wrist and fingertip
  },

  // 130° UVC wrist camera at 640×360 (so101_bringup/config/cameras/calibrations/cam_wrist.yaml:
  // the 1080p calibration scaled by 1/3). Height and tilt: the scan pose
  // (pipeline.yaml scan_joints [0, -1.0, 0.6, 1.2, 0]) from URDF forward kinematics (estimate).
  camera: {
    x: 0.0, // measured from the point on the floor below the camera
    z: 0.22, // height above the floor in the scan pose
    tilt: 44, // pitch down from horizontal in the scan pose
    width: 640,
    height: 360,
    fx: 413.04,
    fy: 413.79,
    cx: 326.93,
    cy: 189.86,
  },

  // Target: yellow plushie. mission.launch.py object_diameter (0.065 default, TUNE);
  // vision intersects the floor-parallel plane at half this height.
  objectHeight: 0.065,

  // Mission / Nav2 numbers (config/pipeline.yaml, mission.launch.py)
  mission: {
    dStandoff: 0.35, // base_footprint → target when parked
    staging: 0.7, // staging pose distance before the Spin + BackUp
    xyTol: 0.15, // Nav2 xy_goal_tolerance
    deliverTol: 0.35, // drop-off counts as reached within this distance
  },
};
