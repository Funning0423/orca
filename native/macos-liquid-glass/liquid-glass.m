#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <objc/message.h>
#import <objc/runtime.h>
#include <node_api.h>
#include <string.h>

static const CGFloat kGlassEdgeBleed = 6.0;
static const NSInteger kGlassStyleClear = 1;

@interface OrcaLiquidGlassHostView : NSView
@property (nonatomic, strong) NSView *glassView;
@end

@implementation OrcaLiquidGlassHostView

- (instancetype)initWithFrame:(NSRect)frameRect glassClass:(Class)glassClass {
  self = [super initWithFrame:frameRect];
  if (self) {
    self.wantsLayer = YES;
    self.layer.masksToBounds = YES;
    self.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;

    NSView *glass = [[glassClass alloc] initWithFrame:NSInsetRect(self.bounds, -kGlassEdgeBleed, -kGlassEdgeBleed)];
    glass.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;

    SEL setStyleSel = NSSelectorFromString(@"setStyle:");
    if ([glass respondsToSelector:setStyleSel]) {
      ((void (*)(id, SEL, NSInteger))objc_msgSend)(glass, setStyleSel, kGlassStyleClear);
    }
    SEL setTintSel = NSSelectorFromString(@"setTintColor:");
    if ([glass respondsToSelector:setTintSel]) {
      ((void (*)(id, SEL, id))objc_msgSend)(glass, setTintSel, nil);
    }
    SEL setCornerSel = NSSelectorFromString(@"setCornerRadius:");
    if ([glass respondsToSelector:setCornerSel]) {
      ((void (*)(id, SEL, CGFloat))objc_msgSend)(glass, setCornerSel, 0.0);
    }

    [self addSubview:glass];
    _glassView = glass;
  }
  return self;
}

- (void)layout {
  [super layout];
  // Overscan the glass view past the clipped host so its outer bevel never draws a double rim.
  self.glassView.frame = NSInsetRect(self.bounds, -kGlassEdgeBleed, -kGlassEdgeBleed);
}

- (NSView *)hitTest:(NSPoint)point {
  (void)point;
  return nil;
}

@end

static OrcaLiquidGlassHostView *findHostView(NSView *contentView) {
  for (NSView *subview in contentView.subviews) {
    if ([subview isKindOfClass:[OrcaLiquidGlassHostView class]]) {
      return (OrcaLiquidGlassHostView *)subview;
    }
  }
  return nil;
}

static bool applyLiquidGlass(NSWindow *window, bool enabled) {
  Class glassClass = NSClassFromString(@"NSGlassEffectView");
  if (glassClass == nil) {
    return false;
  }
  NSView *contentView = window.contentView;
  if (contentView == nil) {
    return false;
  }
  OrcaLiquidGlassHostView *existing = findHostView(contentView);
  if (enabled) {
    window.opaque = NO;
    window.backgroundColor = [NSColor clearColor];
    window.hasShadow = YES;
    if (existing == nil) {
      OrcaLiquidGlassHostView *host =
          [[OrcaLiquidGlassHostView alloc] initWithFrame:contentView.bounds glassClass:glassClass];
      [contentView addSubview:host positioned:NSWindowBelow relativeTo:nil];
    } else {
      existing.frame = contentView.bounds;
      existing.hidden = NO;
    }
    return true;
  }
  if (existing != nil) {
    [existing removeFromSuperview];
  }
  return true;
}

static napi_value is_supported(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value result;
  napi_get_boolean(env, NSClassFromString(@"NSGlassEffectView") != nil, &result);
  return result;
}

static napi_value set_window_liquid_glass(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  void *data = NULL;
  size_t length = 0;
  bool enabled = false;
  if (argc != 2 ||
      napi_get_buffer_info(env, args[0], &data, &length) != napi_ok ||
      length != sizeof(void *) ||
      napi_get_value_bool(env, args[1], &enabled) != napi_ok ||
      ![NSThread isMainThread]) {
    napi_value result;
    napi_get_boolean(env, false, &result);
    return result;
  }
  void *handle = NULL;
  memcpy(&handle, data, sizeof(handle));
  NSView *view = (__bridge NSView *)handle;
  NSWindow *window = view.window;
  bool applied = window != nil && applyLiquidGlass(window, enabled);
  napi_value result;
  napi_get_boolean(env, applied, &result);
  return result;
}

static napi_value initialize(napi_env env, napi_value exports) {
  napi_value supportedFn;
  napi_create_function(env, "isSupported", NAPI_AUTO_LENGTH, is_supported, NULL, &supportedFn);
  napi_set_named_property(env, exports, "isSupported", supportedFn);

  napi_value setFn;
  napi_create_function(
      env, "setWindowLiquidGlass", NAPI_AUTO_LENGTH, set_window_liquid_glass, NULL, &setFn);
  napi_set_named_property(env, exports, "setWindowLiquidGlass", setFn);
  return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, initialize)
