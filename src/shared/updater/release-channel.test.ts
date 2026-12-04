import { describe, expect, it } from 'vitest'
import {
  MAIN_RELEASE_REPO,
  getReleaseRepoForChannel,
  getVersionChannel,
  hasDedicatedReleaseRepo,
  isLocalBuildVersion,
  isReleaseChannel,
  parseDevBuildStamp
} from './release-channel'

// The daily channel was retired; installs and settings from that era must degrade to the main release feed.
describe('retired daily release channel', () => {
  const legacyDailyVersion = '1.4.178-daily.202611281200'

  it('rejects a persisted daily override', () => {
    expect(isReleaseChannel('daily')).toBe(false)
    expect(isReleaseChannel('rc')).toBe(true)
  })

  it('routes an installed daily build to the main repo as a prerelease', () => {
    const channel = getVersionChannel(legacyDailyVersion)
    expect(channel).toBe('rc')
    expect(channel && hasDedicatedReleaseRepo(channel)).toBe(false)
    expect(parseDevBuildStamp(legacyDailyVersion)).toBeNull()
    expect(getReleaseRepoForChannel(channel ?? 'stable')).toBe(MAIN_RELEASE_REPO)
  })

  it('still classifies the remaining dev channels', () => {
    expect(getVersionChannel('1.4.178-hourly.202611281200')).toBe('hourly')
    expect(getVersionChannel('v1.4.178-adhoc.20261128120000')).toBe('adhoc')
  })

  it('identifies local custom builds without matching official or dev channels', () => {
    expect(isLocalBuildVersion('1.4.290-local.1796373259777.53e1bf00c2b7')).toBe(true)
    expect(isLocalBuildVersion('1.4.290-rc.1.local.1796373259777.53e1bf00c2b7')).toBe(true)
    expect(isLocalBuildVersion('1.4.290')).toBe(false)
    expect(isLocalBuildVersion('1.4.290-rc.0')).toBe(false)
    expect(isLocalBuildVersion('1.4.290-hourly.202612040000')).toBe(false)
    expect(isLocalBuildVersion('1.4.290-adhoc.20261204000000')).toBe(false)
    expect(isLocalBuildVersion(null)).toBe(false)
    expect(isLocalBuildVersion('not-a-version')).toBe(false)
  })
})
