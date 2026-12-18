param(
  [ValidateSet('Project','Global')][string]$Scope = 'Project',
  [string]$ProjectPath = (Get-Location).Path,
  [switch]$InstallTools,
  [switch]$InstallChromium,
  [switch]$AddPlaywrightMcp,
  [switch]$InstallFfmpeg,
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'game-preview-video-studio'
if (-not (Test-Path (Join-Path $source 'SKILL.md'))) { throw "Kit files missing: $source" }

if ($Scope -eq 'Project') {
  $projectRoot = (Resolve-Path $ProjectPath).Path
  $skillRoot = Join-Path $projectRoot '.opencode/skills'
} else {
  $skillRoot = Join-Path $HOME '.config/opencode/skills'
}
$destination = Join-Path $skillRoot 'game-preview-video-studio'
New-Item -ItemType Directory -Force -Path $skillRoot | Out-Null
if (Test-Path $destination) {
  if (-not $Force) { throw "Skill already exists at $destination. Use -Force to replace it (a backup will be created)." }
  $backup = "$destination.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
  Move-Item $destination $backup
  Write-Host "Previous skill backed up to: $backup" -ForegroundColor Yellow
}
Copy-Item $source $destination -Recurse -Force
Write-Host "Installed skill: $destination" -ForegroundColor Green

if ($InstallTools -or $InstallChromium) {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 20+ is required. Install it, then rerun this installer.' }
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm is required but was not found.' }
  Push-Location (Join-Path $destination 'tools')
  try {
    if ($InstallTools) { npm install; if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' } }
    if ($InstallChromium) {
      if (-not (Test-Path 'node_modules/playwright')) { npm install; if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' } }
      npx playwright install chromium
      if ($LASTEXITCODE -ne 0) { throw 'Playwright Chromium installation failed.' }
    }
  } finally { Pop-Location }
}

if ($InstallFfmpeg) {
  if (Get-Command ffmpeg -ErrorAction SilentlyContinue) {
    Write-Host 'FFmpeg already exists on PATH.' -ForegroundColor Green
  } elseif (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id Gyan.FFmpeg -e --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Winget FFmpeg installation did not complete. Install FFmpeg manually and reopen your terminal.' }
  } else {
    Write-Warning 'winget was not found. Install FFmpeg and add ffmpeg.exe / ffprobe.exe to PATH.'
  }
}

if ($AddPlaywrightMcp) {
  if ($Scope -eq 'Global') { $configRoot = Join-Path $HOME '.config/opencode' } else { $configRoot = $projectRoot }
  $configPath = Join-Path $configRoot 'opencode.json'
  if (Test-Path $configPath) {
    try {
      $config = Get-Content $configPath -Raw | ConvertFrom-Json
      if (-not $config.mcp) { $config | Add-Member -NotePropertyName mcp -NotePropertyValue ([pscustomobject]@{}) }
      if (-not $config.mcp.servers) { $config.mcp | Add-Member -NotePropertyName servers -NotePropertyValue ([pscustomobject]@{}) }
      if ($config.mcp.servers.'playwright-video') {
        Write-Warning 'A playwright-video MCP entry already exists; left it unchanged.'
      } else {
        $backup = "$configPath.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        Copy-Item $configPath $backup
        $entry = [pscustomobject]@{ type='local'; command=@('npx','-y','@playwright/mcp@latest','--caps=devtools') }
        $config.mcp.servers | Add-Member -NotePropertyName 'playwright-video' -NotePropertyValue $entry
        [System.IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 100), [System.Text.UTF8Encoding]::new($false))
        Write-Host "Added Playwright video MCP config. Backup: $backup" -ForegroundColor Green
      }
    } catch {
      Write-Warning "Could not safely edit opencode.json: $($_.Exception.Message)"
      Write-Host 'Add the snippet from game-preview-video-studio/references/playwright-mcp.jsonc to the mcp.servers object in your OpenCode config.'
    }
  } elseif (Test-Path (Join-Path $configRoot 'opencode.jsonc')) {
    Write-Warning 'Found opencode.jsonc. It may contain comments; it was not modified. Merge the snippet from references/playwright-mcp.jsonc into mcp.servers.'
  } else {
    Write-Host 'No opencode.json found; add the MCP snippet from references/playwright-mcp.jsonc if you want MCP-driven video recording.'
  }
}

Write-Host ''
Write-Host 'Install complete. Restart OpenCode so it discovers the skill.' -ForegroundColor Green
Write-Host 'Required for exports: ffmpeg and ffprobe. Required for the scripted recorder: run npm install and npx playwright install chromium in the installed tools folder.'
