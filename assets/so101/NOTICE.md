# SO-101 robot model: third-party files

The files in this folder come from **SO-ARM100** by TheRobotStudio:

- Repository: https://github.com/TheRobotStudio/SO-ARM100
- Source folder: `Simulation/SO101/`
- Commit: `141aea7bcac2744d92998e30268c413202a56f96`
- License: Apache License 2.0 (see [`LICENSE`](LICENSE), copied from the repository)

All files are **unmodified** copies:

- `so101_new_calib.urdf`
- `assets/base_motor_holder_so101_v1.stl`
- `assets/base_so101_v2.stl`
- `assets/motor_holder_so101_base_v1.stl`
- `assets/motor_holder_so101_wrist_v1.stl`
- `assets/moving_jaw_so101_v1.stl`
- `assets/rotation_pitch_so101_v1.stl`
- `assets/sts3215_03a_no_horn_v1.stl`
- `assets/sts3215_03a_v1.stl`
- `assets/under_arm_so101_v1.stl`
- `assets/upper_arm_so101_v1.stl`
- `assets/waveshare_mounting_plate_so101_v2.stl`
- `assets/wrist_roll_follower_so101_v1.stl`
- `assets/wrist_roll_pitch_so101_v2.stl`

They are used by `simulation.html` / `assets/js/so101-sim.js` to render the arm.

To update from upstream, download the same paths from a newer commit and update the hash above. Keep the folder layout: the URDF refers to its meshes as `assets/<name>.stl`.
