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
  // Optional: a full-bleed looping background on the home hero. Add
  //   heroLoop: { kind: "mp4", src: "assets/video/….mp4" }
  // (10–20 s, muted, H.264, under ~10 MB). Without it the animated grid is shown.

  // Main end-to-end demo (home + results). REQUIRED for the report.
  // Source: Autonomous_Mobile_Manipulator.MOV (Gloria), also in the slides.
  demoMain: {
    kind: "mp4",
    src: "assets/video/fetchbot-main.mp4",
    poster: "assets/video/fetchbot-main.jpg",
    title: "Full run, direct approach (1:24): reaches the plushie ~0:40, grips it ~0:50, hand-off ~1:22",
  },

  // Results → More videos (clips from the slides)
  demoTracking: { kind: "mp4", src: "assets/video/fetchbot-tracking.mp4", poster: "assets/video/fetchbot-tracking.jpg",
    title: "Camera tracking: the arm follows the plushie as we move it (3× speed)" }, // DynamicTrackingVid.mov
  demoGrasp:    { kind: "mp4", src: "assets/video/fetchbot-grasp.mp4", poster: "assets/video/fetchbot-grasp.jpg",
    title: "Grasping (2× speed)" }, // grasping.mov
  demoHandoff:  { kind: "mp4", src: "assets/video/fetchbot-handoff.mp4", poster: "assets/video/fetchbot-handoff.jpg",
    title: "Hand-off: the arm holds the plushie up until someone takes it" }, // arm reach up.mov
};
