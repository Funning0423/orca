#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <objc/message.h>
#include <node_api.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  double brightness;
} OrcaLumaPayload;

static void call_luma_js(napi_env env, napi_value js_cb, void *context, void *data) {
  (void)context;
  OrcaLumaPayload *payload = (OrcaLumaPayload *)data;
  if (!payload) {
    return;
  }
  double value = payload->brightness;
  free(payload);
  if (env == NULL || js_cb == NULL) {
    return;
  }
  napi_value undefined_val = NULL;
  napi_value args[1];
  if (napi_get_undefined(env, &undefined_val) != napi_ok ||
      napi_create_double(env, value, &args[0]) != napi_ok) {
    return;
  }
  napi_call_function(env, undefined_val, js_cb, 1, args, NULL);
}

static BOOL is_tint_layer_name(NSString *name) {
  if (!name) {
    return NO;
  }
  return [name isEqualToString:@"fill"] || [name isEqualToString:@"tone"] ||
         [name isEqualToString:@"desktop tint"] || [name isEqualToString:@"Chameleon"];
}

static NSVisualEffectView *find_effect_view(NSView *view) {
  if (!view) {
    return nil;
  }
  if ([view isKindOfClass:[NSVisualEffectView class]]) {
    return (NSVisualEffectView *)view;
  }
  for (NSView *child in view.subviews) {
    NSVisualEffectView *found = find_effect_view(child);
    if (found) {
      return found;
    }
  }
  return nil;
}

static CALayer *find_backdrop_layer(CALayer *layer) {
  if (!layer || layer.isHidden || layer.opacity <= 0) {
    return nil;
  }
  if ([NSStringFromClass([layer class]) isEqualToString:@"CABackdropLayer"] &&
      layer.bounds.size.width > 1 && layer.bounds.size.height > 1) {
    return layer;
  }
  CALayer *best = nil;
  CGFloat bestArea = 0;
  for (CALayer *child in layer.sublayers) {
    CALayer *candidate = find_backdrop_layer(child);
    if (candidate) {
      CGFloat area = candidate.bounds.size.width * candidate.bounds.size.height;
      if (area > bestArea) {
        best = candidate;
        bestArea = area;
      }
    }
  }
  return best;
}

static NSMapTable *controller_registry(void);

@interface OrcaBackdropGlassController : NSObject <CALayerDelegate>
@property (nonatomic, weak) NSWindow *window;
@property (nonatomic, weak) CALayer *backdropLayer;
@property (nonatomic, weak) NSVisualEffectView *effectView;
@property (nonatomic, weak) id<CALayerDelegate> previousDelegate;
@property (nonatomic, strong) NSMutableDictionary<NSString *, id> *savedLumaProps;
@property (nonatomic, strong) NSArray *savedFilters;
@property (nonatomic, strong) NSNumber *savedBlurRadius;
@property (nonatomic, strong) NSMutableArray<id<NSObject>> *observers;
@property (nonatomic, assign) double blurRadius;
@property (nonatomic, assign) double appliedBlurRadius;
@property (nonatomic, assign) BOOL stripTint;
@property (nonatomic, assign) BOOL active;
@property (nonatomic, assign) BOOL samplingReady;
@property (nonatomic, assign) BOOL pendingDetach;
@property (nonatomic, assign) BOOL needsFreshLuma;
@property (nonatomic, assign) NSUInteger visibilityGeneration;
@property (nonatomic, strong) id spaceObserver;
@property (nonatomic, assign) napi_threadsafe_function lumaTsfn;
@end

@implementation OrcaBackdropGlassController

- (instancetype)initWithWindow:(NSWindow *)window {
  self = [super init];
  if (self) {
    _window = window;
    _savedLumaProps = [NSMutableDictionary dictionary];
    _observers = [NSMutableArray array];
    _blurRadius = 12.0;
    _appliedBlurRadius = -1.0;
    _stripTint = YES;
    _active = YES;
    [self installObservers];
  }
  return self;
}

