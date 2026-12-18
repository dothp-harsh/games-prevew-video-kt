#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import sharp from 'sharp';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    out[key] = argv[++i];
  }
  return out;
}
const cli = parseArgs(process.argv.slice(2));
if (!cli.spec) {
  console.error('Usage: node compose.mjs --spec path/to/video-plan.json [--format landscape|portrait|square]');
  process.exit(2);
}

const specPath = path.resolve(cli.spec);
const spec = JSON.parse(await fs.readFile(specPath, 'utf8'));
const baseDir = path.dirname(specPath);
const resolveFromSpec = value => path.isAbsolute(value) ? value : path.resolve(baseDir, value);
const theme = spec.theme || {};
const bg = theme.background || '#101827';
const accent = theme.accent || '#70D6FF';
const text = theme.text || '#F7FAFC';
const muted = theme.muted || '#C4CDD8';
const font = (theme.fontFamily || 'Arial, Helvetica, sans-serif').replace(/[<>]/g, '');
const formats = {
  landscape: { width: 1920, height: 1080 },
  portrait: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 }
};
const formatName = cli.format || spec.format || 'landscape';
if (!formats[formatName]) throw new Error(`Unknown format: ${formatName}. Use landscape, portrait, or square.`);
const { width: W, height: H } = formats[formatName];
const fps = Number(spec.fps || 30);
const fadeDuration = Math.min(Number(spec.fadeDuration || 0.24), 0.45);
const output = cli.output ? path.resolve(cli.output) : resolveFromSpec(spec.output || `exports/${formatName}/game-preview.mp4`);
const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'game-preview-compose-'));
const encodedSegments = [];

function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function wrapWords(value, maxChars) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) { lines.push(line); line = word; }
    else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}
