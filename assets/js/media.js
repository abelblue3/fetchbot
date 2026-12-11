/* =========================================================================
   VIDEO CONFIG — every video on the site is declared here.
   A page places a slot with:  <div data-media="slotName"></div>

   Each entry is one of:
     { kind: "youtube", id: "VIDEO_ID", title: "…" }          YouTube embed
     { kind: "mp4", src: "assets/video/file.mp4", poster: "…" } local file (keep < 50 MB)
     { kind: "drive", id: "DRIVE_FILE_ID", title: "…" }        Google Drive file shared "anyone with the link"
     { kind: "none", todo: "what to record" }                  dashed TODO box

   Borrowing someone else's video as a stand-in? Add
     placeholder: true, credit: "Team · course", creditUrl: "…"
   and it shows a "Placeholder video from …" badge. Replace all of those before submitting.
   The course report needs at least one video of our own (demoMain).
   ========================================================================= */
window.MEDIA = {
  // Full-bleed looping background on the home hero. Use a short (10–20 s),
  // muted, H.264 .mp4 under ~10 MB. Until then the animated grid is shown.
  heroLoop: { kind: "none", todo: "10–20 s muted loop of the robot backing up to the plushie and grabbing it" },

  // Main end-to-end demo (home + results). REQUIRED for the report.
  demoMain: {
    kind: "drive",
    id: "1kt_IjGq-M9MLYWVJx6mfGrr4xUdJIvud", // Autonomous_Mobile_Manipulator.MOV (Gloria), also in the slides
    title: "Full run, direct approach (1:24): reaches the plushie ~0:40, grips it ~0:50, hand-off ~1:22",
  },

  // Results video grid
  demoStartPoses: { kind: "none", todo: "Montage: runs from 3+ different starting poses" },
  demoPerception: { kind: "none", todo: "Screen capture: /block_detector/debug_image while the arm scans and searches" },
  demoRviz:       { kind: "none", todo: "RViz: map, costmap, staging goal, Spin, the camera-guided backup, state markers" },
  demoGrasp:      { kind: "drive", id: "1ltO6HIGJV5Z_xqKmbnI7Ia3fUps5qQqr", title: "Grasping (2× speed)" }, // grasping.mov, slides
  demoTracking:   { kind: "drive", id: "1RWmSnqGGu8jL2KSeezovUfOfFWhqzud_", title: "Camera tracking: the arm follows the plushie as we move it (3× speed)" }, // DynamicTrackingVid.mov, slides
  demoHandoff:    { kind: "drive", id: "1GuSZoNOBa7jJSjXbtNeDRV2JFG9Vvwj4", title: "Hand-off: the arm holds the plushie up until someone takes it" }, // arm reach up.mov, slides

  // Failure reel (results → failure modes)
  failDetect: { kind: "none", todo: "Clip: missed / false detection" },
  failNav:    { kind: "none", todo: "Clip: Nav2 circling the goal, or parking out of reach" },
  failGrasp:  { kind: "none", todo: "Clip: gripper closes on air / plushie slips" },

  // Implementation page
  mountTest: { kind: "none", todo: "Clip: arm sweeping its range on the back mount, LiDAR still clear" },
};