- (void)installObservers {
  if (!_window) {
    return;
  }
  __weak typeof(self) weakSelf = self;
  NSNotificationCenter *center = [NSNotificationCenter defaultCenter];
  NSArray<NSNotificationName> *names = @[
    NSWindowDidResizeNotification,
    NSWindowDidEndLiveResizeNotification,
    NSWindowDidChangeScreenNotification,
    NSWindowDidBecomeMainNotification,
    NSWindowDidResignMainNotification,
    NSWindowDidExposeNotification
  ];
  for (NSNotificationName name in names) {
    id<NSObject> token = [center addObserverForName:name
                                             object:_window
                                              queue:[NSOperationQueue mainQueue]
                                         usingBlock:^(__unused NSNotification *note) {
                                           [weakSelf refreshIfNeeded];
                                         }];
    [_observers addObject:token];
  }
  for (NSNotificationName name in @[ NSWindowDidChangeOcclusionStateNotification,
      NSWindowWillMiniaturizeNotification, NSWindowDidMiniaturizeNotification,
      NSWindowDidDeminiaturizeNotification, NSApplicationWillHideNotification,
      NSApplicationDidUnhideNotification ]) {
    BOOL appEvent = [name isEqual:NSApplicationWillHideNotification] || [name isEqual:NSApplicationDidUnhideNotification];
    id token = [center addObserverForName:name object:appEvent ? nil : _window queue:NSOperationQueue.mainQueue
                                usingBlock:^(__unused NSNotification *note) {
      [weakSelf invalidateSampling];
      if (![name isEqual:NSApplicationWillHideNotification] && ![name isEqual:NSWindowWillMiniaturizeNotification])
        [weakSelf refreshIfNeeded];
    }];
    [_observers addObject:token];
  }
  _spaceObserver = [NSWorkspace.sharedWorkspace.notificationCenter addObserverForName:NSWorkspaceActiveSpaceDidChangeNotification
      object:nil queue:NSOperationQueue.mainQueue usingBlock:^(__unused NSNotification *note) {
        [weakSelf invalidateSampling];
        [weakSelf refreshIfNeeded];
      }];
  id<NSObject> closeToken = [center addObserverForName:NSWindowWillCloseNotification
                                                object:_window
                                                 queue:[NSOperationQueue mainQueue]
                                            usingBlock:^(__unused NSNotification *note) {
                                              [weakSelf invalidateSampling];
                                              [weakSelf finishDetach];
                                            }];
  [_observers addObject:closeToken];
}

- (void)setLumaCallback:(napi_threadsafe_function)tsfn {
  @synchronized(self) {
    if (_lumaTsfn != NULL && _lumaTsfn != tsfn) {
      napi_release_threadsafe_function(_lumaTsfn, napi_tsfn_abort);
    }
    _lumaTsfn = tsfn;
  }
}

- (BOOL)respondsToSelector:(SEL)aSelector {
  if ([super respondsToSelector:aSelector]) {
    return YES;
  }
  return self.previousDelegate != nil && [self.previousDelegate respondsToSelector:aSelector];
}

- (id)forwardingTargetForSelector:(SEL)aSelector {
  if (self.previousDelegate != nil && [self.previousDelegate respondsToSelector:aSelector]) {
    return self.previousDelegate;
  }
  return [super forwardingTargetForSelector:aSelector];
}

- (id<CAAction>)actionForLayer:(CALayer *)layer forKey:(NSString *)event {
  if (self.previousDelegate != nil &&
      [self.previousDelegate respondsToSelector:@selector(actionForLayer:forKey:)]) {
    return [self.previousDelegate actionForLayer:layer forKey:event];
  }
  return (id<CAAction>)[NSNull null];
}

- (void)backdropLayer:(CALayer *)layer didChangeLuma:(double)brightness {
  SEL selector = @selector(backdropLayer:didChangeLuma:);
  id previous = self.previousDelegate;
  if (previous != nil && [previous respondsToSelector:selector]) {
    typedef void (*LumaCallbackFn)(id, SEL, id, double);
    IMP imp = [previous methodForSelector:selector];
    if (imp != NULL) {
      ((LumaCallbackFn)imp)(previous, selector, layer, brightness);
    }
  }
  if (![NSThread isMainThread]) {
    __weak typeof(self) weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{ [weakSelf publishLuma:brightness fromLayer:layer]; });
    return;
  }
  [self publishLuma:brightness fromLayer:layer];
}

- (void)publishLuma:(double)brightness fromLayer:(CALayer *)layer {
  @synchronized(self) {
    if (!_samplingReady || ![self canSample] || layer != _backdropLayer ||
        layer.delegate != self || _effectView.window != _window || !_effectView.layer || _lumaTsfn == NULL) {
      return;
    }
    CALayer *ancestor = layer;
    while (ancestor && ancestor != _effectView.layer) {
      ancestor = ancestor.superlayer;
    }
    if (!ancestor) return;
    OrcaLumaPayload *payload = (OrcaLumaPayload *)malloc(sizeof(OrcaLumaPayload));
    if (!payload) {
      return;
    }
    payload->brightness = brightness;
    if (napi_call_threadsafe_function(_lumaTsfn, payload, napi_tsfn_nonblocking) != napi_ok) {
      free(payload);
    }
  }
}

