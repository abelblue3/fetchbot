# FetchBot: EECS C106A Final Project Website

Static site for our TurtleBot3 + SO-101 mobile manipulation project (the course's final report). It's plain HTML/CSS/JS with **no build step**: edit a file, refresh the browser, push.

## Source of truth

The site describes the robot as built in our ROS 2 workspace. When the robot changes, update the site from these:

- **Workspace:** https://github.com/pitothepi/eecs-206-final-project-ws. The team works on the **`servo-backup`** branch (the full `mobile_manipulation` pipeline: camera-guided approach, grasp monitoring and retries, carry and hand-off, CAD-measured transforms; it builds on `corey-cad-transforms`); `main` has only the arm bringup and camera work so far. Its `CLAUDE.md`, `magic_words.txt` and `mobile_manipulation/README.md` are the best summaries. Code links follow `SITE.repoBlob` in `assets/js/site.js`: switch it to `main` once the branch is merged.
- **Vision:** https://github.com/gloli3/autonomous_mobile_manipulation (`corey-hsv-improvements` branch, which is what the workspace's `vision/` submodule pins).
- **Numbers used by the widgets:** `assets/js/robot-params.js`. Each value names the repo file it came from.

## Report requirements → pages

The nav is exactly the seven sections the course asks for:

| Requirement (report instructions §2) | Page |
|---|---|
| 1 Introduction: goal, why it's interesting, real-world applications | `index.html` |
| 2 Design: criteria, design, trade-offs, robustness/durability/efficiency | `design.html` |
| 3 Implementation: hardware, parts, software, launch files/URDFs, full run | `implementation.html` (+ `simulation.html`, the 3D arm model, linked from it) |
| 4 Results: how well it worked, pictures, **at least one video** | `results.html` |
| 5 Conclusion: criteria met, difficulties, flaws/hacks, improvements | `conclusion.html` |
| 6 Team: bios and contributions | `team.html` |
| 7 Additional materials: code, URDFs, launch files, CAD, data sheets, links | `materials.html` |

Submit the site's URL on Gradescope. The video must be linked from the site (`demoMain` in `media.js`).

## Preview locally

```bash
python -m http.server 8000
# then open http://localhost:8000
```

A local server matches GitHub Pages. Opening the HTML files directly mostly works, but the 3D arm model and YouTube embeds need a server.

## Where things live

| What you want to change | File |
|---|---|
| Project name, repo links, team list in the footer | `assets/js/site.js` → `SITE` |
| Nav order / adding a page | `assets/js/site.js` → `PAGES` (pages outside the nav: `SUBPAGES`) |
| Links to code files | `<a data-code="mobile_manipulation/…">` (workspace) or `data-code="vision:…"` (vision repo), resolved by `site.js` |
| **Any video** | `assets/js/media.js` |
| **Trial results** (map, table, funnel) | `assets/js/trials.js` |
| Robot dimensions, mount, camera intrinsics, mission numbers (all widgets) | `assets/js/robot-params.js` |
| Colors, fonts, spacing | top of `assets/css/style.css` (`:root` tokens) |
| Page text | the `.html` file for that page |
| Home-page robot (intro timing, drag rules, art) | `assets/js/hero-robot.js` |
| 2-link IK/FK math shared by the hero robot and the stability widget | `assets/js/kinematics.js` |
| 3D arm model (scene, IK, pick-and-place, plushie/drop spots) | `assets/js/so101-sim.js` |
| Full-mission simulation (state machine, servo, wrist-camera detection) | `assets/js/so101-mission.js` (numbers in `robot-params.js`: `mission`, `servo`, `poses`, `gripper`, `vision`) |
| SO-101 URDF + meshes (third-party, Apache-2.0, unmodified) | `assets/so101/` (see `NOTICE.md` there) |

## The 3D arm model

`simulation.html` loads the real SO-101 from TheRobotStudio's [SO-ARM100](https://github.com/TheRobotStudio/SO-ARM100) repo (`Simulation/SO101/so101_new_calib.urdf` and its STL meshes, copied into `assets/so101/`) with three.js and urdf-loader. It's mounted on the back of a TurtleBot3, like ours, with a box camera at the real `cam_wrist_xyz` offset. Visitors can move each joint, drag a target for live inverse kinematics, or play a pick-and-place of the plushie. In **Full mission** mode (`so101-mission.js`) the TurtleBot drives: it runs the `servo-backup` state machine with the `pipeline.yaml` numbers and only knows what its simulated wrist camera detects (a camera with the real intrinsics, rendered offscreen at 10 Hz, filtered by the `yolo_world.yaml` rules). `window.SO101Mission` has test hooks (`enter`, `setRobot`, `setPlushie`, `run`, `take`, `state`).

- It needs a web server. Browsers block the model files on `file://`.
- To update the model, copy the same files from a newer upstream commit and update the commit hash in `assets/so101/NOTICE.md`.
- The arm's platform placement is approximate (`init()` in `so101-sim.js`). The start and drop spots are `CUBE_HOME` / `DROP` at the top of that file, in the arm's frame.

## The home-page robot

The hero robot is interactive: drag the elbow or wrist knob to rotate a joint, drag the gripper to move the whole arm (inverse kinematics), or drag the TurtleBot body to drive. Lower the gripper onto the plushie to pick it up, lift it, and set it back on the floor to let go. Keyboard works too: Tab to a part, use the arrow keys, and press Enter to release.

On the first visit in a browser tab, a ~2.6 s intro plays in sync with the headline: the robot backs in, "See it." appears with the wrist camera's cone, "Grab it." appears as the arm unfolds, and "Bring it back." appears as it settles. Later visits in the same tab skip it, and **↻ Replay** plays it again. Visitors with "reduce motion" turned on never see it.

Without JavaScript, `assets/img/robot-hero.svg` shows instead. That file is **generated** from the final intro frame, so regenerate it (render the page, copy the `.hero-svg` element) after changing the art rather than editing it by hand.

## Placeholder convention

Everything still missing is marked so it's easy to find and **visibly orange on the page**:

- `<div class="placeholder" data-todo="what goes here">`: a dashed box for missing photos, plots and embeds
- `<span class="todo">what goes here</span>`: inline missing text
- `kind: "none"` in `media.js`: a video slot not filled yet
- `sample: true` in `trials.js`: fake trial data (shows a "SAMPLE DATA" badge)

List everything left to do:

```bash
grep -rn --include=*.html -E 'class="todo"|data-todo' .
grep -n 'kind: "none"' assets/js/media.js
grep -c 'sample: true' assets/js/trials.js
```

**Before submitting, the video and trial ones must be empty, and every TODO resolved or removed.**

## Adding media

- **Videos:** upload long demos to YouTube (unlisted is fine) and set `{ kind: "youtube", id: "…" }` in `media.js`. Short clips can go in `assets/video/` as H.264 `.mp4` with `{ kind: "mp4", src: "assets/video/clip.mp4" }`. A rosbag recorded with `record.launch.py` plus an RViz screen recording makes a good Results clip.
- **Hero background loop:** a 10–20 s muted clip under ~10 MB, set as `heroLoop` in `media.js`.
- **Images:** WebP or JPG under ~500 KB in `assets/img/`. Replace a placeholder div with `<figure><img src="assets/img/x.webp" alt="…"><figcaption>…</figcaption></figure>`.
- **3D mount:** export the platform/mount CAD as glTF binary and save it as `assets/models/mount.glb`. The viewer on the implementation page picks it up automatically.
- **Limits:** GitHub rejects files over 100 MB, and Pages sites should stay under 1 GB total.

## Math and code

- Math is rendered by KaTeX on pages whose `<body>` has `data-math` (design, implementation, simulation). Use `$…$` inline and `$$…$$` for display. On those pages, write a literal dollar sign as `\$`.
- Code blocks: `<pre><code class="language-python">…</code></pre>` (python, bash and yaml are loaded). Escape `<` as `&lt;`. Excerpts on the site are copied from the repo; keep them in sync.

## Logging a trial

Add a row to `assets/js/trials.js` (and delete the sample rows):

```js
{ id: 13, start: { x: 1.2, y: 0.8, theta: 90 }, object: { x: 2.5, y: 1.9 }, objectType: "yellow plushie",
  detect: true, nav: true, grasp: true, deliver: true, time: 154, note: "" },
```

The map, table and funnel on the Results page all update from this one list.

## Deploying

The site will be hosted on GitHub Pages. `.nojekyll` is already in place, and all paths are relative, so the site works at `username.github.io/repo-name/`.
