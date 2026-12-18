#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';

function argsOf(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    if (key === 'headless' || key === 'headed') out[key] = true;
    else out[key] = argv[++i];
  }
  return out;
}

const cli = argsOf(process.argv.slice(2));
if (!cli.scenario) {
  console.error('Usage: node record.mjs --scenario path/to/scenario.json [--out videos/raw] [--headless|--headed]');
  process.exit(2);
}

const scenarioPath = path.resolve(cli.scenario);
const scenario = JSON.parse(await fs.readFile(scenarioPath, 'utf8'));
const outputDir = path.resolve(cli.out || scenario.outputDir || 'videos/raw');
await fs.mkdir(outputDir, { recursive: true });
const name = String(cli.name || scenario.name || 'gameplay-take').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();
const width = Number(scenario.viewport?.width || 1920);
const height = Number(scenario.viewport?.height || 1080);
const deviceScaleFactor = Number(scenario.deviceScaleFactor || 1);
const headless = cli.headed ? false : (cli.headless ? true : (scenario.headless ?? true));
const timeoutMs = Number(scenario.timeoutMs || 15000);
const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'game-preview-video-'));
let browser;
let context;
let videoPath;
const actionLog = [];

async function perform(page, action, index) {
  const type = action.type;
  const label = action.label || `${index + 1}. ${type}`;
  const started = Date.now();
  if (type === 'wait') {
    await page.waitForTimeout(Number(action.ms ?? 500));
  } else if (type === 'click') {
    if (action.selector) await page.locator(action.selector).click({ timeout: action.timeoutMs || timeoutMs });
    else if (action.text) await page.getByText(action.text, { exact: action.exact ?? false }).first().click({ timeout: action.timeoutMs || timeoutMs });
    else if (Number.isFinite(action.x) && Number.isFinite(action.y)) await page.mouse.click(action.x, action.y);
    else throw new Error(`Action ${index + 1}: click needs selector, text, or x/y.`);
  } else if (type === 'press') {
    await page.keyboard.press(action.key);
  } else if (type === 'type') {
    if (!action.selector || typeof action.text !== 'string') throw new Error(`Action ${index + 1}: type needs selector and text.`);
    if (action.clear !== false) await page.locator(action.selector).fill(action.text, { timeout: action.timeoutMs || timeoutMs });
    else await page.locator(action.selector).pressSequentially(action.text, { timeout: action.timeoutMs || timeoutMs, delay: action.delayMs || 40 });
  } else if (type === 'move') {
    await page.mouse.move(Number(action.x), Number(action.y), { steps: Number(action.steps || 12) });
  } else if (type === 'scroll') {
    await page.mouse.wheel(Number(action.deltaX || 0), Number(action.deltaY || 500));
  } else if (type === 'waitFor') {
    await page.locator(action.selector).waitFor({ state: action.state || 'visible', timeout: action.timeoutMs || timeoutMs });
  } else if (type === 'screenshot') {
    const file = path.join(outputDir, `${name}-${String(action.file || `frame-${index + 1}`).replace(/[^a-z0-9_-]+/gi, '-')}.png`);
    await page.screenshot({ path: file, fullPage: false, animations: 'disabled' });
    actionLog.push({ label, type, file, durationMs: Date.now() - started });
    return;
  } else if (type === 'hover') {
    if (!action.selector) throw new Error(`Action ${index + 1}: hover needs selector.`);
    await page.locator(action.selector).hover({ timeout: action.timeoutMs || timeoutMs });
  } else {
    throw new Error(`Unsupported action type at step ${index + 1}: ${type}`);
  }
  if (action.afterMs) await page.waitForTimeout(Number(action.afterMs));
  actionLog.push({ label, type, durationMs: Date.now() - started });
}

try {
  browser = await chromium.launch({ headless, args: ['--autoplay-policy=no-user-gesture-required'] });
  context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
    recordVideo: { dir: tempDir, size: { width, height } },
    reducedMotion: 'no-preference'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(timeoutMs);
  page.on('pageerror', error => actionLog.push({ type: 'pageerror', error: error.message }));
  page.on('console', message => {
    if (message.type() === 'error') actionLog.push({ type: 'console-error', error: message.text() });
  });

  const url = cli.url || scenario.url;
  if (!url) throw new Error('The scenario must include a url.');
  console.log(`Opening ${url}`);
  await page.goto(url, { waitUntil: scenario.waitUntil || 'domcontentloaded', timeout: Number(scenario.navigationTimeoutMs || 45000) });
  if (scenario.waitForSelector) await page.locator(scenario.waitForSelector).waitFor({ state: 'visible', timeout: timeoutMs });
  if (scenario.startWaitMs) await page.waitForTimeout(Number(scenario.startWaitMs));

  for (let i = 0; i < (scenario.actions || []).length; i++) {
    const action = scenario.actions[i];
    console.log(`Recording action ${i + 1}/${scenario.actions.length}: ${action.label || action.type}`);
    await perform(page, action, i);
  }
  if (scenario.endWaitMs) await page.waitForTimeout(Number(scenario.endWaitMs));
  videoPath = await page.video().path();
  await context.close();
  context = undefined;
  await browser.close();
  browser = undefined;

  const finalVideo = path.join(outputDir, `${name}.webm`);
  await fs.copyFile(videoPath, finalVideo);
  const report = {
    name,
    url,
    viewport: { width, height },
    headless,
    video: finalVideo,
    actions: actionLog,
    recordedAt: new Date().toISOString()
  };
  await fs.writeFile(path.join(outputDir, `${name}.report.json`), JSON.stringify(report, null, 2));
  console.log(`\nSaved video: ${finalVideo}`);
  console.log(`Saved report: ${path.join(outputDir, `${name}.report.json`)}`);
} catch (error) {
  if (context) await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  console.error(`Video recording failed: ${error.stack || error.message}`);
  process.exitCode = 1;
} finally {
  await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
}