- (void)stripTintInLayer:(CALayer *)layer {
  if (!layer) {
    return;
  }
  if (is_tint_layer_name(layer.name) && layer.opacity != 0.0f) {
    layer.opacity = 0.0f;
  }
  for (CALayer *child in layer.sublayers) {
    [self stripTintInLayer:child];
  }
}

- (void)applyBlurFilterToBackdrop:(CALayer *)backdrop {
  if (!backdrop) {
    return;
  }
  NSArray *filters = backdrop.filters;
  if (!filters || filters.count == 0) {
    return;
  }
  if (!_savedFilters) {
    _savedFilters = [filters copy];
    for (id filter in filters) {
      NSString *type = [filter valueForKey:@"type"];
      if ([type isEqualToString:@"gaussianBlur"]) {
        id radius = [filter valueForKey:@"inputRadius"];
        if ([radius isKindOfClass:[NSNumber class]]) {
          _savedBlurRadius = radius;
        }
      }
    }
  }
  NSMutableArray *nextFilters = [NSMutableArray arrayWithCapacity:filters.count];
  BOOL filtersChanged = NO;
  for (id filter in filters) {
    NSString *type = [filter valueForKey:@"type"];
    if ([type isEqualToString:@"colorSaturate"]) {
      filtersChanged = YES;
      continue;
    }
    if ([type isEqualToString:@"gaussianBlur"]) {
      id current = [filter valueForKey:@"inputRadius"];
      double currentVal = [current isKindOfClass:[NSNumber class]] ? [current doubleValue] : -1.0;
      if (fabs(currentVal - _blurRadius) > 0.05) {
        [filter setValue:@(_blurRadius) forKey:@"inputRadius"];
        filtersChanged = YES;
      }
    }
    [nextFilters addObject:filter];
  }
  if (filtersChanged || fabs(_appliedBlurRadius - _blurRadius) > 0.05) {
    backdrop.filters = nextFilters;
    _appliedBlurRadius = _blurRadius;
  }
}

- (void)bindLumaIfNeeded:(CALayer *)backdrop {
  if (!backdrop) {
    return;
  }
  NSArray<NSString *> *keys = @[ @"tracksLuma", @"tracksLumaWhileHidden", @"lumaUpdateRate" ];
  for (NSString *key in keys) {
    NSString *setter = [NSString stringWithFormat:@"set%@%@:",
                        [[key substringToIndex:1] uppercaseString],
                        [key substringFromIndex:1]];
    if (![backdrop respondsToSelector:NSSelectorFromString(key)] ||
        ![backdrop respondsToSelector:NSSelectorFromString(setter)]) {
      return;
    }
  }
  if (_backdropLayer != backdrop || backdrop.delegate != self) {
    [self unbindBackdropOnly];
    for (NSString *key in keys) {
      id val = [backdrop valueForKey:key];
      if (val) {
        _savedLumaProps[key] = val;
      }
    }
    _backdropLayer = backdrop;
    _previousDelegate = backdrop.delegate;
    backdrop.delegate = self;
    [backdrop setValue:@(NO) forKey:@"tracksLumaWhileHidden"];
    [backdrop setValue:@(YES) forKey:@"tracksLuma"];
    [backdrop setValue:@(0.12) forKey:@"lumaUpdateRate"];
  } else if (_needsFreshLuma) {
    // A change callback may already have fired while this Space was settling.
    [backdrop setValue:@(NO) forKey:@"tracksLuma"];
    [backdrop setValue:@(YES) forKey:@"tracksLuma"];
  }
  _needsFreshLuma = NO;
}

- (BOOL)canSample {
  NSWindow *window = _window;
  return _active && window && !NSApp.isHidden && window.isVisible && !window.isMiniaturized && window.isOnActiveSpace &&
         (window.occlusionState & NSWindowOcclusionStateVisible) && window.contentView.window == window;
}

- (void)invalidateSampling {
  _visibilityGeneration++;
  _samplingReady = NO;
  _needsFreshLuma = YES;
}

- (BOOL)applyNow {
  if (!_samplingReady || ![self canSample]) {
    return NO;
  }
  NSView *frameView = _window.contentView.superview ?: _window.contentView;
  NSVisualEffectView *effectView = find_effect_view(frameView);
  if (effectView.window != _window || !effectView.layer) {
    return NO;
  }
  CALayer *backdrop = find_backdrop_layer(effectView.layer);
  if (!backdrop) {
    return NO;
  }
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  [self bindLumaIfNeeded:backdrop];
  _effectView = effectView;
  if (_stripTint) {
    [self stripTintInLayer:effectView.layer];
    [self applyBlurFilterToBackdrop:backdrop];
  }
  [CATransaction commit];
  return YES;
}

