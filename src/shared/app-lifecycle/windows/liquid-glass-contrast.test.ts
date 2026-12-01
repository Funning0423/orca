import { describe, expect, it } from 'vitest'
import {
  createLiquidGlassContrastTracker,
  resolveLiquidGlassSurfaceProfile
} from './liquid-glass-contrast'

describe('liquid-glass-contrast', () => {
  it('applies hysteresis around 0.40/0.60 and blends with sidebar veil opacity', () => {
    const tracker = createLiquidGlassContrastTracker()

    // High translucency (clear light sidebar, alpha = 0.02): desktop drives ink immediately.
    const clear = resolveLiquidGlassSurfaceProfile(1)
    expect(tracker.consume(0.75, clear.leftAlphaLight, false)).toEqual({
      ink: 'dark',
      changed: true
    })
    expect(tracker.consume(0.45, clear.leftAlphaLight, false)).toEqual({
      ink: 'dark',
      changed: false
    })
    expect(tracker.consume(0.2, clear.leftAlphaLight, false)).toEqual({
      ink: 'light',
      changed: true
    })
    expect(tracker.consume(0.55, clear.leftAlphaLight, false)).toEqual({
      ink: 'light',
      changed: false
    })
    expect(tracker.consume(0.68, clear.leftAlphaLight, false)).toEqual({
      ink: 'dark',
      changed: true
    })

    // Low translucency (frosted dark sidebar): stays light ink even over a bright desktop.
    const frosted = resolveLiquidGlassSurfaceProfile(0)
    tracker.reset()
    expect(tracker.consume(0.9, frosted.leftAlphaDark, true)).toEqual({
      ink: 'light',
      changed: true
    })
    expect(clear.nativeBlurRadius).toBeLessThan(frosted.nativeBlurRadius)
    expect(clear.leftAlphaLight).toBeLessThan(frosted.leftAlphaLight)
  })
})
