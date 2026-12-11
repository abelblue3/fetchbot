/* =========================================================================
   VIDEO CONFIG — every video on the site is declared here.
   A page places a slot with:  <div data-media="slotName"></div>

   Each entry is one of:
     { kind: "youtube", id: "VIDEO_ID", title: "…" }          YouTube embed
     { kind: "mp4", src: "assets/video/file.mp4", poster: "…" } local file (keep < 50 MB)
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
    kind: "none",
    title: "Full run: search → detect → back in → grasp → hand-off",
    todo: "Our demo video: one full run, start command to the hand-off (YouTube link → kind: \"youtube\")",
  },

  // Results video grid
  demoStartPoses: { kind: "none", todo: "Montage: runs from 3+ different starting poses" },
  demoPerception: { kind: "none", todo: "Screen capture: /block_detector/debug_image while the arm scans and searches" },
  demoRviz:       { kind: "none", todo: "RViz: map, costmap, staging goal, Spin, the camera-guided backup, state markers" },
  demoGrasp:      { kind: "none", todo: "Close-up: wrist camera view of pre-grasp → grasp → lift" },

  // Failure reel (results → failure modes)
  failDetect: { kind: "none", todo: "Clip: missed / false detection" },
  failNav:    { kind: "none", todo: "Clip: Nav2 circling the goal, or parking out of reach" },
  failGrasp:  { kind: "none", todo: "Clip: gripper closes on air / plushie slips" },

  // Implementation page
  mountTest: { kind: "none", todo: "Clip: arm sweeping its range on the back mount, LiDAR still clear" },
};