- (void)resumeSampling:(NSUInteger)generation attemptsLeft:(NSUInteger)remaining {
  if (generation != _visibilityGeneration || ![self canSample]) return;
  _samplingReady = YES;
  if (_pendingDetach) {
    [self finishDetach];
    return;
  }
  if ([self applyNow] || !remaining) return;
  _samplingReady = NO;
  __weak typeof(self) weakSelf = self;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 60 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    [weakSelf resumeSampling:generation attemptsLeft:remaining - 1];
  });
}

- (void)refreshIfNeeded {
  if (![self canSample]) {
    [self invalidateSampling];
    return;
  }
  if (_samplingReady && [self applyNow]) return;
  NSUInteger generation = ++_visibilityGeneration;
  __weak typeof(self) weakSelf = self;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 280 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    [weakSelf resumeSampling:generation attemptsLeft:4];
  });
}

- (void)unbindBackdropOnly {
  CALayer *backdrop = _backdropLayer;
  if (backdrop) {
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    BOOL canRestore = [self canSample] && _samplingReady && backdrop.superlayer;
    if (backdrop.delegate == self) {
      if (canRestore) {
        for (NSString *key in _savedLumaProps) {
          [backdrop setValue:_savedLumaProps[key] forKey:key];
        }
      }
      backdrop.delegate = _previousDelegate;
    }
    if (canRestore && _savedFilters) {
      if (_savedBlurRadius) {
        for (id filter in _savedFilters) {
          if ([[filter valueForKey:@"type"] isEqualToString:@"gaussianBlur"]) {
            [filter setValue:_savedBlurRadius forKey:@"inputRadius"];
          }
        }
      }
      backdrop.filters = _savedFilters;
    }
    [CATransaction commit];
  }
  _backdropLayer = nil;
  _effectView = nil;
  _previousDelegate = nil;
  [_savedLumaProps removeAllObjects];
  _savedFilters = nil;
  _savedBlurRadius = nil;
  _appliedBlurRadius = -1.0;
}

- (void)detach {
  if (_backdropLayer && (![self canSample] || !_samplingReady)) {
    _pendingDetach = YES;
    [self setLumaCallback:NULL];
    [self invalidateSampling];
    [self refreshIfNeeded];
    return;
  }
  [self finishDetach];
}

- (void)finishDetach {
  _pendingDetach = NO;
  [self unbindBackdropOnly];
  _active = NO;
  [self invalidateSampling];
  if (_spaceObserver) {
    [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:_spaceObserver];
    _spaceObserver = nil;
  }
  for (id<NSObject> token in _observers) {
    [[NSNotificationCenter defaultCenter] removeObserver:token];
  }
  [_observers removeAllObjects];
  if (_window) [controller_registry() removeObjectForKey:_window];
  [self setLumaCallback:NULL];
}

@end

static NSMapTable<NSWindow *, OrcaBackdropGlassController *> *controller_registry(void) {
  static NSMapTable<NSWindow *, OrcaBackdropGlassController *> *table = nil;
  if (!table) {
    table = [NSMapTable weakToStrongObjectsMapTable];
  }
  return table;
}

static NSWindow *window_from_handle_arg(napi_env env, napi_value arg) {
  void *data = NULL;
  size_t length = 0;
  if (napi_get_buffer_info(env, arg, &data, &length) != napi_ok || length != sizeof(void *)) {
    return nil;
  }
  void *raw = NULL;
  memcpy(&raw, data, sizeof(raw));
  NSView *view = (__bridge NSView *)raw;
  return view.window;
}