function svgTextLines(value, x, y, maxChars, fontSize, fill, weight = 500, lineHeight = 1.2) {
  return wrapWords(value, maxChars).map((line, i) => `<text x="${x}" y="${y + i * fontSize * lineHeight}" font-family="${esc(font)}" font-size="${fontSize}" font-weight="${weight}" fill="${fill}">${esc(line)}</text>`).join('');
}
function cardSvg(kind, details = {}) {
  const title = details.title || spec.project || 'Game Preview';
  const subtitle = details.subtitle || spec.tagline || '';
  const eyebrow = details.eyebrow || (kind === 'intro' ? 'GAMEPLAY PREVIEW' : 'PLAY NOW');
  const portrait = H > W;
  const titleSize = portrait ? 92 : (formatName === 'square' ? 88 : 100);
  const centerX = W / 2;
  const titleLines = wrapWords(title, portrait ? 18 : 24);
  const titleStartY = H * 0.43 - ((titleLines.length - 1) * titleSize * 0.58);
  const titleMarkup = titleLines.map((line, i) => `<text x="${centerX}" y="${titleStartY + i * titleSize * 1.16}" text-anchor="middle" font-family="${esc(font)}" font-size="${titleSize}" font-weight="750" letter-spacing="-2" fill="${text}">${esc(line)}</text>`).join('');
  const subMarkup = svgTextLines(subtitle, centerX, titleStartY + titleLines.length * titleSize * 1.18 + 36, portrait ? 24 : 44, portrait ? 34 : 30, muted, 450, 1.28).replace(/<text x="[^"]+" y="/g, `<text text-anchor="middle" x="${centerX}" y="`);
  const markSize = portrait ? 170 : 128;
  const markX = centerX - markSize / 2;
  const markY = H * 0.16;
  const topLabelY = H * 0.11;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <circle cx="${W * 0.83}" cy="${H * 0.18}" r="${Math.min(W,H)*0.28}" fill="${accent}" opacity="0.055"/>
  <circle cx="${W * 0.16}" cy="${H * 0.85}" r="${Math.min(W,H)*0.20}" fill="${accent}" opacity="0.035"/>
  <path d="M ${W*0.12} ${H*0.74} L ${W*0.28} ${H*0.74} L ${W*0.34} ${H*0.70}" fill="none" stroke="${accent}" stroke-width="3" opacity="0.22"/>
  <rect x="${markX}" y="${markY}" width="${markSize}" height="${markSize}" rx="${markSize*0.25}" fill="${accent}" opacity="0.13" stroke="${accent}" stroke-width="3" stroke-opacity="0.52"/>
  <path d="M ${centerX-markSize*0.22} ${markY+markSize*0.50} L ${centerX} ${markY+markSize*0.26} L ${centerX+markSize*0.22} ${markY+markSize*0.50} L ${centerX} ${markY+markSize*0.74} Z" fill="none" stroke="${accent}" stroke-width="8" stroke-linejoin="round"/>
  <text x="${centerX}" y="${topLabelY}" text-anchor="middle" font-family="${esc(font)}" font-size="22" font-weight="700" letter-spacing="5" fill="${accent}">${esc(eyebrow.toUpperCase())}</text>
  ${titleMarkup}
  ${subMarkup}
  <rect x="${centerX-72}" y="${H*0.84}" width="144" height="5" rx="2.5" fill="${accent}" opacity="0.9"/>
  <text x="${centerX}" y="${H*0.90}" text-anchor="middle" font-family="${esc(font)}" font-size="18" letter-spacing="4" fill="${muted}" opacity="0.76">${esc(spec.brandLabel || 'A GAME PREVIEW')}</text>
  </svg>`;
}
function overlaySvg(scene, index) {
  const label = scene.label || `GAMEPLAY ${String(index + 1).padStart(2, '0')}`;
  const caption = scene.caption || '';
  const portrait = H > W;
  const panelH = portrait ? (caption ? 260 : 150) : (caption ? 184 : 112);
  const panelW = portrait ? W - 100 : Math.min(W * 0.55, 900);
  const x = portrait ? 50 : 72;
  const y = H - panelH - (portrait ? 82 : 64);
  const labelSize = portrait ? 26 : 21;
  const captionSize = portrait ? 42 : 34;
  const captionMarkup = caption ? svgTextLines(caption, x + 42, y + (portrait ? 144 : 116), portrait ? 28 : 44, captionSize, text, 650, 1.2) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="${x}" y="${y}" width="${panelW}" height="${panelH}" rx="22" fill="${bg}" fill-opacity="0.88" stroke="${accent}" stroke-opacity="0.55" stroke-width="2"/>
  <rect x="${x+26}" y="${y+27}" width="6" height="${panelH-54}" rx="3" fill="${accent}"/>
  <text x="${x+52}" y="${y+(portrait?78:70)}" font-family="${esc(font)}" font-size="${labelSize}" font-weight="750" letter-spacing="3" fill="${accent}">${esc(label.toUpperCase())}</text>
  ${captionMarkup}
  </svg>`;
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: options.stdio || 'inherit', windowsHide: true });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`${command} exited with code ${code}`)));
  });
}
async function assertFile(file) {
  try { await fs.access(file); } catch { throw new Error(`Input file does not exist: ${file}`); }
}
async function renderStill(svg, file) {
  await sharp(Buffer.from(svg)).png().toFile(file);
}
async function stillToVideo(imagePath, duration, outputPath) {
  await run('ffmpeg', ['-y', '-loop', '1', '-framerate', String(fps), '-i', imagePath, '-t', String(duration), '-vf', `fps=${fps},format=yuv420p`, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-movflags', '+faststart', outputPath]);
}
async function renderScene(scene, index) {
  const source = resolveFromSpec(scene.file);
  await assertFile(source);
  const start = Math.max(0, Number(scene.start || 0));
  const end = Number(scene.end);
  if (!Number.isFinite(end) || end <= start) throw new Error(`Scene ${index + 1} needs end > start. File: ${scene.file}`);
  const duration = end - start;
  const overlayFile = path.join(workDir, `overlay-${index}.png`);
  await renderStill(overlaySvg(scene, index), overlayFile);
  const outputFile = path.join(workDir, `scene-${String(index).padStart(3, '0')}.mp4`);
  const fadeOutStart = Math.max(0, duration - fadeDuration);
  // Keep the complete game frame visible. A blurred, darkened duplicate fills unused space in portrait/square exports.
  const filter = `[0:v]trim=start=${start}:duration=${duration},setpts=PTS-STARTPTS,split=2[bgsrc][fgsrc];[bgsrc]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=22:1,eq=brightness=-0.24:saturation=0.72[bg];[fgsrc]scale=${W}:${H}:force_original_aspect_ratio=decrease,setsar=1[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2[base];[1:v]format=rgba[ov];[base][ov]overlay=0:0:shortest=1,fade=t=in:st=0:d=${fadeDuration},fade=t=out:st=${fadeOutStart}:d=${fadeDuration},fps=${fps},format=yuv420p[v]`;
  await run('ffmpeg', ['-y', '-i', source, '-loop', '1', '-framerate', String(fps), '-i', overlayFile, '-filter_complex', filter, '-map', '[v]', '-an', '-t', String(duration), '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outputFile]);
  return outputFile;
}

try {
  if (!Array.isArray(spec.scenes) || spec.scenes.length === 0) throw new Error('The video plan must contain at least one scene.');
  await fs.mkdir(path.dirname(output), { recursive: true });
  let index = 0;
  if (spec.intro?.enabled !== false) {
    const duration = Number(spec.intro?.duration || 1.8);
    const image = path.join(workDir, 'intro.png');
    const video = path.join(workDir, 'intro.mp4');
    await renderStill(cardSvg('intro', spec.intro || {}), image);
    await stillToVideo(image, duration, video);
    encodedSegments.push(video);
  }
  for (const scene of spec.scenes) {
    encodedSegments.push(await renderScene(scene, index++));
  }
  if (spec.outro?.enabled !== false) {
    const duration = Number(spec.outro?.duration || 2.0);
    const image = path.join(workDir, 'outro.png');
    const video = path.join(workDir, 'outro.mp4');
    await renderStill(cardSvg('outro', spec.outro || {}), image);
    await stillToVideo(image, duration, video);
    encodedSegments.push(video);
  }
  const concatList = path.join(workDir, 'concat.txt');
  await fs.writeFile(concatList, encodedSegments.map(file => `file '${file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  const silentOutput = path.join(workDir, 'joined.mp4');
  await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', '-movflags', '+faststart', silentOutput]);

  const musicPath = spec.music?.file ? resolveFromSpec(spec.music.file) : null;
  if (musicPath) {
    await assertFile(musicPath);
    const duration = encodedSegments.reduce((sum, _, i) => sum + (i === 0 && spec.intro?.enabled !== false ? Number(spec.intro?.duration || 1.8) : 0), 0);
    const musicVolume = Math.max(0, Math.min(1, Number(spec.music.volume ?? 0.18)));
    const fadeOut = Math.max(0, Number(spec.music.fadeOut || 1.4));
    const totalDuration = await probeDuration(silentOutput);
    const filter = `volume=${musicVolume},afade=t=in:st=0:d=0.7,afade=t=out:st=${Math.max(0,totalDuration-fadeOut)}:d=${fadeOut}`;
    await run('ffmpeg', ['-y', '-i', silentOutput, '-stream_loop', '-1', '-i', musicPath, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', filter, '-shortest', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output]);
  } else {
    await fs.copyFile(silentOutput, output);
  }
  const report = {
    project: spec.project || 'Untitled game',
    format: formatName,
    resolution: `${W}x${H}`,
    fps,
    output,
    scenes: spec.scenes.map(s => ({ file: s.file, start: s.start || 0, end: s.end, label: s.label || '' })),
    music: musicPath ? { file: musicPath, volume: Number(spec.music.volume ?? 0.18) } : null,
    createdAt: new Date().toISOString()
  };
  await fs.writeFile(output.replace(/\.mp4$/i, '.report.json'), JSON.stringify(report, null, 2));
  console.log(`\nPreview video created: ${output}`);
  console.log(`Resolution: ${W}x${H} @ ${fps} fps`);
} catch (error) {
  console.error(`Composition failed: ${error.stack || error.message}`);
  process.exitCode = 1;
} finally {
  await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
}

async function probeDuration(file) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    let stdout = '';
    child.stdout.on('data', data => stdout += data.toString());
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(Number(stdout.trim())) : reject(new Error('ffprobe failed')));
  });
}
