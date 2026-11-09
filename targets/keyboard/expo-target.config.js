/**
 * The Flittry keyboard: a native iOS keyboard extension (Swift + UIKit, built from scratch),
 * added to the Xcode project by @bacons/apple-targets at prebuild. Every file in this folder is
 * part of the target. Run `npx expo prebuild -p ios --clean` after changing this file.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
const MOODS = ['sweet', 'playful', 'sassy', 'chill', 'confident'];
const mascot = (file) => ({ '2x': `../../assets/keyboard/mascots/${file}@2x.png`, '3x': `../../assets/keyboard/mascots/${file}@3x.png` });

module.exports = () => ({
  type: 'keyboard',
  name: 'FlittryKeyboard',
  displayName: 'Flittry',
  bundleIdentifier: '.keyboard',
  // Same as the app.
  deploymentTarget: '16.4',
  // Bundled mascots (scripts/make-keyboard-mascots.py): `mascot-<mood>` and `mascot-<mood>-gray`.
  images: Object.fromEntries(MOODS.flatMap((m) => [[`mascot-${m}`, mascot(m)], [`mascot-${m}-gray`, mascot(`${m}-gray`)]])),
});