static napi_value configure_backdrop(napi_env env, napi_callback_info info) {
  size_t argc = 4;
  napi_value args[4];
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  napi_value result = NULL;
  if (argc < 3 || ![NSThread isMainThread]) {
    napi_get_boolean(env, false, &result);
    return result;
  }
  NSWindow *window = window_from_handle_arg(env, args[0]);
  bool enabled = false;
  double blurRadius = 12.0;
  if (!window ||
      napi_get_value_bool(env, args[1], &enabled) != napi_ok ||
      napi_get_value_double(env, args[2], &blurRadius) != napi_ok) {
    napi_get_boolean(env, false, &result);
    return result;
  }
  NSMapTable<NSWindow *, OrcaBackdropGlassController *> *registry = controller_registry();
  OrcaBackdropGlassController *controller = [registry objectForKey:window];
  if (!enabled) {
    if (controller) {
      [controller detach];
    }
    napi_get_boolean(env, true, &result);
    return result;
  }
  if (!controller) {
    controller = [[OrcaBackdropGlassController alloc] initWithWindow:window];
    [registry setObject:controller forKey:window];
  }
  controller.pendingDetach = NO;
  controller.active = YES;
  controller.stripTint = YES;
  controller.blurRadius = blurRadius;
  if (argc >= 4) {
    napi_valuetype cbType = napi_undefined;
    if (napi_typeof(env, args[3], &cbType) == napi_ok && cbType == napi_function) {
      napi_value resourceName = NULL;
      napi_threadsafe_function tsfn = NULL;
      if (napi_create_string_utf8(env, "orca_backdrop_luma", NAPI_AUTO_LENGTH, &resourceName) == napi_ok &&
          napi_create_threadsafe_function(env, args[3], NULL, resourceName, 0, 1, NULL, NULL, NULL,
                                          call_luma_js, &tsfn) == napi_ok) {
        napi_unref_threadsafe_function(env, tsfn);
        [controller setLumaCallback:tsfn];
      }
    }
  }
  [controller refreshIfNeeded];
  napi_get_boolean(env, true, &result);
  return result;
}

@interface OrcaWindowButtonRail : NSView
@property(nonatomic, copy) NSArray<NSButton *> *buttons;
@property(nonatomic, copy) NSArray<NSButton *> *titleButtons;
@property(nonatomic, copy) NSArray<NSNumber *> *titleOffsets;
@property(nonatomic, copy) NSArray<NSNumber *> *titleHidden;
@property(nonatomic, strong) NSButton *closeCross;
@property(nonatomic, strong) CAShapeLayer *crossStroke;
@property(nonatomic, copy) NSArray<NSColor *> *crossColors;
@property(nonatomic, strong) NSTimer *timer;
@property(nonatomic) CGFloat zoom, slotX, slotY, titleX, titleY;
@property(nonatomic) CGFloat progress, animationFrom, target;
@property(nonatomic) CFTimeInterval animationStart, animationDuration;
@property(nonatomic) BOOL lightInk;
- (void)restoreButtons:(BOOL)positionTitleButtons;
- (void)moveTo:(BOOL)collapsed animated:(BOOL)animated;
@end

@implementation OrcaWindowButtonRail

- (BOOL)isFlipped { return YES; }

- (NSView *)hitTest:(NSPoint)point {
  NSView *hit = [super hitTest:point];
  return hit == self ? nil : hit;
}

- (void)activateZoom:(NSButton *)sender {
  if ((NSEvent.modifierFlags & NSEventModifierFlagOption) != 0) {
    [self.window performZoom:sender];
  } else {
    [self.window toggleFullScreen:sender];
  }
}

- (void)setProgress:(CGFloat)progress {
  _progress = progress;
  [self positionButtons:nil];
}

static CGFloat rail_progress(CGFloat progress, CGFloat start, CGFloat end) {
  return MIN(1, MAX(0, (progress - start) / (end - start)));
}

static CGFloat mix(CGFloat a, CGFloat b, CGFloat progress) {
  return a + (b - a) * progress;
}

static CGFloat bezier_coordinate(CGFloat a, CGFloat b, CGFloat t) {
  CGFloat rest = 1 - t;
  return 3 * rest * rest * t * a + 3 * rest * t * t * b + t * t * t;
}

static CGFloat rail_ease(CGFloat progress) {
  CGFloat lo = 0;
  CGFloat hi = 1;
  for (NSInteger i = 0; i < 13; ++i) {
    CGFloat mid = (lo + hi) / 2;
    if (bezier_coordinate(0.30, 0.24, mid) < progress) lo = mid;
    else hi = mid;
  }
  return bezier_coordinate(0.14, 1, (lo + hi) / 2);
}

