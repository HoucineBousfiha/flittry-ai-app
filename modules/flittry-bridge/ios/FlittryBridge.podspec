Pod::Spec.new do |s|
  s.name           = 'FlittryBridge'
  s.version        = '1.0.0'
  s.summary        = 'Bridge between the Flittry app and its keyboard extension'
  s.description    = 'Shared settings (App Group) and keyboard status for the Flittry app.'
  s.license        = 'MIT'
  s.author         = 'Houcine Bousfiha'
  s.homepage       = 'https://flittry.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
