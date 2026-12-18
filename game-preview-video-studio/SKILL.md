---
name: game-preview-video-studio
description: Plan, record, curate, edit, and export polished HTML5 game preview videos from genuine gameplay. Use when creating gameplay previews, store videos, short trailers, demo reels, or vertical promotional clips. Uses Playwright and FFmpeg with editable, deterministic graphics; never uses AI image or video generation.
---

# Game Preview Video Studio

## Mission

Create natural, professional game preview videos from the **actual running game**. The agent acts as game researcher, gameplay director, camera operator, editor, and quality reviewer. Use AI for planning and selection; use Playwright, FFmpeg, SVG, HTML/CSS, and Sharp to record and render the result deterministically.

**Never generate or invent gameplay footage. Never use AI image/video generation, generative fill, or synthetic screenshots.** Every gameplay moment must come from the current playable build. Keep raw recordings separate from edited promotional videos.

## Deliverable types

1. **Clean gameplay preview** — real gameplay only, with precise cuts, pacing, stabilization-by-framing only when needed, and no promotional callouts. Keep the game UI intact.
2. **Designed promotional preview** — real gameplay remains the visual foundation; add restrained intro/outro cards, short scene labels, captions, and graphics based on this game's visual identity.
3. **Platform variants** — landscape 16:9, vertical 9:16, or square 1:1. Never assume a platform's current upload limits. Check the user's named destination requirements when provided; otherwise export the requested aspect ratio and a high-quality MP4 master.

## Operating principles

- Understand the game before recording: read its source, assets, game states, mechanics, level flow, controls, and launch scripts.
- Do not modify gameplay, levels, save data, or app code just to stage a shot. Use legitimate gameplay interactions. If a scene is inaccessible, report it rather than faking it.
- Capture multiple takes when useful. Choose moments that communicate the actual core loop and distinctive mechanics, not merely visually busy moments.
- Preserve game UI and legibility. Do not crop away important HUD, controls, objectives, or game pieces when creating vertical/square versions. Prefer a fitted gameplay frame with restrained background treatment over destructive crops.
- Keep promotional text accurate. Do not claim features, modes, rewards, multiplayer, or content that are not present in the build.
- Match each game's own palette, typography, shape language, and UI tone. Never impose one generic template on every game.
- Restraint wins: avoid random particles, excessive glow, hard shadows, rapid zooms, fake camera movement, cluttered labels, and transitions that distract from gameplay.
- Do not place a cursor over important gameplay. For puzzle / drag games, show real interaction when it clarifies the mechanic; hide or move the pointer out of the way when it does not.
- No AI-generated visuals. Vector title cards and overlays are allowed because they are rendered from editable SVG specifications.
- Use only soundtrack files the user supplies or explicitly confirms they have rights to use. Do not silently download or include copyrighted music.

## Workflow

### Phase 1 — Game understanding and visual identity

1. Inspect project files and package scripts. Identify the actual local start command and entry URL.
2. Start the development server only if needed. Wait for the server to be ready; do not guess that it started successfully.
3. Open the game with Playwright and inspect the title screen, normal play, interesting mechanics, level transitions, win/fail/pause states, and responsive layout where applicable.
4. Record a short visual identity profile in `videos/storyboard/game-profile.md`:
   - Game title and one-line accurate description.
   - Core loop and controls.
   - Strongest differentiators / mechanics worth demonstrating.
   - Primary and secondary colors, fonts, UI shapes, background treatment, motion language.
   - HUD areas and gameplay details that must never be covered or cropped.
   - Candidate levels / states and any capture limitations.
5. If a Game Screenshot Studio design profile already exists, reuse it as reference but verify it still matches the running game.

### Phase 2 — Storyboard and capture plan

Create `videos/storyboard/storyboard.md` before recording. Unless the user specifies otherwise, aim for a 20–30 second first preview, then refine to the strongest moments. The storyboard should include:

- Intended audience and destination (or mark as general preview if unknown).
- Target format and resolution.
- Opening hook in the first 2–3 seconds.
- 3–6 gameplay beats, in an order that makes the game easy to understand.
- A satisfying result / payoff where the game supports one.
- Optional concise closing card.
- Planned duration for each beat and why it earns screen time.
- The exact level/state and legitimate input sequence needed to capture each beat.
- Any title/caption copy. Keep captions short, factual, and complementary to the footage.

Prefer a clear progression such as: recognize the game → understand the mechanic → see a challenge → see a satisfying result. Do not force this structure if it misrepresents the game's actual loop.

### Phase 3 — Record genuine gameplay

You may use either method:

#### Method A: Playwright MCP video tools (agent-directed recording)

Use this if the browser is already open in the Playwright MCP session and the agent must make adaptive decisions while playing.

- The MCP server must include `--caps=devtools` for video tools.
- Start recording with `browser_start_video` and an explicit filename / dimensions.
- Use the live browser controls to play the real game. Use `browser_video_chapter` only for useful editorial markers.
- Do **not** turn on action callouts for a polished promotional take; they are appropriate for tutorials / bug repro videos, not clean marketing footage.
- Stop recording with `browser_stop_video` and confirm the returned file exists.

Suggested tool flow:

1. `browser_start_video({ filename: "videos/raw/gameplay-take-01.webm", size: { width: 1920, height: 1080 } })`
2. Navigate / play / wait / inspect real states.
3. Optionally mark a chapter before a distinct beat with `browser_video_chapter`.
4. `browser_stop_video()`.

#### Method B: Included Playwright recorder (repeatable scripted take)

Use this when you have already discovered reliable selectors / coordinates and want repeatable takes.

