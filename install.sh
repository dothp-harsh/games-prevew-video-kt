#!/usr/bin/env bash
set -euo pipefail
SCOPE="project"
PROJECT_DIR="$(pwd)"
INSTALL_TOOLS=0
INSTALL_BROWSER=0
ADD_MCP=0
FORCE=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --project) SCOPE="project" ;;
    --global) SCOPE="global" ;;
    --project-dir) shift; [[ $# -gt 0 ]] || { echo '--project-dir needs a path' >&2; exit 2; }; PROJECT_DIR="$1" ;;
    --install-tools) INSTALL_TOOLS=1 ;;
    --install-browser) INSTALL_BROWSER=1 ;;
    --add-playwright-mcp) ADD_MCP=1 ;;
    --force) FORCE=1 ;;
    -h|--help) echo "Usage: ./install.sh [--project|--global] [--project-dir DIR] [--install-tools] [--install-browser] [--add-playwright-mcp] [--force]"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE="$SCRIPT_DIR/game-preview-video-studio"
if [[ "$SCOPE" == "global" ]]; then
  CONFIG_ROOT="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
  ROOT="$CONFIG_ROOT/skills"
else
  PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd)"
  CONFIG_ROOT="$PROJECT_DIR"
  ROOT="$PROJECT_DIR/.opencode/skills"
fi
DEST="$ROOT/game-preview-video-studio"
mkdir -p "$ROOT"
if [[ -e "$DEST" ]]; then
  if [[ "$FORCE" -ne 1 ]]; then echo "Skill already exists at $DEST. Re-run with --force to replace (backup will be created)." >&2; exit 1; fi
  BACKUP="$DEST.backup-$(date +%Y%m%d-%H%M%S)"
  mv "$DEST" "$BACKUP"
  echo "Previous skill backed up to: $BACKUP"
fi
cp -R "$SOURCE" "$DEST"
echo "Installed skill: $DEST"
if [[ "$INSTALL_TOOLS" -eq 1 || "$INSTALL_BROWSER" -eq 1 ]]; then
  command -v node >/dev/null || { echo 'Node.js 20+ is required.' >&2; exit 1; }
  (cd "$DEST/tools" && npm install)
  if [[ "$INSTALL_BROWSER" -eq 1 ]]; then (cd "$DEST/tools" && npx playwright install chromium); fi
fi
if [[ "$ADD_MCP" -eq 1 ]]; then
  if [[ -f "$CONFIG_ROOT/opencode.json" ]]; then
    node - "$CONFIG_ROOT/opencode.json" <<'NODE'
const fs = require('node:fs');
const file = process.argv[2];
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
cfg.mcp ??= {}; cfg.mcp.servers ??= {};
if (!cfg.mcp.servers['playwright-video']) {
  const backup = `${file}.backup-${new Date().toISOString().replace(/[:.]/g,'-')}`;
  fs.copyFileSync(file, backup);
  cfg.mcp.servers['playwright-video'] = { type:'local', command:['npx','-y','@playwright/mcp@latest','--caps=devtools'] };
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`Added playwright-video MCP server. Backup: ${backup}`);
} else console.log('playwright-video MCP entry already exists; left unchanged.');
NODE
  elif [[ -f "$CONFIG_ROOT/opencode.jsonc" ]]; then
    echo 'opencode.jsonc found; not modified because it may contain comments. Merge references/playwright-mcp.jsonc into mcp.servers.'
  else
    echo "No opencode.json found under $CONFIG_ROOT. Add the MCP snippet from references/playwright-mcp.jsonc if you want MCP-driven video recording."
  fi
fi
cat <<'MSG'

Install complete. Restart OpenCode to load the skill.
Required for video exports: ffmpeg and ffprobe.
Required for the scripted recorder: npm install and npx playwright install chromium in the installed tools folder.
MSG
