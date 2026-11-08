const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const FPS = 60, DUR = 2.00;
(async()=>{
  const b = await chromium.launch();
  for (const mode of ['light','dark']) {
    const p = await b.newPage({viewport:{width:402,height:874}, deviceScaleFactor:3});
    await p.goto('file://'+process.cwd()+'/splash-v2.html?mode='+mode); await p.evaluate(()=>window.ready);
    const tmp = `tmp-v2-${mode}.mp4`, out = `flittry-splash-v2-${mode}.mp4`;
    const ff = spawn('ffmpeg', ['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-framerate',String(FPS),'-i','-',
      '-c:v','libx264','-profile:v','high','-crf','16','-preset','veryfast','-pix_fmt','yuv420p',
      '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-r',String(FPS),'-an','-movflags','+faststart', tmp], {stdio:['pipe','inherit','inherit']});
    const n = Math.round(FPS*DUR);
    for (let i=0;i<n;i++){ await p.evaluate(t=>frame(t), i/FPS);
      const buf = await p.screenshot({type:'jpeg', quality:95});
      if (!ff.stdin.write(buf)) await new Promise(r=>ff.stdin.once('drain', r)); }
    ff.stdin.end();
    const code = await new Promise(r=>ff.on('close', r));
    if (code===0) fs.renameSync(tmp, out); else throw new Error('ffmpeg failed '+mode);
    // first frame as a still, to check it matches the static splash
    await p.evaluate(()=>frame(0)); await p.screenshot({path:`v2-first-${mode}.png`});
    await p.close();
  }
  await b.close();
})();