1. Copy `examples/recording-scenario.example.json` to `videos/storyboard/recording-scenario.json`.
2. Set its URL, viewport, and action sequence based on the actual game. Supported actions: `click`, `press`, `type`, `move`, `scroll`, `hover`, `wait`, `waitFor`, `screenshot`.
3. Install local helper dependencies and Chromium once (see README).
4. Run from the repository root, replacing `<SKILL_DIR>` with the directory containing this `SKILL.md`:

```bash
node "<SKILL_DIR>/tools/record.mjs" --scenario videos/storyboard/recording-scenario.json --out videos/raw
```

The recorder writes a `.webm`, action/error report, and any requested frame screenshots. It does not invent actions or solve puzzles by changing source state. Prefer headed mode when visual supervision matters; use `--headed` to force a visible browser.

**Recording quality:** use a fixed viewport, consistent browser zoom, stable frame rate, loaded assets/fonts, and wait for transitions to settle. Record slightly longer handles before/after each beat so the edit can choose clean in/out points. Make more than one take if the action feels awkward or obscures the mechanic.

**Audio limitation:** Playwright video recording captures the browser video but not game/system audio. The compositor can add one separately supplied audio file (music bed or separately captured game-audio mix). For genuine game sound effects, capture audio separately with a desktop recorder and point `music.file` at that audio file; adjust `music.volume` to suit. Do not claim the raw Playwright capture includes audio.

### Phase 4 — Review footage and select moments

For each raw take:

1. Inspect metadata:
   `node "<SKILL_DIR>/tools/inspect-video.mjs" videos/raw/take.webm`
2. Generate a contact sheet:
   `node "<SKILL_DIR>/tools/keyframes.mjs" --input videos/raw/take.webm --output videos/review/take-contact-sheet.jpg --count 12`
3. Visually inspect the contact sheet and, when needed, extract more frames around candidate moments.
4. Review actual gameplay continuity. Do not select a frame from a partial animation, loading frame, unintended menu, lost input, or accidental overlay.
5. Create `videos/storyboard/selected-scenes.md` with the chosen source file, exact in/out seconds, reason for selection, and any quality issue.

Do not rely on file size or metadata alone to decide that a take is good. Inspect the visual content.

### Phase 5 — Compose the preview

Copy `examples/video-plan.example.json` to `videos/storyboard/video-plan.json` and edit it from the verified game identity and selected footage.

The compositor uses FFmpeg + Sharp and supports:

- Opening and closing title cards rendered from SVG.
- Per-scene lower-third labels and captions rendered from SVG.
- Landscape (1920×1080), portrait (1080×1920), and square (1080×1080) output at 30 fps by default.
- Original gameplay footage preserved inside the frame; aspect-ratio mismatches are fitted rather than destructively cropped.
- Optional supplied soundtrack, with configurable volume and gentle fade in/out.
- H.264 MP4 export with `faststart` for web playback.

Build:

```bash
node "<SKILL_DIR>/tools/compose.mjs" --spec videos/storyboard/video-plan.json
```

Build a variant by overriding the format:

```bash
node "<SKILL_DIR>/tools/compose.mjs" --spec videos/storyboard/video-plan.json --format portrait --output videos/exports/portrait/game-preview.mp4
```

Create distinct plan files when a layout, shot order, caption, or crop must differ materially between formats. Do not blindly reuse a landscape composition if it makes the vertical game footage too small.

#### Video plan rules

- Scene `start` and `end` values are seconds in the raw video. Always verify them against the contact sheet / footage.
- Each scene needs a short factual `label`; `caption` is optional.
- Keep intro/outro brief. Default to one concise title and one concise line, not a large marketing paragraph.
- Set theme colors and font from the actual game UI, not personal preference.
- If the original game has a strong full-bleed canvas, avoid adding panels over critical HUD areas. Move labels or omit them.
- Use a supplied audio track only if rights are clear. If no soundtrack is provided, export without music rather than inventing or downloading one.

### Phase 6 — Quality control

Inspect the final MP4 and report:

- Correct duration, resolution, frame rate, codecs, file size.
- No black frames, stalled states, wrong level, broken animation, accidental cursor, or clipped UI.
- No abrupt input transitions, jump cuts that make the game confusing, or text that appears too briefly to read.
- Title/caption spelling, factual accuracy, contrast, hierarchy, and visual fit with the game.
- Whether the gameplay remains genuinely representative and unaltered.
- Whether music licensing was supplied/confirmed, if music was used.

Use `node tools/inspect-video.mjs <final.mp4>` for technical metadata. Re-open the rendered MP4 or its keyframe contact sheet to visually review it. Fix weak timing/composition and re-render; do not report success based on command exit alone.

### Phase 7 — Deliver

Keep output organized:

```text
videos/
  raw/                 # untouched Playwright WebM recordings
  review/              # keyframe contact sheets and review notes
  storyboard/          # game profile, storyboard, scene selection, video plans
  exports/
    landscape/         # final 16:9 MP4
    portrait/          # optional 9:16 MP4
    square/            # optional 1:1 MP4
  reports/             # final QC report and metadata
```

Provide the user with the final video paths, the formats produced, duration/resolution, any limitations, and where raw recordings/storyboards were saved. Clearly distinguish raw gameplay takes from edited promotional exports.

## Safety and permission boundaries

- Do not alter the game or its assets unless the user explicitly asks for game changes. Video capture and editing are separate from code changes.
- Never fabricate or composite gameplay UI, levels, player actions, wins, effects, rewards, or features.
- Do not include browser UI, developer tools, error overlays, or debug HUD in marketing output.
- Don't hide a defect by editing it out if the video is being submitted as a QA/review record. For marketing previews, select another genuine take and disclose any inaccessible content.
- No copyrighted music without user-provided / confirmed rights.
- Don't upload captures to third-party platforms without explicit permission.
