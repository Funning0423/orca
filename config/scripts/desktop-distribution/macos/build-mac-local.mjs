import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Upstream main keeps package.json at the SQLite profile floor (1.4.214) and bumps versions only on release tags.
export const LOCAL_BUILD_BASE_VERSION_FLOOR = '1.4.290'

const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/
const STABLE_TAG_PATTERN = /^v?(\d+\.\d+\.\d+)$/

function parseSemverCore(version) {
  const match = version.match(SEMVER_PATTERN)
  if (!match) {
    return null
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

export function compareSemverCore(left, right) {
  const leftCore = parseSemverCore(left)
  const rightCore = parseSemverCore(right)
  if (!leftCore || !rightCore) {
    return 0
  }
  for (let index = 0; index < 3; index += 1) {
    if (leftCore[index] !== rightCore[index]) {
      return leftCore[index] - rightCore[index]
    }
  }
  return 0
}

export function resolveLocalBuildBaseVersion({
  packageVersion,
  mergedTags = [],
  envOverride = '',
  versionFloor = LOCAL_BUILD_BASE_VERSION_FLOOR
}) {
  const trimmedOverride = envOverride.trim().replace(/^v/i, '')
  if (trimmedOverride) {
    if (!SEMVER_PATTERN.test(trimmedOverride)) {
      throw new Error(`Override base version is not valid semver: ${envOverride}`)
    }
    return trimmedOverride
  }
  if (!SEMVER_PATTERN.test(packageVersion)) {
    throw new Error(`Package version is not valid semver: ${packageVersion}`)
  }

  let best = packageVersion
  if (
    versionFloor &&
    SEMVER_PATTERN.test(versionFloor) &&
    compareSemverCore(versionFloor, best) > 0
  ) {
    best = versionFloor
  }
  for (const rawTag of mergedTags) {
    const match = rawTag.trim().match(STABLE_TAG_PATTERN)
    if (!match) {
      continue
    }
    const candidate = match[1]
    if (compareSemverCore(candidate, best) > 0) {
      best = candidate
    }
  }
  return best
}

export function createLocalBuildVersion(baseVersion, timestamp, commit) {
  if (!SEMVER_PATTERN.test(baseVersion)) {
    throw new Error(`Package version is not valid semver: ${baseVersion}`)
  }
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error('Local build timestamp is invalid.')
  }
  const sanitizedCommit = commit.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12)
  if (!sanitizedCommit) {
    throw new Error('Git commit identity is empty.')
  }
  const suffix = `local.${timestamp}.${sanitizedCommit}`
  return baseVersion.includes('-') ? `${baseVersion}.${suffix}` : `${baseVersion}-${suffix}`
}

function readMergedGitTags() {
  try {
    return execFileSync('git', ['tag', '--merged', 'HEAD'], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean)
  } catch {
    return []
  }
}

export function getLocalBuildIdentity() {
  const packageJson = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    encoding: 'utf8'
  }).trim()
  const baseVersion = resolveLocalBuildBaseVersion({
    packageVersion: packageJson.version,
    mergedTags: readMergedGitTags(),
    envOverride: process.env.ORCA_RELEASE_VERSION || process.env.ORCA_LOCAL_BASE_VERSION || ''
  })
  return {
    baseVersion,
    commit,
    version: createLocalBuildVersion(baseVersion, Date.now(), commit)
  }
}

export function buildElectronBuilderArgs(extraArgs = [], hostArch = process.arch) {
  const hasExplicitArch = extraArgs.some(
    (arg) =>
      arg === '--arm64' || arg === '--x64' || arg === '--universal' || arg.startsWith('--arch=')
  )
  const archArgs = hasExplicitArch
    ? []
    : hostArch === 'arm64' || hostArch === 'x64'
      ? [`--${hostArch}`]
      : []
  return [
    'exec',
    'electron-builder',
    '--config',
    'config/electron-builder.config.cjs',
    '--mac',
    ...archArgs,
    ...extraArgs
  ]
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const identity = getLocalBuildIdentity()
  const builderArgs = buildElectronBuilderArgs(process.argv.slice(2))
  console.log(`[build:mac] local update version ${identity.version} (base ${identity.baseVersion})`)
  execFileSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', builderArgs, {
    env: {
      ...process.env,
      ORCA_BUILD_COMMIT: identity.commit,
      ORCA_LOCAL_BUILD_VERSION: identity.version
    },
    stdio: 'inherit'
  })
}
