#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <objc/message.h>
#include <node_api.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  double brightness;
  int zone;
} OrcaLumaPayload;

static void call_luma_js(napi_env env, napi_value js_cb, void *context, void *data) {
  (void)context;
  OrcaLumaPayload *payload = (OrcaLumaPayload *)data;
  if (!payload) {
    return;
  }
  double value = payload->brightness;
  int zone = payload->zone;
  free(payload);
  if (env == NULL || js_cb == NULL) {
    return;
  }
  napi_value undefined_val = NULL;
  napi_value args[2];
  if (napi_get_undefined(env, &undefined_val) != napi_ok ||
      napi_create_double(env, value, &args[0]) != napi_ok ||
      napi_create_int32(env, zone, &args[1]) != napi_ok) {
    return;
  }
  napi_call_function(env, undefined_val, js_cb, 2, args, NULL);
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

@interface OrcaBackdropGlassController : NSObject <CALayerDelegate>
@property (nonatomic, weak) NSWindow *window;
@property (nonatomic, weak) CALayer *backdropLayer;
@property (nonatomic, weak) id<CALayerDelegate> previousDelegate;
@property (nonatomic, strong) NSMutableDictionary<NSString *, id> *savedLumaProps;
@property (nonatomic, strong) NSArray *savedFilters;
@property (nonatomic, strong) NSNumber *savedBlurRadius;
@property (nonatomic, strong) NSMutableArray<id<NSObject>> *observers;
@property (nonatomic, assign) double blurRadius;
@property (nonatomic, assign) double appliedBlurRadius;
@property (nonatomic, assign) double sampleWidth;
@property (nonatomic, assign) BOOL stripTint;
@property (nonatomic, assign) BOOL active;
@property (nonatomic, assign) BOOL retryPending;
@property (nonatomic, assign) int activeZone;
@property (nonatomic, assign) CFTimeInterval zoneSwitchTime;
@property (nonatomic, strong) NSTimer *zoneTimer;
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
    _sampleWidth = 260.0;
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
  id<NSObject> closeToken = [center addObserverForName:NSWindowWillCloseNotification
                                                object:_window
                                                 queue:[NSOperationQueue mainQueue]
                                            usingBlock:^(__unused NSNotification *note) {
                                              [weakSelf detach];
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
  @synchronized(self) {
    if (!_active || _lumaTsfn == NULL) {
      return;
    }
    if (CACurrentMediaTime() - _zoneSwitchTime < 0.08) {
      return;
    }
    OrcaLumaPayload *payload = (OrcaLumaPayload *)malloc(sizeof(OrcaLumaPayload));
    if (!payload) {
      return;
    }
    payload->brightness = brightness;
    payload->zone = _activeZone;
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
  NSArray<NSString *> *keys = @[ @"tracksLuma", @"tracksLumaWhileHidden", @"lumaUpdateRate", @"lumaSubrect" ];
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
    [backdrop setValue:@(YES) forKey:@"tracksLuma"];
    [backdrop setValue:@(YES) forKey:@"tracksLumaWhileHidden"];
    [backdrop setValue:@(0.12) forKey:@"lumaUpdateRate"];
    _activeZone = 0;
    _zoneSwitchTime = CACurrentMediaTime();
    [self startZoneTimer];
  }
  [self applyZoneSubrectToBackdrop:backdrop];
}

- (void)applyZoneSubrectToBackdrop:(CALayer *)backdrop {
  if (!backdrop) {
    return;
  }
  CGRect bounds = backdrop.bounds;
  if (bounds.size.width <= 1 || bounds.size.height <= 1) {
    return;
  }
  CGFloat w = _sampleWidth > 1 ? MIN((CGFloat)_sampleWidth, bounds.size.width) : bounds.size.width;
  CGFloat headerH = MIN((CGFloat)40.0, bounds.size.height * 0.16);
  CGFloat searchH = MIN((CGFloat)44.0, MAX((CGFloat)1.0, bounds.size.height * 0.16));
  CGFloat footerH = MIN((CGFloat)52.0, bounds.size.height * 0.25);
  BOOL flipped = backdrop.isGeometryFlipped;
  CGRect targetRect;
  if (_activeZone == 1) {
    targetRect = flipped
      ? CGRectMake(0, bounds.size.height - footerH, w, footerH)
      : CGRectMake(0, 0, w, footerH);
  } else if (_activeZone == 2) {
    /* Sample strictly behind the left titlebar icon controls (right of traffic lights). */
    CGFloat iconStartX = MIN((CGFloat)76.0, w * 0.35);
    CGFloat iconW = MAX((CGFloat)1.0, w - iconStartX);
    targetRect = flipped
      ? CGRectMake(iconStartX, 0, iconW, headerH)
      : CGRectMake(iconStartX, bounds.size.height - headerH, iconW, headerH);
  } else if (_activeZone == 4) {
    // The tab bar has its own material, independent of the sidebar's titlebar controls.
    CGFloat tabsStartX = MIN((CGFloat)88.0, bounds.size.width * 0.25);
    targetRect = CGRectMake(tabsStartX, flipped ? 4.0 : bounds.size.height - headerH - 4.0,
                            bounds.size.width - tabsStartX, headerH);
  } else if (_activeZone == 3) {
    targetRect = flipped
      ? CGRectMake(0, headerH, w, searchH)
      : CGRectMake(0, MAX((CGFloat)0.0, bounds.size.height - headerH - searchH), w, searchH);
  } else {
    CGFloat topOffset = headerH + searchH;
    CGFloat bodyH = MAX((CGFloat)1.0, bounds.size.height - topOffset - footerH);
    targetRect = flipped
      ? CGRectMake(0, topOffset, w, bodyH)
      : CGRectMake(0, footerH, w, bodyH);
  }
  NSValue *prevVal = [backdrop valueForKey:@"lumaSubrect"];
  if (!prevVal || !CGRectEqualToRect(prevVal.rectValue, targetRect)) {
    [backdrop setValue:[NSValue valueWithRect:targetRect] forKey:@"lumaSubrect"];
  }
}

- (void)startZoneTimer {
  if (_zoneTimer) {
    return;
  }
  __weak typeof(self) weakSelf = self;
  _zoneTimer = [NSTimer scheduledTimerWithTimeInterval:0.3
                                               repeats:YES
                                                 block:^(__unused NSTimer *timer) {
                                                   OrcaBackdropGlassController *strongSelf = weakSelf;
                                                   if (!strongSelf || !strongSelf.active || !strongSelf.backdropLayer) {
                                                     return;
                                                   }
                                                   strongSelf.activeZone = (strongSelf.activeZone + 1) % 5;
                                                   strongSelf.zoneSwitchTime = CACurrentMediaTime();
                                                   [CATransaction begin];
                                                   [CATransaction setDisableActions:YES];
                                                   [strongSelf applyZoneSubrectToBackdrop:strongSelf.backdropLayer];
                                                   [CATransaction commit];
                                                 }];
}

- (BOOL)applyNow {
  if (!_active || !_window) {
    return NO;
  }
  NSView *frameView = _window.contentView.superview ?: _window.contentView;
  NSVisualEffectView *effectView = find_effect_view(frameView);
  if (!effectView || !effectView.layer) {
    return NO;
  }
  CALayer *backdrop = find_backdrop_layer(effectView.layer);
  if (!backdrop) {
    return NO;
  }
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  if (_stripTint) {
    [self stripTintInLayer:effectView.layer];
    [self applyBlurFilterToBackdrop:backdrop];
  }
  [self bindLumaIfNeeded:backdrop];
  [CATransaction commit];
  return YES;
}

- (void)scheduleApplyRetries:(NSInteger)attempt {
  if (!_active || attempt >= 5) {
    _retryPending = NO;
    return;
  }
  if ([self applyNow]) {
    _retryPending = NO;
    return;
  }
  __weak typeof(self) weakSelf = self;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)((attempt == 0 ? 20 : 40) * NSEC_PER_MSEC)),
                 dispatch_get_main_queue(), ^{
                   [weakSelf scheduleApplyRetries:attempt + 1];
                 });
}