- (void)positionButtons:(NSNotification *)notification {
  if (!self.window) return;
  CGFloat progress = self.progress;
  NSView *content = self.window.contentView;
  NSRect contentBounds = [self convertRect:content.bounds fromView:content];
  NSSize closeSize = self.buttons[0].bounds.size;
  CGFloat closeX = mix(self.titleX + closeSize.width / 2, self.slotX * self.zoom, progress);
  CGFloat targetY = self.slotY > 0 ? self.slotY * self.zoom : self.titleY + closeSize.height / 2;
  CGFloat closeY = mix(self.titleY + closeSize.height / 2, targetY, progress);
  CGFloat crossOpacity = rail_progress(progress, 0.56, 0.96);
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  [self.buttons enumerateObjectsUsingBlock:^(NSButton *button, NSUInteger i, BOOL *stop) {
    NSSize size = button.bounds.size;
    CGFloat phase = i == 1 ? rail_progress(progress, 0.06, 0.62)
                          : rail_progress(progress, 0.32, 0.94);
    CGFloat titleCenter = self.titleX + closeSize.width / 2 + self.titleOffsets[i].doubleValue;
    CGFloat centerX = i == 0 ? closeX : mix(titleCenter, closeX, phase);
    NSRect frame = NSMakeRect(NSMinX(contentBounds) + centerX - size.width / 2,
                             NSMinY(contentBounds) + closeY - size.height / 2,
                             size.width, size.height);
    if (!NSEqualRects(button.frame, frame)) button.frame = frame;
    CGFloat opacity = i == 0 ? 1 - crossOpacity : 1 - rail_progress(phase, 0.74, 1);
    BOOL enabled = self.titleButtons[i].enabled && opacity > 0.65;
    if (i == 0) enabled = self.titleButtons[i].enabled && crossOpacity < 0.5;
    if (button.alphaValue != opacity) button.alphaValue = opacity;
    if (button.hidden != (opacity == 0)) button.hidden = opacity == 0;
    if (button.enabled != enabled) button.enabled = enabled;
  }];
  NSRect crossFrame = NSMakeRect(NSMinX(contentBounds) + closeX - 11,
                                NSMinY(contentBounds) + closeY - 11, 22, 22);
  if (!NSEqualRects(self.closeCross.frame, crossFrame)) self.closeCross.frame = crossFrame;
  BOOL crossEnabled = self.titleButtons[0].enabled && crossOpacity >= 0.5;
  if (self.closeCross.alphaValue != crossOpacity) self.closeCross.alphaValue = crossOpacity;
  if (self.closeCross.hidden != (crossOpacity == 0)) self.closeCross.hidden = crossOpacity == 0;
  if (self.closeCross.enabled != crossEnabled) self.closeCross.enabled = crossEnabled;
  CGColorRef ink = self.crossColors[self.lightInk ? 1 : 0].CGColor;
  if (!CGColorEqualToColor(self.crossStroke.strokeColor, ink)) self.crossStroke.strokeColor = ink;
  [CATransaction commit];
}

- (void)stopAnimation {
  [self.timer invalidate];
  self.timer = nil;
}

- (void)advance {
  CGFloat elapsed = (CACurrentMediaTime() - self.animationStart) / self.animationDuration;
  if (elapsed >= 1) {
    self.progress = self.target;
    [self stopAnimation];
    if (self.target == 0) [self restoreButtons:YES];
    return;
  }
  self.progress = mix(self.animationFrom, self.target, rail_ease(elapsed));
}

- (void)moveTo:(BOOL)collapsed animated:(BOOL)animated {
  CGFloat target = collapsed ? 1 : 0;
  if (!animated) {
    [self stopAnimation];
    self.target = target;
    self.progress = target;
    if (!collapsed) [self restoreButtons:YES];
    return;
  }
  if (self.timer && self.target == target) {
    [self positionButtons:nil];
    return;
  }
  if (self.timer) {
    CGFloat elapsed = MIN(1, (CACurrentMediaTime() - self.animationStart) / self.animationDuration);
    self.progress = mix(self.animationFrom, self.target, rail_ease(elapsed));
  }
  [self stopAnimation];
  if (self.progress == target) {
    self.target = target;
    [self positionButtons:nil];
    if (!collapsed) [self restoreButtons:YES];
    return;
  }
  self.animationFrom = self.progress;
  self.target = target;
  self.animationDuration = 0.58 * fabs(target - self.progress);
  self.animationStart = CACurrentMediaTime();
  [self positionButtons:nil];
  __weak OrcaWindowButtonRail *weakSelf = self;
  self.timer = [NSTimer timerWithTimeInterval:1.0 / 60 repeats:YES block:^(NSTimer *timer) {
    OrcaWindowButtonRail *rail = weakSelf;
    if (rail) [rail advance];
    else [timer invalidate];
  }];
  [NSRunLoop.mainRunLoop addTimer:self.timer forMode:NSRunLoopCommonModes];
}

