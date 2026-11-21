// Renders promo.html frame by frame with headless Chrome.
// Usage: node render-frames.mjs <outDir> [fps=30] [seconds=30] [onlyTimes=comma list]
// Needs puppeteer-core (installed outside the repo; set NODE_PATH or run from that folder).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(process.env.PUPPETEER_FROM || import.meta.url);
const puppeteer = require('puppeteer-core');

const [, , outDir, fpsArg = '30', secArg = '30', only] = process.argv;
const fps = +fpsArg, total = Math.round(+secArg * fps);
const here = path.dirname(new URL(import.meta.url).pathname);
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--allow-file-access-from-files', '--hide-scrollbars', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
await page.goto('file://' + path.join(here, 'source', process.env.PAGE || 'promo.html'), { waitUntil: 'networkidle0' });
await page.waitForFunction('window.READY === true', { timeout: 10000 });
await page.evaluate(() => document.fonts.ready);
fs.writeFileSync(path.join(outDir, 'events.json'), JSON.stringify(await page.evaluate(() => window.EVENTS)));

const times = only ? only.split(',').map(Number) : [...Array(total).keys()].map(i => i / fps);
let n = 0;
for (const t of times) {
  await page.evaluate(t => window.render(t), t);
  const name = only ? `t${t.toFixed(2)}.jpg` : `${String(n).padStart(4, '0')}.jpg`;
  await page.screenshot({ path: path.join(outDir, name), type: 'jpeg', quality: 92 });
  if (++n % 150 === 0) console.log('frames', n);
}
await browser.close();
console.log('done', n);