- (void)refreshIfNeeded {
  if (!_active) {
    return;
  }
  if (![self applyNow] && !_retryPending) {
    _retryPending = YES;
    [self scheduleApplyRetries:0];
  }
}

- (void)unbindBackdropOnly {
  CALayer *backdrop = _backdropLayer;
  if (backdrop) {
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    if (backdrop.delegate == self) {
      for (NSString *key in _savedLumaProps) {
        [backdrop setValue:_savedLumaProps[key] forKey:key];
      }
      backdrop.delegate = _previousDelegate;
    }
    if (_savedFilters) {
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
  _previousDelegate = nil;
  [_savedLumaProps removeAllObjects];
  _savedFilters = nil;
  _savedBlurRadius = nil;
  _appliedBlurRadius = -1.0;
}

- (void)detach {
  _active = NO;
  if (_zoneTimer) {
    [_zoneTimer invalidate];
    _zoneTimer = nil;
  }
  for (id<NSObject> token in _observers) {
    [[NSNotificationCenter defaultCenter] removeObserver:token];
  }
  [_observers removeAllObjects];
  [self unbindBackdropOnly];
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
  size_t argc = 5;
  napi_value args[5];
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  napi_value result = NULL;
  if (argc < 4 || ![NSThread isMainThread]) {
    napi_get_boolean(env, false, &result);
    return result;
  }
  NSWindow *window = window_from_handle_arg(env, args[0]);
  bool enabled = false;
  double blurRadius = 12.0;
  double sampleWidth = 260.0;
  if (!window ||
      napi_get_value_bool(env, args[1], &enabled) != napi_ok ||
      napi_get_value_double(env, args[2], &blurRadius) != napi_ok ||
      napi_get_value_double(env, args[3], &sampleWidth) != napi_ok) {
    napi_get_boolean(env, false, &result);
    return result;
  }
  NSMapTable<NSWindow *, OrcaBackdropGlassController *> *registry = controller_registry();
  OrcaBackdropGlassController *controller = [registry objectForKey:window];
  if (!enabled) {
    if (controller) {
      [controller detach];
      [registry removeObjectForKey:window];
    }
    napi_get_boolean(env, true, &result);
    return result;
  }
  if (!controller) {
    controller = [[OrcaBackdropGlassController alloc] initWithWindow:window];
    [registry setObject:controller forKey:window];
  }
  controller.active = YES;
  controller.stripTint = YES;
  controller.blurRadius = blurRadius;
  controller.sampleWidth = sampleWidth;
  if (argc >= 5) {
    napi_valuetype cbType = napi_undefined;
    if (napi_typeof(env, args[4], &cbType) == napi_ok && cbType == napi_function) {
      napi_value resourceName = NULL;
      napi_threadsafe_function tsfn = NULL;
      if (napi_create_string_utf8(env, "orca_backdrop_luma", NAPI_AUTO_LENGTH, &resourceName) == napi_ok &&
          napi_create_threadsafe_function(env, args[4], NULL, resourceName, 0, 1, NULL, NULL, NULL,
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
@property(nonatomic, strong) NSView *buttonHost;
@property(nonatomic, copy) NSArray<NSButton *> *buttons;
@property(nonatomic, copy) NSArray<NSView *> *originalParents;
@property(nonatomic, copy) NSArray<NSValue *> *originalFrames;
@property(nonatomic, copy) NSArray<NSNumber *> *originalAutoresizing;
@property(nonatomic, copy) NSArray<NSNumber *> *originalFrameNotifications;
@property(nonatomic, copy) NSArray<NSLayoutConstraint *> *originalConstraints;
@property(nonatomic) CGFloat zoom;
@property(nonatomic) BOOL updatingButtons;
@end

@implementation OrcaWindowButtonRail

- (BOOL)isFlipped { return YES; }

- (void)setFrame:(NSRect)frame {
  // Electron's title bar proxy resizes the buttons' grandparent to a single row.
  if (self.buttonHost && NSHeight(frame) < 52) return;
  [super setFrame:frame];
}

- (NSView *)hitTest:(NSPoint)point {
  NSView *hit = [super hitTest:point];
  return hit == self || hit == self.buttonHost ? nil : hit;
}

- (void)positionButtons:(NSNotification *)notification {
  if (self.updatingButtons || !self.window) return;
  self.updatingButtons = YES;
  NSView *content = self.window.contentView;
  NSRect contentBounds = [self.buttonHost convertRect:content.bounds fromView:content];
  [self.buttons enumerateObjectsUsingBlock:^(NSButton *button, NSUInteger i, BOOL *stop) {
    NSSize size = self.originalFrames[i].rectValue.size;
    button.frame = NSMakeRect(
        NSMinX(contentBounds) + round(20 * self.zoom - size.width / 2),
        NSMaxY(contentBounds) - 2 - 17 * i - size.height, size.width, size.height);
  }];
  self.updatingButtons = NO;
}

- (void)restoreButtons {
  [NSNotificationCenter.defaultCenter removeObserver:self];
  [self.buttons enumerateObjectsUsingBlock:^(NSButton *button, NSUInteger i, BOOL *stop) {
    [button removeFromSuperview];
    [self.originalParents[i] addSubview:button];
    button.translatesAutoresizingMaskIntoConstraints = self.originalAutoresizing[i].boolValue;
    button.postsFrameChangedNotifications = self.originalFrameNotifications[i].boolValue;
    button.frame = self.originalFrames[i].rectValue;
  }];
  [NSLayoutConstraint activateConstraints:self.originalConstraints];
  self.buttons = nil;
  self.originalParents = nil;
  [self removeFromSuperview];
}

- (void)windowWillEnterFullscreen:(NSNotification *)notification {
  [self restoreButtons];
}

@end

static NSMapTable<NSWindow *, OrcaWindowButtonRail *> *window_button_rails(void) {
  static NSMapTable<NSWindow *, OrcaWindowButtonRail *> *rails;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ rails = [NSMapTable weakToWeakObjectsMapTable]; });
  return rails;
}

static BOOL position_window_buttons_in_rail(NSWindow *window, BOOL vertical, CGFloat zoom) {
  NSMapTable *rails = window_button_rails();
  OrcaWindowButtonRail *rail = [rails objectForKey:window];
  if (!vertical) {
    [rail restoreButtons];
    [rails removeObjectForKey:window];
    return YES;
  }

  NSView *content = window.contentView;
  if (!content) return NO;
  if (!rail || !rail.superview) {
    NSButton *close = [window standardWindowButton:NSWindowCloseButton];
    NSButton *minimize = [window standardWindowButton:NSWindowMiniaturizeButton];
    NSButton *zoomButton = [window standardWindowButton:NSWindowZoomButton];
    if (!close.superview || !minimize.superview || !zoomButton.superview) return NO;
    rail = [[OrcaWindowButtonRail alloc] initWithFrame:content.bounds];
    rail.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    rail.buttonHost = [[NSView alloc] initWithFrame:rail.bounds];
    rail.buttonHost.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    [rail addSubview:rail.buttonHost];
    rail.buttons = @[close, minimize, zoomButton];
    NSMutableArray<NSView *> *parents = [NSMutableArray array];
    NSMutableArray<NSValue *> *frames = [NSMutableArray array];
    NSMutableArray<NSNumber *> *autoresizing = [NSMutableArray array];
    NSMutableArray<NSNumber *> *frameNotifications = [NSMutableArray array];
    NSMutableOrderedSet<NSLayoutConstraint *> *constraints = [NSMutableOrderedSet orderedSet];
    for (NSButton *button in rail.buttons) {
      [parents addObject:button.superview];
      [frames addObject:[NSValue valueWithRect:button.frame]];
      [autoresizing addObject:@(button.translatesAutoresizingMaskIntoConstraints)];
      [frameNotifications addObject:@(button.postsFrameChangedNotifications)];
      for (NSView *ancestor = button.superview; ancestor; ancestor = ancestor.superview) {
        for (NSLayoutConstraint *constraint in ancestor.constraints) {
          if (constraint.isActive && (constraint.firstItem == button || constraint.secondItem == button)) {
            [constraints addObject:constraint];
          }
        }
      }
    }
    rail.originalParents = parents;
    rail.originalFrames = frames;
    rail.originalAutoresizing = autoresizing;
    rail.originalFrameNotifications = frameNotifications;
    rail.originalConstraints = constraints.array;
    [NSLayoutConstraint deactivateConstraints:rail.originalConstraints];
    [content addSubview:rail positioned:NSWindowAbove relativeTo:nil];
    for (NSButton *button in rail.buttons) {
      [button removeFromSuperview];
      button.translatesAutoresizingMaskIntoConstraints = YES;
      [rail.buttonHost addSubview:button];
      button.postsFrameChangedNotifications = YES;
      [NSNotificationCenter.defaultCenter addObserver:rail selector:@selector(positionButtons:)
                                                 name:NSViewFrameDidChangeNotification object:button];
    }
    [rails setObject:rail forKey:window];
    [NSNotificationCenter.defaultCenter addObserver:rail
                                           selector:@selector(windowWillEnterFullscreen:)
                                               name:NSWindowWillEnterFullScreenNotification
                                             object:window];
    [NSNotificationCenter.defaultCenter addObserver:rail selector:@selector(positionButtons:)
                                               name:NSWindowDidResizeNotification object:window];
  }
  rail.zoom = zoom;
  [rail positionButtons:nil];
  return YES;
}

static napi_value configure_window_button_rail(napi_env env, napi_callback_info info) {
  size_t argc = 3;
  napi_value args[3], result;
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  BOOL applied = NO;
  if (argc == 3 && [NSThread isMainThread]) {
    NSWindow *window = window_from_handle_arg(env, args[0]);
    bool vertical;
    double zoom;
    if (window && napi_get_value_bool(env, args[1], &vertical) == napi_ok &&
        napi_get_value_double(env, args[2], &zoom) == napi_ok && isfinite(zoom)) {
      applied = position_window_buttons_in_rail(window, vertical, zoom);
    }
  }
  napi_get_boolean(env, applied, &result);
  return result;
}

NAPI_MODULE_INIT() {
  napi_value fn = NULL;
  napi_create_function(env, "configureBackdrop", NAPI_AUTO_LENGTH, configure_backdrop, NULL, &fn);
  napi_set_named_property(env, exports, "configureBackdrop", fn);
  napi_create_function(env, "configureWindowButtonRail", NAPI_AUTO_LENGTH, configure_window_button_rail, NULL, &fn);
  napi_set_named_property(env, exports, "configureWindowButtonRail", fn);
  return exports;
}
