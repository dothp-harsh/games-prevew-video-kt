# Game Preview Video Studio for OpenCode

A reusable, installable OpenCode skill for producing polished HTML5 game preview videos from **genuine gameplay recordings**. It gives OpenCode an end-to-end workflow: understand the game, plan a storyboard, record real gameplay, review takes, choose the strongest moments, and compose professional previews using editable SVG + FFmpeg.

**No AI-generated image or video.** The agent makes creative decisions; Playwright, FFmpeg, and deterministic vector layouts perform the recording and editing.

## What is included

- `game-preview-video-studio/SKILL.md` — game analysis, storyboard, recording, editing, quality-control, and delivery workflow.
- `game-preview-video-studio/tools/record.mjs` — declarative Playwright gameplay recorder with WebM video and action/error report.
- `game-preview-video-studio/tools/compose.mjs` — FFmpeg + Sharp renderer for designed MP4 previews.
- `game-preview-video-studio/tools/keyframes.mjs` — extracts a contact sheet from a recorded take for AI visual review.
- `game-preview-video-studio/tools/inspect-video.mjs` — inspects duration, streams, dimensions, codec, and file size.
- `game-preview-video-studio/examples/` — recording scenario and video-plan examples.
- `game-preview-video-studio/references/` — workflow checklist, design principles, QC report template, and Playwright MCP config.
- Windows PowerShell and macOS/Linux installers.

## Fast install — Windows

Extract the ZIP, open PowerShell in the extracted folder, then install globally so the same skill is available in every game project:

```powershell
.\Install-GamePreviewVideoStudio.ps1 -Scope Global -InstallTools -InstallChromium -InstallFfmpeg -AddPlaywrightMcp
```

Install only in a game project instead (set the path to your actual game repository):

```powershell
.\Install-GamePreviewVideoStudio.ps1 -Scope Project -ProjectPath "D:\Games\MyGame" -InstallTools -InstallChromium -AddPlaywrightMcp
```

For the PowerShell installer, `-ProjectPath` can point at the target game repository even when the installer is launched from the extracted kit folder. If you use the shell installer, pass `--project-dir`.

If you already have the screenshot kit's Playwright MCP server, you can keep it. The extra `playwright-video` server is an optional MCP connection with the `devtools` capability enabled for video recording. The installer does not replace an existing server.

For a pre-existing skill folder, pass `-Force`; the previous copy is moved to a timestamped backup first.

## Fast install — macOS / Linux

Project-local:

```bash
./install.sh --project --project-dir "/path/to/your/game" --install-tools --install-browser --add-playwright-mcp
```

Global:

```bash
./install.sh --global --install-tools --install-browser
```

FFmpeg is installed separately on macOS/Linux using the package manager of your choice. Ensure both `ffmpeg` and `ffprobe` are on `PATH`.

## First use in OpenCode

1. Restart OpenCode.
2. If you enabled MCP, run `/mcps` and confirm `playwright-video` is connected.
3. Open a game project and ask:

   `@game-preview-video-studio analyze this game, understand its visual identity and mechanics, then prepare a 20–30 second gameplay preview storyboard. Do not edit the game.`

4. After reviewing the storyboard, ask OpenCode to record multiple real gameplay takes, curate the strongest moments, create a game-matched preview, and run final visual/technical QC.

The skill works alongside the Game Screenshot Studio. The screenshot kit can help establish colors, typography, UI shapes, and safe zones; the video kit adds temporal pacing, recorded gameplay, storyboarding, and video exports.

## Dependencies

- Node.js 20 or newer.
- FFmpeg + ffprobe on `PATH` for composition and keyframe extraction.
- Local Playwright + Chromium for the included scripted recorder.
- Optional: Playwright MCP configured with `--caps=devtools` for adaptive, agent-directed recording using `browser_start_video`, `browser_video_chapter`, and `browser_stop_video`.

The included Playwright recorder and Playwright MCP browser-session recording produce video-only captures; they do not record game/system audio. The compositor can add one separately supplied audio file (a rights-cleared music bed or a separately recorded game-audio mix). For authentic game SFX, capture audio separately (for example with a desktop recorder) and provide that audio file in the `music.file` field, setting `volume` to an appropriate level.

