<p align="center"><img src="assets/img/favicon.svg" alt="FetchBot logo" width="96"></p>

# FetchBot: EECS C106A Final Project Website

This is the report website for Team 38's FetchBot: a TurtleBot3 with an SO-101 arm on its back that finds a yellow plushie, picks it up and brings it back.

Live site: https://abelblue3.github.io/fetchbot

The site is plain HTML, CSS and JavaScript. There is **no build step**: edit a file, refresh the browser, push.

## Where the facts come from

The site describes the robot as it is in the team's code. When the robot changes, update the site from these:

- **Robot code (ROS 2 workspace):** https://github.com/pitothepi/eecs-206-final-project-ws
  - The team works on the **`servo-backup`** branch. It has the full pipeline: camera-guided approach, grasp checking and retries, carry and hand-off.
  - `main` only has the arm setup and camera work so far.
  - Good summaries in that repo: `CLAUDE.md`, `magic_words.txt` and `mobile_manipulation/README.md`.
  - The site currently matches commit `ea2962f` (Dec 10).
- **Vision code:** https://github.com/gloli3/autonomous_mobile_manipulation, branch `corey-hsv-improvements`. The workspace's `vision/` folder pins commit `9de6f2c`.
- **Numbers used by the interactive widgets:** `assets/js/robot-params.js`. Each value says which repo file it came from.

Code links on the site point at the `servo-backup` branch. Once it's merged, change `SITE.repoBlob` in `assets/js/site.js` to `main`.

## Course requirements → pages

The course's report instructions (§2) ask for seven sections. The site's menu has exactly those seven pages:

| Required section | Page |
|---|---|
| 1 Introduction: goal, why it's interesting, real-world uses | `index.html` |
| 2 Design: criteria, chosen design, trade-offs, robustness/durability/efficiency | `design.html` |
| 3 Implementation: hardware, parts, software, launch files and URDFs, full run | `implementation.html`, plus `simulation.html` (the 3D model, linked from it) |
| 4 Results: how well it worked, pictures, **at least one video** | `results.html` |
| 5 Conclusion: criteria met, difficulties, flaws and hacks, improvements | `conclusion.html` |
| 6 Team: bios and contributions | `team.html` |
| 7 Additional materials: code, CAD, data sheets, links | `materials.html` |

Submit the site's URL on Gradescope. The site must link to the demo video (`demoMain` in `assets/js/media.js`).

## Preview it on your computer

```bash
python -m http.server 8000
# then open http://localhost:8000
```

Use a local server like this. If you open the HTML files directly, the 3D model and the full-mission simulation won't load.

## Where things live

| To change… | Edit |
|---|---|
| Page text | that page's `.html` file |
| Any video | `assets/js/media.js` |
| Robot sizes, arm mount, camera, mission numbers (used by all widgets) | `assets/js/robot-params.js` |
| Project name, repo links, team names in the footer | `SITE` in `assets/js/site.js` |
| Menu order, adding a page | `PAGES` in `assets/js/site.js` (pages outside the menu: `SUBPAGES`) |
| Links to code files | write `<a data-code="mobile_manipulation/…">` (robot repo) or `data-code="vision:…"` (vision repo); `site.js` turns them into GitHub links |
| Colors, fonts, spacing | the `:root` block at the top of `assets/css/style.css` |
| Home-page robot | `assets/js/hero-robot.js` |
| Arm math shared by the home-page robot and the tipping widget | `assets/js/kinematics.js` |
| 3D arm model | `assets/js/so101-sim.js` |
| Full-mission simulation | `assets/js/so101-mission.js` (its numbers are in `robot-params.js`: `mission`, `servo`, `poses`, `gripper`, `vision`) |
| SO-101 model files (third-party, Apache-2.0, unmodified) | `assets/so101/` (see `NOTICE.md` there) |

## After editing CSS or JavaScript: bump the version

Each page loads the CSS and JS with a version tag, like `style.css?v=20261216`. Browsers keep old copies, so **after changing a `.css` or `.js` file, change the tag on every page** (any new value works, e.g. today's date). Otherwise visitors may see the old version.

`so101-mission.js` also imports `./so101-sim.js?v=…` near its top. That tag must match the one in `simulation.html`, or the simulation loads two separate copies and breaks.

## The 3D model and simulation (`simulation.html`)

The page loads the real SO-101 arm (from TheRobotStudio's [SO-ARM100](https://github.com/TheRobotStudio/SO-ARM100) repo, `Simulation/SO101/so101_new_calib.urdf` and its meshes, copied into `assets/so101/`). It shows the arm on the back of a TurtleBot3 at the measured mount position, with the wrist camera where ours is.

- **Arm mode:** visitors move each joint, drag a target to see the arm solve for it, or play a pick-and-place of the plushie.
- **Full mission mode:** the TurtleBot drives and runs the same steps as our robot's state machine, with the same settings. It only knows what its simulated wrist camera sees: a camera with our real lens values, rendered 10 times a second and filtered by the same rules as our detector.
- For automated tests, `window.SO101Mission` has hooks such as `enter`, `setRobot`, `setPlushie`, `run`, `take` and `state`.
- To update the arm model, copy the same files from a newer upstream commit and update the commit hash in `assets/so101/NOTICE.md`.

## The home-page robot

The robot at the top of the home page is interactive. Drag the elbow or wrist knob to turn a joint, drag the gripper to move the whole arm, or drag the TurtleBot to drive. Lower the gripper onto the plushie to pick it up, and set it back down to let go. It also works with the keyboard: Tab to a part, then use the arrow keys, and Enter to let go.

On a visitor's first visit in a browser tab, a short (~2.6 s) intro plays alongside the headline "See it. Grab it. Bring it back." Later visits in the same tab skip it, and **↻ Replay** plays it again. It never plays for visitors who have "reduce motion" turned on.

Without JavaScript, the picture `assets/img/robot-hero.svg` shows instead. That file is copied from the robot's final intro frame, so if you change the robot's drawing, regenerate it (open the page, copy the `.hero-svg` element) instead of editing it by hand.

## What's still missing

Anything not done yet shows up **orange on the page**:

- `<div class="placeholder" data-todo="what goes here">`: a dashed box for a missing photo, plot or embed
- `<span class="todo">what goes here</span>`: missing text
- `kind: "none"` in `media.js`: an empty video slot

To list them all:

```bash
grep -rn --include=*.html -E 'class="todo"|data-todo' .
grep -n 'kind: "none"' assets/js/media.js
```

**Before submitting, fill in or remove every orange item.**

## Adding media

- **Videos:** our videos live in `assets/video/` as H.264 `.mp4` files, each with a `.jpg` poster frame, and are listed in `media.js` as `{ kind: "mp4", src: "assets/video/clip.mp4", poster: "assets/video/clip.jpg", title: "…" }`. Phone videos (`.MOV`, often HEVC) don't play in every browser and can be huge, so convert them first, e.g. `ffmpeg -i in.mov -vf "scale=-2:720,fps=30" -c:v libx264 -crf 26 -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart out.mp4`. Keep each file well under GitHub's 100 MB limit. YouTube (`{ kind: "youtube", id: "…" }`) and Google Drive (`{ kind: "drive", id: "…" }`) embeds also work.
- **Slides:** the Materials page shows `assets/slides/slide-01.jpg`, `slide-02.jpg`, … and links `fetchbot-showcase-slides.pdf`. To update them, download the deck as PDF (File → Download → PDF), save each page as a 1600-px-wide JPG with the same names, and update the slide titles in `data-titles` in `materials.html` (one per slide, separated by `|`).
- **Home-page background video (optional):** a 10–20 s silent loop under ~10 MB, saved as `.mp4` and added as `heroLoop` in `media.js`.
- **Photos:** WebP or JPG under ~500 KB in `assets/img/`. Replace the placeholder box with `<figure><img src="assets/img/x.webp" alt="…"><figcaption>…</figcaption></figure>`.
- **3D mount model:** export the platform and mount CAD as `.glb` and save it as `assets/models/mount.glb`. The viewer on the Implementation page shows it automatically.
- **Size limits:** GitHub rejects files over 100 MB, and the whole site should stay under 1 GB.

## Math and code on the pages

- Math uses KaTeX on the Design, Implementation and Simulation pages (their `<body>` has `data-math`). Write `$…$` for inline math and `$$…$$` for a displayed equation. On those pages, write a real dollar sign as `\$`.
- Code blocks: `<pre><code class="language-python">…</code></pre>` (Python, Bash and YAML are supported). Write `<` as `&lt;`. Code excerpts are copied from the robot repo, so update them when the code changes.

## Publishing

The site is hosted on GitHub Pages from the `abelblue3/fetchbot` repo. Pushing to GitHub updates the live site within a minute or two. All links are relative, and `.nojekyll` is in place, so it works at `username.github.io/repo-name/`.
