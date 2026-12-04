import { EventEmitter } from 'node:events'
import type { BrowserWindow } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockAutoUpdater = Object.assign(new EventEmitter(), {
  autoDownload: true,
  autoInstallOnAppQuit: true,
  autoRunAppAfterInstall: true,
  allowDowngrade: false,
  allowPrerelease: false,
  disableDifferentialDownload: false,
  logger: null,
  setFeedURL: vi.fn(),
  checkForUpdates: vi.fn(() => Promise.resolve(null)),
  downloadUpdate: vi.fn(() => Promise.resolve([])),
  quitAndInstall: vi.fn()
})

const mockSend = vi.fn()
const mockMainWindow = {
  isDestroyed: () => false,
  webContents: {
    isDestroyed: () => false,
    send: mockSend
  }
}

const mockApp = Object.assign(new EventEmitter(), {
  isPackaged: true,
  getVersion: vi.fn(() => '1.4.290-local.1796373259777.53e1bf00c2b7')
})

vi.mock('electron', () => ({
  app: mockApp,
  powerMonitor: new EventEmitter()
}))

vi.mock('../electron-updater-loader', () => ({
  loadElectronAutoUpdater: () => mockAutoUpdater
}))

vi.mock('../mac-install/macos-shipit-scheduling', () => ({
  configureMacShipItScheduling: vi.fn()
}))

vi.mock('../linux-package/linux-update-package-type', () => ({
  getLinuxPackageType: () => 'non-root',
  isExternallyManagedLinuxInstall: () => false
}))

vi.mock('../serve-update-handoff', () => ({
  getServeUpdateHandoffFailure: () => null,
  requestServeUpdateHandoff: () => false,
  failServeUpdateHandoff: vi.fn()
}))

vi.mock('../updater-lifecycle-diagnostics', () => ({
  recordUpdaterLifecycle: vi.fn()
}))

vi.mock('../updater-events', () => ({
  registerAutoUpdaterHandlers: vi.fn()
}))

describe('local custom build updater guard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAutoUpdater.autoDownload = true
    mockAutoUpdater.autoInstallOnAppQuit = true
    mockApp.getVersion.mockReturnValue('1.4.290-local.1796373259777.53e1bf00c2b7')
  })

  it('disables autoDownload, autoInstallOnAppQuit, feed setup, and background checks on -local. builds', async () => {
    const { UpdaterSetup } = await import('./updater-setup')
    const updater = new UpdaterSetup()

    updater.setupAutoUpdater(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: setupAutoUpdater only reads isDestroyed() and webContents.send() on the window handle
      mockMainWindow as unknown as BrowserWindow,
      {
        getAutomaticUpdateMode: () => 'auto',
        getAutomaticUpdates: () => true
      }
    )

    expect(mockAutoUpdater.autoDownload).toBe(false)
    expect(mockAutoUpdater.autoInstallOnAppQuit).toBe(false)
    expect(mockAutoUpdater.setFeedURL).not.toHaveBeenCalled()
    expect(mockAutoUpdater.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.getUpdateStatus()).toEqual({ state: 'idle' })

    updater.checkForUpdates()
    expect(mockAutoUpdater.checkForUpdates).not.toHaveBeenCalled()
  })

  it('blocks manual official checks, downloads, and quitAndInstall on -local. builds', async () => {
    const { UpdaterSetup } = await import('./updater-setup')
    const updater = new UpdaterSetup()

    updater.setupAutoUpdater(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: setupAutoUpdater only reads isDestroyed() and webContents.send() on the window handle
      mockMainWindow as unknown as BrowserWindow,
      {
        getAutomaticUpdateMode: () => 'auto'
      }
    )

    updater.checkForUpdatesFromMenu()
    expect(mockAutoUpdater.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.getUpdateStatus()).toMatchObject({
      state: 'error',
      messageCode: 'localCustomBuildUpdatesDisabled',
      retryable: false,
      userInitiated: true
    })

    updater.downloadUpdate(false)
    expect(mockAutoUpdater.downloadUpdate).not.toHaveBeenCalled()

    updater.quitAndInstall('manual')
    expect(mockAutoUpdater.quitAndInstall).not.toHaveBeenCalled()
    expect(mockSend).toHaveBeenCalledWith('updater:quitAndInstallAborted')
    expect(mockAutoUpdater.autoInstallOnAppQuit).toBe(false)
  })
})
