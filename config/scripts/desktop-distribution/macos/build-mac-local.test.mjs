import { describe, expect, it } from 'vitest'
import {
  LOCAL_BUILD_BASE_VERSION_FLOOR,
  buildElectronBuilderArgs,
  createLocalBuildVersion,
  resolveLocalBuildBaseVersion
} from './build-mac-local.mjs'

describe('build-mac-local version baseline', () => {
  it('never regresses below the 1.4.290 baseline when package.json stays at 1.4.214', () => {
    const base = resolveLocalBuildBaseVersion({
      packageVersion: '1.4.214',
      mergedTags: ['v1.4.283', 'v1.4.200']
    })
    expect(base).toBe(LOCAL_BUILD_BASE_VERSION_FLOOR)
    expect(base).toBe('1.4.290')
    expect(createLocalBuildVersion(base, 1796373259777, '53e1bf00c2b7')).toBe(
      '1.4.290-local.1796373259777.53e1bf00c2b7'
    )
  })

  it('tracks newer merged stable upstream release tags while ignoring prerelease tags', () => {
    const base = resolveLocalBuildBaseVersion({
      packageVersion: '1.4.214',
      mergedTags: ['v1.4.283', 'v1.4.295', 'v1.4.299-rc.0']
    })
    expect(base).toBe('1.4.295')
  })

  it('respects an explicit ORCA_RELEASE_VERSION override', () => {
    const base = resolveLocalBuildBaseVersion({
      packageVersion: '1.4.214',
      mergedTags: ['v1.4.283'],
      envOverride: 'v1.5.2'
    })
    expect(base).toBe('1.5.2')
  })

  it('defaults local mac builds to the host architecture while forwarding extra flags', () => {
    expect(buildElectronBuilderArgs(['--dir'], 'arm64')).toEqual([
      'exec',
      'electron-builder',
      '--config',
      'config/electron-builder.config.cjs',
      '--mac',
      '--arm64',
      '--dir'
    ])
    expect(buildElectronBuilderArgs(['--x64', '--dir'], 'arm64')).toEqual([
      'exec',
      'electron-builder',
      '--config',
      'config/electron-builder.config.cjs',
      '--mac',
      '--x64',
      '--dir'
    ])
  })
})