- (void)positionTitleButtons {
  NSView *content = self.window.contentView;
  if (!content) return;
  [self.titleButtons enumerateObjectsUsingBlock:^(NSButton *button, NSUInteger i, BOOL *stop) {
    if (button.hidden || !button.superview) return;
    NSSize size = button.frame.size;
    CGFloat x = NSMinX(content.bounds) + self.titleX + self.titleOffsets[i].doubleValue;
    CGFloat y = content.isFlipped ? NSMinY(content.bounds) + self.titleY
                                  : NSMaxY(content.bounds) - self.titleY - size.height;
    button.frame = [button.superview convertRect:NSMakeRect(x, y, size.width, size.height) fromView:content];
  }];
}

- (void)restoreButtons:(BOOL)positionTitleButtons {
  [self stopAnimation];
  [NSNotificationCenter.defaultCenter removeObserver:self];
  [self.titleButtons enumerateObjectsUsingBlock:^(NSButton *button, NSUInteger i, BOOL *stop) {
    button.hidden = self.titleHidden[i].boolValue;
  }];
  if (positionTitleButtons) [self positionTitleButtons];
  [self removeFromSuperview];
}

- (void)windowWillEnterFullscreen:(NSNotification *)notification {
  [self restoreButtons:NO];
}

@end

static NSMapTable<NSWindow *, OrcaWindowButtonRail *> *window_button_rails(void) {
  static NSMapTable<NSWindow *, OrcaWindowButtonRail *> *rails;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ rails = [NSMapTable weakToWeakObjectsMapTable]; });
  return rails;
}

static BOOL position_window_buttons_in_rail(NSWindow *window, int32_t state, CGFloat zoom,
                                             CGFloat x, CGFloat y, BOOL lightInk, BOOL animate,
                                             CGFloat titleX, CGFloat titleY) {
  NSMapTable *rails = window_button_rails();
  OrcaWindowButtonRail *rail = [rails objectForKey:window];
  if (state < 0) {
    [rail restoreButtons:NO];
    [rails removeObjectForKey:window];
    return NO;
  }
  if ((!rail || !rail.superview) && state == 0) return NO;

  NSView *content = window.contentView;
  if (!content) return NO;
  if (!rail || !rail.superview) {
    const NSWindowButton kinds[] = {NSWindowCloseButton, NSWindowMiniaturizeButton, NSWindowZoomButton};
    NSArray<NSString *> *identifiers = @[@"orca-rail-close", @"orca-rail-minimize", @"orca-rail-zoom"];
    NSArray<NSString *> *subroles = @[NSAccessibilityCloseButtonSubrole,
        NSAccessibilityMinimizeButtonSubrole, NSAccessibilityZoomButtonSubrole];
    rail = [[OrcaWindowButtonRail alloc] initWithFrame:content.bounds];
    rail.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    NSMutableArray<NSButton *> *titleButtons = [NSMutableArray array];
    NSMutableArray<NSButton *> *railButtons = [NSMutableArray array];
    NSMutableArray<NSNumber *> *offsets = [NSMutableArray array];
    NSMutableArray<NSNumber *> *hidden = [NSMutableArray array];
    CGFloat closeCenter = 0;
    for (NSUInteger i = 0; i < 3; i++) {
      NSButton *original = [window standardWindowButton:kinds[i]];
      NSButton *button = [NSWindow standardWindowButton:kinds[i] forStyleMask:window.styleMask];
      if (!original.superview || !button) return NO;
      CGFloat center = [original convertPoint:NSMakePoint(NSMidX(original.bounds), 0) toView:nil].x;
      if (i == 0) closeCenter = center;
      [offsets addObject:@(center - closeCenter)];
      [hidden addObject:@(original.hidden)];
      [titleButtons addObject:original];
      [railButtons addObject:button];
      button.identifier = identifiers[i];
      button.target = i == 2 ? rail : window;
      button.action = i == 0 ? @selector(performClose:) : i == 1 ? @selector(performMiniaturize:)
                                                            : @selector(activateZoom:);
      [button setAccessibilityRole:NSAccessibilityButtonRole];
      [button setAccessibilitySubrole:subroles[i]];
      if (original.accessibilityLabel.length > 0) {
        [button setAccessibilityLabel:original.accessibilityLabel];
      }
      [rail addSubview:button];
    }
    rail.titleButtons = titleButtons;
    rail.titleHidden = hidden;
    rail.titleOffsets = offsets;
    rail.buttons = railButtons;
    NSButton *cross = [NSButton buttonWithTitle:@"" target:window action:@selector(performClose:)];
    cross.identifier = @"orca-rail-close-cross";
    cross.bordered = NO;
    cross.wantsLayer = YES;
    [cross setAccessibilityRole:NSAccessibilityButtonRole];
    [cross setAccessibilitySubrole:NSAccessibilityCloseButtonSubrole];
    if (titleButtons[0].accessibilityLabel.length > 0) {
      [cross setAccessibilityLabel:titleButtons[0].accessibilityLabel];
    }
    CAShapeLayer *stroke = [CAShapeLayer layer];
    stroke.fillColor = nil;
    stroke.lineWidth = 1.65;
    stroke.lineCap = kCALineCapRound;
    stroke.frame = CGRectMake(0, 0, 22, 22);
    CGMutablePathRef path = CGPathCreateMutable();
    CGPathMoveToPoint(path, NULL, 7, 7);
    CGPathAddLineToPoint(path, NULL, 15, 15);
    CGPathMoveToPoint(path, NULL, 15, 7);
    CGPathAddLineToPoint(path, NULL, 7, 15);
    stroke.path = path;
    CGPathRelease(path);
    [cross.layer addSublayer:stroke];
    rail.closeCross = cross;
    rail.crossStroke = stroke;
    rail.crossColors = @[[NSColor colorWithSRGBRed:24.0/255 green:26.0/255 blue:30.0/255 alpha:1],
                         [NSColor colorWithSRGBRed:231.0/255 green:229.0/255 blue:225.0/255 alpha:1]];
    [rail addSubview:cross];
    // Leave Electron's titlebar buttons in place. It may re-layout them during a Chromium commit.
    for (NSButton *button in rail.titleButtons) button.hidden = YES;
    [content addSubview:rail positioned:NSWindowAbove relativeTo:nil];
    [rails setObject:rail forKey:window];
    [NSNotificationCenter.defaultCenter addObserver:rail
                                           selector:@selector(windowWillEnterFullscreen:)
                                               name:NSWindowWillEnterFullScreenNotification
                                             object:window];
    [NSNotificationCenter.defaultCenter addObserver:rail selector:@selector(positionButtons:)
                                               name:NSWindowDidResizeNotification object:window];
  }
  rail.zoom = zoom;
  rail.slotX = x;
  rail.slotY = y;
  rail.titleX = titleX;
  rail.titleY = titleY;
  rail.lightInk = lightInk;
  [rail moveTo:state == 1 animated:animate];
  return state == 1 || rail.superview != nil;
}

