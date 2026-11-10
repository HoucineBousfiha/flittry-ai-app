/**
 * The Flittry keyboard: a native iOS keyboard extension (Swift + UIKit, built from scratch),
 * added to the Xcode project by @bacons/apple-targets at prebuild. Every file in this folder is
 * part of the target; the mascots are in Mascots.xcassets (scripts/make-keyboard-mascots.py). Run `npx expo prebuild -p ios --clean` after changing this file.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'keyboard',
  name: 'FlittryKeyboard',
  displayName: 'Flittry',
  bundleIdentifier: '.keyboard',
  // Same as the app.
  deploymentTarget: '16.4',
  entitlements: {
    // The app's App Group (app.json): shared settings, the keyboard's status, and the Keychain
    // access group for the guest token (see SharedStore.swift).
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
