// Uploads app images to ImageKit (server-side: uses IMAGEKIT_PRIVATE_KEY).
// Run: node --env-file=.env scripts/upload-images.mjs
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const key = process.env.IMAGEKIT_PRIVATE_KEY;
if (!key) throw new Error('IMAGEKIT_PRIVATE_KEY is not set');

const DS = 'design/Flittry Design System/assets/mascots';
const BG = 'design/onboarding/backgrounds';

/** [local file, ImageKit folder, file name] */
const files = [
  ...['sweet', 'sassy', 'playful', 'chill', 'confident'].map((m) => [`${DS}/${m}.png`, '/flittry/mascots', `${m}.png`]),
  // Screen 1 hero mascots, cut from design/onboarding/screen-1-mascots/onb-01-mascots.png (scripts/cut-mascots.py)
  ...['sweet', 'sassy', 'playful', 'chill', 'confident'].map((m) => [
    `design/onboarding/screen-1-mascots/cut/${m}.png`,
    '/flittry/mascots/hero',
    `${m}.png`,
  ]),
  // Expressions, cut from design/mascots/<mood>-mascot.png (scripts/cut-mascot-grid.py)
  ...['sweet', 'sassy', 'playful', 'chill', 'confident'].flatMap((m) =>
    [1, 2, 3, 4, 5, 6].map((i) => [`design/mascots/expressions/${m}-${i}.png`, '/flittry/mascots/expressions', `${m}-${i}.png`]),
  ),
  // Peeking mascots and their emoji decorations (screen 13), cut by scripts/cut-peek-mascots.py
  ...['sweet', 'sassy', 'playful', 'chill', 'confident'].flatMap((m) => [
    [`design/mascots/onb13-mscots/cut/${m}.png`, '/flittry/mascots/peek', `${m}.png`],
    [`design/mascots/onb13-mscots/cut/${m}-emoji.png`, '/flittry/emoji', `${m}.png`],
  ]),
  // Decorations ("marks"), cut by scripts/cut-marks.py
  ...['burst', 'burst-small', 'keyboard-bubble', 'lock', 'shield', 'sparkle', 'sparkles', 'sweet-peek', 'confident-peek', 'confident-paws', 'card-sweet', 'card-sweet-keyboard', 'card-v2', 'rate-hero', 'star-gold', 'star-empty', 'star-empty-v3', 'swoosh', 'toggle', 'num-1', 'num-2', 'num-3', 'num-4', 'gear', 'keyboard', 'chevron'].map((m) => [
    `design/mascots/marks/cut/${m}.png`,
    '/flittry/marks',
    `${m}.png`,
  ]),
  // Flittry card marks, cut by scripts/cut-marks.py from marks/image.png and marks/numbers-emojis.png
  ...['crown', 'heart', 'heart-pink', 'heart-purple', 'heart-small', 'bubble-dots', 'bubble-heart', 'star-purple', 'star-violet', 'hearts-duo', 'zzz', 'notif-hero', 'star-sky', 'num-5', 'num-7', 'check-badge', 'alert-gray'].map((m) => [
    `design/mascots/marks/cut/${m}.png`,
    '/flittry/marks',
    `${m}.png`,
  ]),
  // "You're all set" mascots with crown and thumbs up, cut by scripts/clean-hero.py
  ...['sweet', 'playful', 'sassy', 'chill', 'confident'].map((m) => [`design/mascots/all-set-screen/cut/${m}.png`, '/flittry/mascots/all-set', `${m}.png`]),
  ['design/paywell/lastversion.png', '/flittry/onboarding', 'paywall-bg-3.png'],
  // Meet the Moods scene, its first and last frames (design/onboarding/meet-moods/source/render.cjs)
  ...['meet-moods.mp4', 'meet-moods-start.jpg', 'meet-moods-end.jpg'].map((n) => [`design/onboarding/meet-moods/${n}`, '/flittry/onboarding', n]),
  // "Subscription activated" screen: its background, and the crown, medal, check and stars cut from
  // design/paywell/assets-success.png by scripts/cut-marks.py (the check: a circle cut from the medal)
  ['design/paywell/success-screen.png', '/flittry/paywall', 'success-bg.png'],
  // The success medal without a painted check (Houcine's fixed art), so the app's own check can be any size
  ['design/paywell/cut/success-badge-plain-enhaced.png', '/flittry/paywall', 'success-medal.png'],
  ...['crown', 'badge', 'check', 'star-gold', 'star-gold-small', 'star-purple', 'sparkle-white', 'sparkle-purple', 'sparkle-gold'].map((n) => [
    `design/paywell/cut/success-${n}.png`,
    '/flittry/paywall',
    `success-${n}.png`,
  ]),
  // Custom-mood faces: 96 mascots, cut by scripts/cut-perso-mascots.py (catalog: src/lib/moodFaces.data.ts)
  ...[1, 2, 3, 4].flatMap((sheet) =>
    Array.from({ length: 24 }, (_, i) => {
      const id = `p${sheet}-${String(i + 1).padStart(2, '0')}`;
      return [`design/mascots/perso-mascots/cut/${id}.png`, '/flittry/faces', `${id}.png`];
    }),
  ),
  // Default profile picture for accounts without a photo, cut by scripts/cut-avatar.py
  ['design/profile-picture-default/cut/avatar-default.png', '/flittry/profile', 'avatar-default.png'],
  // Flittry card backgrounds, one per mascot and style, cut by scripts/cut-card-bgs.py
  ...['sweet', 'playful', 'sassy', 'chill', 'confident'].flatMap((m) =>
    ['soft', 'cosmic', 'sticker', 'bubbles'].map((st) => [`design/cards-masctos/cut/${m}-${st}.jpg`, '/flittry/cards', `${m}-${st}.jpg`]),
  ),
  // Mood-colored marks for the Flittry card, made by scripts/tint-marks.py
  ...['burst', 'sparkles', 'swoosh', 'sparkle', 'heart'].flatMap((m) =>
    ['sassy', 'sweet', 'playful', 'chill'].map((d) => [`design/mascots/marks/cut/${m}-${d}.png`, '/flittry/marks', `${m}-${d}.png`]),
  ),
  ...['soft', 'hero'].flatMap((k) =>
    ['light', 'dark'].map((s) => [`${BG}/onboarding-bg-${k}-${s}@3x.png`, '/flittry/onboarding', `bg-${k}-${s}.png`]),
  ),
  // Home backgrounds, one per appearance (design/home-page-bg-imgs)
  ...['light', 'dark'].map((scheme) => [`design/home-page-bg-imgs/bg-${scheme}-moodv3.png`, '/flittry/home', `bg-${scheme}-v3.png`]),
  // The 3D tool icons (Rewrite, Translate, Moods, Shorten, Expand, Settings), cut by
  // scripts/make-keyboard-option-icons.py; the app's Write screen shows them
  ...['rewrite', 'translate', 'moods', 'shorten', 'expand', 'settings'].map((n) => [`design/keybaord-options-icons/cut/${n}.png`, '/flittry/tools', `${n}.png`]),
  // Social badges for the website's Follow Flittry page (Instagram and TikTok cut from
  // design/social-media-badegs.png; X from Houcine's official logo).
  ...['instagram', 'tiktok', 'x-logo'].map((n) => [`design/social/${n}.png`, '/flittry/social', `${n}.png`]),
  // The website's link preview (WhatsApp, iMessage…): 1200×630, one per language.
  ...['en', 'fr', 'ar'].map((l) => [`design/share/share-${l}.png`, '/flittry/share', `share-${l}.png`]),
  // The App Store screenshots (marketing/app-store-mockups, 1206×2622, one set per language), shown
  // on the website's home page ("See it in action").
  ...['en', 'fr', 'ar'].flatMap((l) => ['01', '02', '03', '04', '05'].map((n) => [`marketing/app-store-mockups/${l}/${n}.png`, `/flittry/screenshots/${l}`, `${n}.png`])),
  ['design/Flittry Logo Kit/wordmark/flittry-wordmark-flat.png', '/flittry/brand', 'wordmark.png'],
  // 3D glossy wordmark with the sparkle (design/Flittry Logo Kit/wordmark)
  ['design/Flittry Logo Kit/wordmark/flittry-wordmark@3x.png', '/flittry/brand', 'wordmark-3d.png'],
  // The app icon, light and dark (design/Flittry Logo Kit/ios), shown in the demo's Settings page
  ['design/Flittry Logo Kit/ios/AppIcon-1024.png', '/flittry/brand', 'app-icon.png'],
  ['design/Flittry Logo Kit/ios/AppIcon-dark-1024.png', '/flittry/brand', 'app-icon-dark.png'],
  ['design/Flittry Logo Kit/wordmark/flittry-wordmark-dark-mode@3x.png', '/flittry/brand', 'wordmark-3d-dark.png'],
];

const only = process.argv[2]; // optional: upload just files whose ImageKit path contains this
for (const [path, folder, fileName] of files.filter(([, f, n]) => !only || `${f}/${n}`.includes(only))) {
  const form = new FormData();
  form.append('file', new Blob([await readFile(path)]), basename(path));
  form.append('fileName', fileName);
  form.append('folder', folder);
  form.append('useUniqueFileName', 'false');
  form.append('overwriteFile', 'true');
  const res = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64') },
    body: form,
  });
  const json = await res.json();
  console.log(res.ok ? `ok   ${json.filePath}` : `FAIL ${fileName}: ${json.message}`);
}
