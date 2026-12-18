#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import sharp from 'sharp';

function options(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
  return out;
}
const args = options(process.argv.slice(2));
if (!args.input || !args.output) {
  console.error('Usage: node keyframes.mjs --input videos/raw/take.webm --output videos/review/take-contact-sheet.jpg [--count 12]');
  process.exit(2);
}
const input = path.resolve(args.input);
const output = path.resolve(args.output);
const count = Math.min(40, Math.max(2, Number(args.count || 12)));
const duration = await new Promise((resolve, reject) => {
  const p = spawn('ffprobe', ['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',input], { stdio: ['ignore','pipe','inherit'], windowsHide: true });
  let s=''; p.stdout.on('data', d => s += d.toString()); p.on('error', reject); p.on('close', c => c === 0 ? resolve(Number(s.trim())) : reject(new Error('ffprobe failed')));
});
if (!Number.isFinite(duration) || duration <= 0) throw new Error('Could not determine video duration.');
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'game-preview-frames-'));
const cols = Math.min(4, count);
const rows = Math.ceil(count / cols);
const cellW = 480, cellH = 270, labelH = 38, gap = 14, pad = 18;
const samples = [];
for (let i = 0; i < count; i++) {
  const t = duration * (i + 0.5) / count;
  const frame = path.join(temp, `frame-${String(i).padStart(2,'0')}.jpg`);
  await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-y','-ss',String(t),'-i',input,'-frames:v','1','-vf',`scale=${cellW}:${cellH}:force_original_aspect_ratio=decrease,pad=${cellW}:${cellH}:(ow-iw)/2:(oh-ih)/2:#131a25`,'-q:v','3',frame], { stdio:'ignore', windowsHide:true });
    p.on('error', reject); p.on('close', c => c===0 ? resolve() : reject(new Error(`Frame extraction failed at ${t.toFixed(2)}s`)));
  });
  samples.push({ frame, time: t });
}
const width = pad*2 + cols*cellW + (cols-1)*gap;
const height = pad*2 + rows*(cellH+labelH) + (rows-1)*gap;
const composites = [];
for (let i=0;i<samples.length;i++) {
  const col = i%cols, row = Math.floor(i/cols);
  const left = pad + col*(cellW+gap);
  const top = pad + row*(cellH+labelH+gap);
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cellW}" height="${labelH}"><rect width="100%" height="100%" fill="#202b3b"/><text x="14" y="26" font-family="Arial" font-size="17" fill="#eaf1f8">${samples[i].time.toFixed(2)}s</text></svg>`);
  composites.push({ input: samples[i].frame, left, top });
  composites.push({ input: label, left, top: top+cellH });
}
await fs.mkdir(path.dirname(output), { recursive:true });
await sharp({ create:{ width, height, channels:3, background:'#0b111b' } }).composite(composites).jpeg({ quality:88 }).toFile(output);
await fs.rm(temp,{recursive:true,force:true});
console.log(`Contact sheet: ${output}`);
