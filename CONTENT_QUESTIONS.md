# FetchBot website: questions to fill out

Answer the questions below and let Claude know when you're done. Every answer goes into the website for you, so you don't need to touch any HTML.

**How to answer**
- Write after each `Answer:` line. Bullet points or rough notes are fine.
- Can't answer yet? Leave it blank or write `skip`.
- Doesn't apply? Write `n/a`, and its placeholder will be removed from the site.
- Files (photos, videos, CAD): put them in the folder named in the question, or paste a link.
- The owner shown for each section is a guess from git history. Reassign freely.

**Priority**
- 🔴 **Required by the report rubric.** The site doesn't meet the expectations without it.
- 🟡 **Strongly recommended.**
- ⚪ **Nice to have.**

---

## 1. Introduction (Home page)

_Owner: anyone_

**1.1 🔴 What is our team number?**
Answer: 38

**1.2 🟡 In one sentence, what does the demo video show?** Include the start pose, where the plushie was, and the total time. This sentence also appears under the video on Results.
Answer:



---

## 2. Design

_Owner: Abel, with the whole team_

### Success criteria
These are the targets we set. Section 5.1 asks what we actually achieved.

**2.1 🔴 What end-to-end success rate are we aiming for?** For example "≥ 70% over 10+ trials".
Answer:
- The rate for the bot to complete

**2.2 🟡 What grasp success rate do we expect once the robot has parked?**
Answer:

**2.3 🟡 What is the maximum acceptable error in the plushie's estimated position?** For example "< 3 cm".
Answer:

**2.4 🟡 How many different starting poses will we test?**
Answer:

**2.5 🟡 What is the maximum time per run?** For example "< 3 min".
Answer:

### Design choices