The installer can run `npm install` and `npx playwright install chromium`. FFmpeg is not bundled in the ZIP. On Windows, the installer can optionally install the Gyan FFmpeg package through Winget; that external package may carry its own GPL licensing terms. Review the package license before redistributing FFmpeg or videos made with a particular build in a commercial product.

## Direct helper usage

All helper scripts live in the installed skill's `tools/` directory. Replace `<SKILL_DIR>` with the directory that contains `SKILL.md`.

### 1. Record a take

Copy `examples/recording-scenario.example.json` into the project as `videos/storyboard/recording-scenario.json`, and edit the URL, selectors, viewport, and legitimate gameplay actions to fit the current game.

```powershell
node "<SKILL_DIR>/tools/record.mjs" --scenario videos/storyboard/recording-scenario.json --out videos/raw
```

Useful flags:

- `--headless` — run Chromium invisibly.
- `--headed` — force a visible browser.
- `--out <folder>` — choose where raw WebM and reports are saved.

Supported action types: `click`, `press`, `type`, `move`, `scroll`, `hover`, `wait`, `waitFor`, and `screenshot`. Selectors must match the actual game. The recorder never mutates the game's source code.

### 2. Review the take

```powershell
node "<SKILL_DIR>/tools/inspect-video.mjs" videos/raw/gameplay-feature-take-01.webm
node "<SKILL_DIR>/tools/keyframes.mjs" --input videos/raw/gameplay-feature-take-01.webm --output videos/review/take-01-contact-sheet.jpg --count 12
```

Inspect the contact sheet and full recording before selecting exact scene in/out points.

### 3. Compose a preview

Copy `examples/video-plan.example.json` to `videos/storyboard/video-plan.json`. Set the true title, accurate tagline, game's actual colors/fonts, raw WebM path(s), and verified `start` / `end` seconds.

```powershell
node "<SKILL_DIR>/tools/compose.mjs" --spec videos/storyboard/video-plan.json
```

The default plan produces a 1920×1080, 30 fps H.264 MP4 with an editable SVG-derived opening card, per-scene lower thirds, a closing card, and clean fades. It preserves the full source aspect ratio inside the target frame. For portrait and square exports, a softened, darkened duplicate fills the unused canvas behind the complete sharp gameplay frame; the gameplay itself is not destructively cropped.

Format variants:

```powershell
node "<SKILL_DIR>/tools/compose.mjs" --spec videos/storyboard/video-plan.json --format portrait --output videos/exports/portrait/game-preview.mp4
node "<SKILL_DIR>/tools/compose.mjs" --spec videos/storyboard/video-plan.json --format square --output videos/exports/square/game-preview.mp4
```

Use separate plan files when a different crop, sequence, label placement, or composition is needed for a format. Don't force a tiny 16:9 gameplay window onto a vertical video if a purpose-built portrait capture can be made.

### 4. Optional soundtrack

Set `music.file`, `music.volume`, and `music.fadeOut` in the video plan. Use only audio files you own or are licensed to use. With `music: null`, the output contains no music track.

## Project output structure

```text
videos/
  raw/                 # untouched WebM gameplay takes and recorder reports
  review/              # keyframe contact sheets and visual review notes
  storyboard/          # game profile, storyboard, scene selections, video plans
  exports/
    landscape/         # 16:9 MP4
    portrait/          # optional 9:16 MP4
    square/            # optional 1:1 MP4
  reports/             # final QC report / metadata
```

## Design and integrity rules

- Gameplay must remain authentic and representative of the actual build.
- Raw captures and promotional edits must remain separate.
- Promotional text may describe demonstrated, real features only.
- The game itself should dominate the video; overlays are restrained, game-specific, and editable.
- Do not cover the HUD or important playfield elements.
- Do not use AI-generated images/video, synthetic gameplay, or fake in-game UI.
- Do not include unlicensed music or upload footage to external services without permission.

## References

- [OpenCode Skills](https://opencode.ai/docs/skills/)
- [OpenCode MCP Servers](https://opencode.ai/docs/mcp-servers/)
- [Playwright MCP Video Recording](https://playwright.dev/mcp/tools/video)
- [Playwright Video Recording API](https://playwright.dev/docs/videos)
- [FFmpeg Documentation](https://ffmpeg.org/documentation.html)
