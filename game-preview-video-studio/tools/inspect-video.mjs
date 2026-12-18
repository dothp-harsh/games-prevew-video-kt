#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';

const files = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
if (!files.length) {
  console.error('Usage: node inspect-video.mjs path/to/video.webm [another-video.mp4]');
  process.exit(2);
}
function probe(file) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,format_name:stream=codec_name,width,height,r_frame_rate,codec_type', '-of', 'json', path.resolve(file)], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    let data = '';
    p.stdout.on('data', chunk => data += chunk.toString());
    p.on('error', reject);
    p.on('close', code => {
      if (code !== 0) return reject(new Error(`ffprobe failed for ${file}`));
      const info = JSON.parse(data);
      resolve({ file, format: info.format?.format_name, durationSeconds: Number(info.format?.duration || 0), sizeBytes: Number(info.format?.size || 0), streams: info.streams || [] });
    });
  });
}
for (const file of files) {
  try { console.log(JSON.stringify(await probe(file), null, 2)); }
  catch (err) { console.error(err.message); process.exitCode = 1; }
}