**2.6 🟡 Why did we put the arm on the back instead of the front?** In our own words: tipping, the camera's view, cable reach, the LiDAR, or something else.
> ✏️ Your answer stops mid-sentence ("We initally…"). The site uses the first part (front camera can't be removed). Please finish it.
Answer: The front of the turtlebot have camera in front which we can't remove. We initally 

**2.7 🔴 How is the arm powered: from the TurtleBot battery or a separate pack?** If it's a separate pack, which one (voltage, model)?
Answer:

### Stability widget
The stability widget uses estimated masses: base 1.0 kg, arm base 0.15 kg, each arm link 0.2 kg, gripper 0.08 kg.

**2.8 ⚪ Did anyone weigh the robot or the arm?** Give any real numbers in kg.
Answer:

---

## 3. Implementation

_Owner: Corey (hardware), Chase (camera)_

### Hardware

**3.1 🟡 What camera model is on the wrist?** Give the brand and model, plus a link to its product page or data sheet if you have one.
Answer:

**3.2 🟡 Who owns or provided the wrist camera?**
Answer:

**3.3 🔴 Describe the caster platform and arm mount.**
- What is it made of (3D-printed PLA, laser-cut acrylic, wood, …)?
- How does it attach to the TurtleBot?
- What casters does it use, and how many?
- Anything you had to redesign?

Answer:

**3.4 🟡 How much mounting hardware did we use (screws, standoffs, brackets)?** Rough counts are fine.
Answer:

**3.5 ⚪ Which LiDAR is on our TurtleBot: LDS-01 or LDS-02?** It's printed on the sensor.
Answer:

**3.6 ⚪ Which Raspberry Pi model is it (3B+, 4B, …)?**
Answer:

### Photos
The rubric asks you to describe the hardware, and photos are the clearest way to show it. Put the files in `assets/img/`. Phone photos are fine and will be resized.

**3.7 🔴 Add a photo of the full robot from the side, with the arm tucked on the back.**
File name:

**3.8 🟡 Add a close-up of the wrist camera on the gripper, with the wiring visible (servo cable, USB, power).**
File name:

**3.9 🟡 Add a photo or CAD render of the caster platform and mount.** If you have CAD, also export a 3D model as `assets/models/mount.glb` so it can be rotated in the browser.
File name:

---

## 4. Results

_Owner: whoever runs the trials_

### Videos
Upload the videos to YouTube (Unlisted is fine) and paste the links here.

**4.1 🔴 Demo video: one full run, from the start command to delivery.** The rubric requires at least one video.
Link:

**4.2 ⚪ Optional clips (paste any you have):**
- Runs from 3 or more different starting poses (montage):
- Debug image while the arm scans and searches:
- RViz view (map, staging goal, Spin and BackUp):
- Close-up of the grasp (pre-grasp → grasp → lift):
- A failure (missed detection, Nav2 circling, or a missed grasp):
- 10–20 s muted loop of the robot backing up and grabbing, for the Home page:

### Trial log
**4.3 🔴 Log one row per test run in the table below.** It replaces the fake sample data on the Results page.
- Coordinates are in meters, measured from one corner of the test area (x to the right, y up).
- `heading` is the robot's direction in degrees (0 = along +x).
- A stage gets ✓ only if it succeeded. Once a stage fails, the stages after it are ✗.
- Rough positions from tape marks are fine.

Test area size (m): width ___ × height ___
Drop-off spot (x, y): ___

| # | Robot start (x, y, heading°) | Plushie (x, y) | Detect | Nav | Grasp | Deliver | Time (s) | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | |
| 2 | | | | | | | | |
| 3 | | | | | | | | |
| 4 | | | | | | | | |
| 5 | | | | | | | | |
| 6 | | | | | | | | |
| 7 | | | | | | | | |
| 8 | | | | | | | | |
| 9 | | | | | | | | |
| 10 | | | | | | | | |

**4.4 🟡 Looking at the trials, which stage failed most often, and why?**
Answer:

### Failures
**4.5 🟡 Detection failures: besides lighting and the HSV misses we already list, what else went wrong?**
Answer:

**4.6 🟡 Grasp failures: what did we see?** For example position error, the jaws pushing the plushie away, or a squashed plushie fooling the gripper-angle check.
> ✅ Pre-filled on the Results page from the Dec 7 commits: out of reach straight down, moving jaw on the far side, jaws not closing, grasp check rejecting good grasps. Add anything else you saw.
Answer:

**4.7 🟡 What did we change to fix the grasp failures?**
> ✅ Pre-filled from the commits: tilted approaches, gripper roll, deeper grasp, close to −0.95, check off. Correct anything that's wrong.
Answer:

### Localization accuracy
The vision team's test procedure is in `docs/arm_camera_test.md` in the vision repo.

**4.8 ⚪ Place the plushie at each distance, compare the estimated position with the tape-measured one, and fill in the error.**

| Distance (m) | Mean error (cm) | Std dev (cm) | # samples |
|---|---|---|---|
| 0.5 | | | |
| 1.0 | | | |
| 1.5 | | | |
| 2.0 | | | |

---

## 5. Conclusion

_Owner: whole team_

**5.1 🔴 Fill in what we achieved against each target from section 2.**

| Criterion | Achieved | Met? (✓ / ✗) |
|---|---|---|
| End-to-end task completion | | |
| Grasp success after parking | | |
| Localization error | | |
| Starting-pose variety | | |
| Time per run | | |

**5.2 🟡 Did the autonomous search work on the real robot?** This means finding a plushie that isn't in view at the start.
Answer:

**5.3 🟡 Was the YOLO-World detector used in any real runs, or only prototyped?**
Answer:

**5.4 🔴 In one or two sentences, did FetchBot do what we set out to do?**
> ✅ Provisional verdict on the Conclusion page: "the full fetch works on the real robot". Confirm or rewrite it.
Answer:

**5.5 🟡 Timeline: when did we do full runs on the real robot, the showcase demo and the final trials?** Give dates and a short description of each.
> ✅ A Dec 7 row is on the site from the commits. Still needed: the date of the first successful full run (if not Dec 7), the showcase demo and final trials.
Answer:

**5.6 🟡 Did the Nav2 approach (staging, then Spin, then BackUp) work on the full robot?** What did we change after testing it?
> ✅ Pre-filled from the commits: re-measure from staging, re-aim, BackUp, then check and back up the rest; Spin tolerance and retry. Correct it if needed.
Answer:

**5.7 🔴 Flaws and hacks: what else is held together with tape?** For example zip ties, magic numbers, manual resets, or things we did by hand during the demo. The rubric asks for these explicitly, and honesty scores well.
Answer:

**5.8 🟡 Lessons learned: a short paragraph on what we'd do differently, and what we learned about integrating hardware and software.**
Answer:

---

## 6. Team

_Owner: each person answers for themselves_

**6.1 🔴 Abel: confirm your bullet list on the Team page, then add or remove items.**
Answer:

**6.2 🔴 Chase: confirm your bullet list, then add or remove items.**
Answer:

**6.3 🔴 Gloria: confirm your bullet list, then add or remove items.**
Answer:

**6.4 🔴 Corey: confirm your role ("Hardware & CAD"), then list what you did.** Hardware work doesn't show up in git, so this is the only record of it. For example: mount and caster platform design, CAD, printing, assembly, testing.
Answer:

**6.5 🔴 Contributions matrix: correct the rows below.** Use ● for lead, ○ for contributed and – for not involved.

| Area | Abel | Chase | Gloria | Corey |
|---|---|---|---|---|
| Arm mount & caster platform (CAD, build) | ? | ○ | ? | ? |
| SO-101 stack, calibration & bringup | – | ● | – | ? |
| Wrist camera & calibration | – | ● | – | ? |
| Vision (HSV node, tuning, YOLO-World) | – | ○ | ● | – |
| Mission state machine, parking, arm planner | ● | ○ | – | – |
| Back-mount integration (Spin/BackUp, LiDAR filter) | ○ | ● | – | – |
| Testing & data collection | ? | ? | ? | ? |
| Website, video & slides | ● | ? | ? | ? |

**6.6 🟡 Add a group photo with the robot.**
File name:

**6.7 ⚪ Acknowledgments: who should we thank (TAs, lab staff, anyone who lent parts)?**
Answer:

---

## 7. Additional materials

_Owner: Abel (links), Corey (CAD)_

**7.1 🟡 Has `abel_branch` been merged into `main` yet?** If so, the code links can point to `main`.
> ✏️ Update: the site now links to `corey-cad-transforms`. Tell us when that branch is merged into `main`.
Answer: No

**7.2 🔴 CAD files for the mount and caster platform.** Put STL or STEP files in `assets/cad/` (each file must be under 100 MB) or paste a link (Onshape, Google Drive). Also list the material, how it attaches, and the print settings if it's 3D-printed.
Answer: 

**7.3 ⚪ Did we design our own wrist-camera mount?** If yes, add its CAD the same way as 7.2.
Answer:

**7.4 ⚪ Link to the Feetech STS3215 servo data sheet.** Use the one from wherever we bought the arm or servos.
Answer:

**7.5 🔴 Link to the showcase slides.** In Google Slides, choose File → Share → Publish to web → Embed, and paste the `src` URL.
Answer:

---

## 8. 3D arm model page

**8.1 ⚪ How far behind the wheel axle does the arm sit, and how high (in cm)?** These numbers make the 3D model match the real mount.
> ✅ Answered by Corey's CAD transforms (`mount_x` −0.102 m, `mount_z` 0.012 m). The 3D model uses them now. No answer needed.
Answer:

---

## 9. New questions (added Dec 8, after the switch to `corey-cad-transforms`)

**9.1 🔴 How tall is the plushie, measured with a ruler (cm)?** The code uses a 10 cm guess (`object_diameter`). It sets the vision plane and the grasp height, so it affects accuracy.
Answer:

**9.2 🟡 What date did the first full fetch work on the real robot?**
Answer:

**9.3 🟡 Carry pose: what's the plan for holding the plushie while driving?** Which pose, what you've tried, and what goes wrong with the current tuck pose (drops it, blocks the LiDAR, tips the robot…).
Answer:

**9.4 🟡 Finding the person: how will the robot detect who to hand it to?** For example YOLO person detection, an ArUco tag, or a face detector. What's built so far?
Answer:

**9.5 ⚪ Does the robot use one Raspberry Pi or two (one for the TurtleBot, one for the arm)?** A commit mentions "the arm Pi".
Answer:

**9.6 ⚪ Is `corey-grasping-improvements` (straight-line grasp, retries, grasp check) going to be merged?** The site lists it only as future work for now.
Answer:
