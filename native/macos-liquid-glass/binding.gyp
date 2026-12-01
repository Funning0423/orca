{
  "targets": [
    {
      "target_name": "orca_liquid_glass",
      "sources": ["liquid-glass.m"],
      "xcode_settings": {
        "CLANG_ENABLE_OBJC_ARC": "YES",
        "MACOSX_DEPLOYMENT_TARGET": "11.0",
        "OTHER_LDFLAGS": ["-framework AppKit", "-framework QuartzCore"]
      }
    }
  ]
}
