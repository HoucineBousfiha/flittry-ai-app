/**
 * Renders the Flittry splash (splash.html, three.js) to the four videos the app bundles:
 *   assets/videos/splash-<welcome|home>-<light|dark>.mp4   (1206 × 2622, 60 fps)
 * plus the last frame of each as a still in design/splash-screens/.
 *
 * Needs ffmpeg, Google Chrome, and two packages that are NOT project dependencies (install them
 * anywhere, e.g. `npm i playwright-core three` in a temp folder, and point NODE_PATH at it):
 *   NODE_PATH=/tmp/tools/node_modules node design/splash-screens/source/render.cjs [stills]
 * CUT=home or CUT=welcome renders just that cut.
 * `stills` renders a few frames of each cut to ./preview instead of the videos (to check a change).
 */
const { chromium } = require('playwright-core');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const THREE_DIR = path.resolve(path.dirname(require.resolve('three')), '..');
const OUT_VIDEO = path.join(ROOT, 'assets/videos');
const OUT_STILL = path.join(ROOT, 'design/splash-screens');
const FPS = 60;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };

// The page loads the design files as WebGL textures, which a file:// page may not do.
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = url.startsWith('/three/') ? path.join(THREE_DIR, url.slice(7)) : path.join(ROOT, url);
  if (!file.startsWith(ROOT) && !file.startsWith(THREE_DIR)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(data);
  });
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const stills = process.argv[2] === 'stills';
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  // CUT=home (or welcome) renders only that cut.
  for (const variant of ['welcome', 'home'].filter((v) => !process.env.CUT || process.env.CUT === v)) {
    for (const mode of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
      page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
      page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
      await page.goto(`${origin}/design/splash-screens/source/splash.html?still&v=${variant}&mode=${mode}`);
      await page.evaluate(() => window.ready);
      const dur = await page.evaluate(() => window.DUR);
      const name = `splash-${variant}-${mode}`;

      if (stills) {
        const dir = path.join(__dirname, 'preview');
        fs.mkdirSync(dir, { recursive: true });
        const times = (process.argv[3] ? process.argv[3].split(',').map(Number) : [0.12, 0.28, 0.4, 0.55, 0.7, 0.8, 0.9, 1]).map((p) => p * dur);
        for (const t of times) {
          await page.evaluate((x) => window.frame(x), t);
          await page.screenshot({ path: path.join(dir, `${name}-${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 88 });
        }
        await page.close();
        continue;
      }

      const tmp = path.join(OUT_VIDEO, `${name}.tmp.mp4`);
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
        '-c:v', 'libx264', '-profile:v', 'high', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p',
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(FPS), '-an', '-movflags', '+faststart', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
      const n = Math.round(FPS * dur);
      for (let i = 0; i < n; i++) {
        await page.evaluate((x) => window.frame(x), i / FPS);
        const buf = await page.screenshot({ type: 'jpeg', quality: 96 });
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      }
      ff.stdin.end();
      if ((await new Promise((r) => ff.on('close', r))) !== 0) throw new Error(`ffmpeg failed: ${name}`);
      fs.renameSync(tmp, path.join(OUT_VIDEO, `${name}.mp4`));
      // The mid-slide moment and the landing, as stills for the design folder.
      await page.evaluate((x) => window.frame(x), dur * 0.5);
      await page.screenshot({ path: path.join(OUT_STILL, `flittry-${name}-slide.jpg`), type: 'jpeg', quality: 92 });
      await page.evaluate((x) => window.frame(x), dur);
      await page.screenshot({ path: path.join(OUT_STILL, `flittry-${name}-landing.jpg`), type: 'jpeg', quality: 92 });
      console.log(`${name}.mp4  ${n} frames`);
      await page.close();
    }
  }
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
