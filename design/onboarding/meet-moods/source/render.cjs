/**
 * Renders "Meet the Moods" (meet-moods.html, a canvas scene built from Houcine's assets) to:
 *   design/onboarding/meet-moods/meet-moods.mp4      (1206 × 2622, 60 fps, 7 s)
 *   design/onboarding/meet-moods/meet-moods-end.jpg  (the last frame: Reduce Motion, VoiceOver)
 *   design/onboarding/meet-moods/meet-moods-start.jpg (the first frame: shown until the film plays)
 * Then `node --env-file=.env scripts/upload-images.mjs meet-moods` puts them on ImageKit.
 *
 * Needs ffmpeg, Google Chrome, and playwright-core, which is NOT a project dependency (install it
 * anywhere, e.g. `npm i playwright-core` in a temp folder, and point NODE_PATH at it):
 *   NODE_PATH=/tmp/tools/node_modules node design/onboarding/meet-moods/source/render.cjs [stills [0.5,1.5,…]]
 * `stills` writes a few frames to ./preview instead (to check a change).
 */
const { chromium } = require('playwright-core');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../../..');
const OUT = path.resolve(__dirname, '..');
const FPS = 60;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };

// The page draws the design files into a canvas, which a file:// page may not read back.
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(data);
  });
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const stills = process.argv[2] === 'stills';
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
  page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
  page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
  await page.goto(`${origin}/design/onboarding/meet-moods/source/meet-moods.html?still`);
  await page.evaluate(() => window.ready);
  const dur = await page.evaluate(() => window.DUR);

  if (stills) {
    const dir = path.join(__dirname, 'preview');
    fs.mkdirSync(dir, { recursive: true });
    const times = process.argv[3] ? process.argv[3].split(',').map(Number) : [0.4, 1.0, 1.5, 2.0, 2.6, 3.8, 4.9, 5.3, 5.8, 6.4, 7.0];
    for (const t of times) {
      await page.evaluate((x) => window.frame(x), t);
      await page.screenshot({ path: path.join(dir, `f-${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 80, scale: 'css' });
    }
  } else {
    const tmp = path.join(OUT, 'meet-moods.tmp.mp4');
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-profile:v', 'high', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(FPS), '-an', '-movflags', '+faststart', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    const n = Math.round(FPS * dur) + 1; // includes the last frame, so the film rests on it
    for (let i = 0; i < n; i++) {
      await page.evaluate((x) => window.frame(x), Math.min(dur, i / FPS));
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    if ((await new Promise((r) => ff.on('close', r))) !== 0) throw new Error('ffmpeg failed');
    fs.renameSync(tmp, path.join(OUT, 'meet-moods.mp4'));
    await page.evaluate(() => window.frame(0));
    await page.screenshot({ path: path.join(OUT, 'meet-moods-start.jpg'), type: 'jpeg', quality: 92 });
    await page.evaluate((x) => window.frame(x), dur);
    await page.screenshot({ path: path.join(OUT, 'meet-moods-end.jpg'), type: 'jpeg', quality: 92 });
    console.log(`meet-moods.mp4  ${n} frames`);
  }
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