static napi_value configure_window_button_rail(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9], result;
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  BOOL applied = NO;
  if (argc == 9 && [NSThread isMainThread]) {
    NSWindow *window = window_from_handle_arg(env, args[0]);
    int32_t state;
    bool lightInk, animate;
    double zoom, x, y, titleX, titleY;
    if (window && napi_get_value_int32(env, args[1], &state) == napi_ok &&
        napi_get_value_double(env, args[2], &zoom) == napi_ok &&
        napi_get_value_double(env, args[3], &x) == napi_ok &&
        napi_get_value_double(env, args[4], &y) == napi_ok &&
        napi_get_value_bool(env, args[5], &lightInk) == napi_ok &&
        napi_get_value_bool(env, args[6], &animate) == napi_ok &&
        napi_get_value_double(env, args[7], &titleX) == napi_ok &&
        napi_get_value_double(env, args[8], &titleY) == napi_ok) {
      applied = position_window_buttons_in_rail(window, state, zoom, x, y, lightInk, animate, titleX, titleY);
    }
  }
  napi_get_boolean(env, applied, &result);
  return result;
}

static napi_value window_button_height(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value handle, result;
  napi_get_cb_info(env, info, &argc, &handle, NULL, NULL);
  NSWindow *window = argc == 1 && [NSThread isMainThread] ? window_from_handle_arg(env, handle) : nil;
  NSButton *button = [window standardWindowButton:NSWindowCloseButton];
  napi_create_double(env, button ? NSHeight(button.frame) : 0, &result);
  return result;
}

NAPI_MODULE_INIT() {
  napi_value fn = NULL;
  napi_create_function(env, "configureBackdrop", NAPI_AUTO_LENGTH, configure_backdrop, NULL, &fn);
  napi_set_named_property(env, exports, "configureBackdrop", fn);
  napi_create_function(env, "configureWindowButtonRail", NAPI_AUTO_LENGTH, configure_window_button_rail, NULL, &fn);
  napi_set_named_property(env, exports, "configureWindowButtonRail", fn);
  napi_create_function(env, "windowButtonHeight", NAPI_AUTO_LENGTH, window_button_height, NULL, &fn);
  napi_set_named_property(env, exports, "windowButtonHeight", fn);
  return exports;
}
