import { app, ipcMain, shell } from 'electron'
import path from 'path'
import { spawn } from 'child_process'
import { homedir } from 'os'
import { pathToFileURL } from 'url'
import { existsSync } from 'fs'
import asyncFs from 'fs/promises'

import { IpcChannels } from '../constants'
import { isFreeTubeUrl } from './utils'

const PLUGIN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const PLUGIN_SETTING_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const PLUGIN_FILE_SUFFIX = '.plugin.js'
const MAX_PLUGIN_SOURCE_BYTES = 2 * 1024 * 1024
const MAX_PLUGIN_STORAGE_BYTES = 1024 * 1024
const MAX_PLUGIN_SETTINGS = 20
const MAX_PLUGIN_SETTING_OPTIONS = 50
const PLUGIN_SETTING_TYPES = new Set(['select', 'ranked', 'toggle', 'text', 'number'])

const PLUGINS_README = `FreeTube plugins
================

Place each plugin in this folder, then enable it in Settings > Plugins.

Folder plugin
-------------
my-plugin/
  manifest.json
  index.js
  styles.css   (optional)

manifest.json:
{
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "You",
  "description": "What it does",
  "main": "index.js",
  "settings": [
    {
      "id": "example",
      "type": "select",
      "label": "Example option",
      "description": "Shown in Settings > Plugins when you press Configure.",
      "default": "one",
      "options": [
        { "value": "one", "label": "One" },
        { "value": "two", "label": "Two" }
      ]
    }
  ],
  "depends": ["plugin-ui"],
  "role": "dependency"
}

If "settings" is present, the plugin list shows a Configure button.
Supported setting types: select, ranked, toggle, text, number.
ranked stores an ordered list of selected option values (priority from top to bottom).
Values are stored in plugin storage and the running plugin receives
FreeTube.on('settings-change', settings) and instance.onSettingsChange(settings).

"depends" lists other plugin ids that should be enabled first. Missing
dependencies are shown in Settings > Plugins. "role": "dependency" marks a
plugin that exists to add APIs for other plugins.

index.js is CommonJS. FreeTube is passed in as a global-like argument:

  module.exports = class MyPlugin {
    start() {
      this.removeCss = FreeTube.injectCSS('.example { color: red }')
      this.offRoute = FreeTube.on('route-change', (route) => {
        FreeTube.log('navigated to', route.path)
      })
    }

    stop() {
      this.offRoute?.()
      this.removeCss?.()
    }
  }

Single-file plugin
------------------
my-plugin.plugin.js with a header:

  /**
   * @name My Plugin
   * @author You
   * @description What it does
   * @version 1.0.0
   */

Plugin API
----------
FreeTube.on(event, handler)      ready, route-change, plugin-started, plugin-stopped, settings-change, settings-panel, themes-ready
FreeTube.off(event, handler)
FreeTube.injectCSS(css)          returns a function that removes the CSS
FreeTube.toast(message)
FreeTube.log(...)
FreeTube.storage.get() / .set(object)
FreeTube.provide(name, api)      share an API with other plugins; returns unprovide()
FreeTube.getService(name)        API provided by a running plugin, or null
FreeTube.plugins.get(id)         running plugin instance, or null
FreeTube.plugins.isRunning(id)
instance.onSettingsChange(settings)  optional, called when the user saves plugin settings
FreeTube.data.getSubscriptions()
FreeTube.data.getProfiles()
FreeTube.data.getPlaylists()
FreeTube.data.getHistory()
FreeTube.data.getSettings()
FreeTube.http.fetch(url, options)

Custom theme CSS is applied after plugin CSS. Listen to 'themes-ready' if your UI
depends on a companion theme (for example youtube-theme-plugin + the YouTube theme).

Plugin UI (bundled dependency plugin-ui)
----------------------------------------
Enable plugin-ui to reuse page IDs, the player API, mount slots, and widgets:

  const ui = FreeTube.getService('plugin-ui')
  ui.dom.get('player.title')           // also: shell.topnav, subscriptions.refreshButton, video cards, …
  ui.player.get() / .getVideo() / .play() / .pause() / .setCaptions() / .selectTextTrack()
  ui.player.on('player-ready' | 'tracks-changed' | 'captions-menu' | 'timeupdate', handler)
  ui.mount('player.title.after' | 'player.options' | 'player.controls' | 'player.overlay' | 'subscriptions.feed' | 'shell.topnav', node)
  ui.page()                            // { name, path, videoId, channelId, profileId, query }
  ui.onPage(name, handler)
  ui.onProfileChange(({ profileId, previousId }) => {})
  ui.createFloatingButton / createPanel / createModal / createToast
  ui.createRankedList / createColor / createSlider / createTags / createFieldGroup
  ui.createVideoPreview / createPreview / mountSettingsExtra
  Shared CSS classes: .ft-plugin-button, .ft-plugin-panel, .ft-plugin-select

Only install plugins you trust. They run as part of the app.
`

/**
 * @returns {string}
 */
export function getPluginsDirectory() {
  return path.join(app.getPath('userData'), 'plugins')
}

/**
 * @returns {string}
 */
function getPluginDataDirectory() {
  return path.join(app.getPath('userData'), 'plugin-data')
}

/**
 * @returns {string}
 */
function getBundledExamplePluginsDirectory() {
  if (process.env.NODE_ENV === 'development') {
    return path.join(__dirname, '../../static/example-plugins')
  }

  const fromResources = path.join(process.resourcesPath, 'example-plugins')
  if (existsSync(fromResources)) {
    return fromResources
  }

  return path.join(__dirname, 'static/example-plugins')
}

/**
 * @param {string} pluginId
 * @returns {boolean}
 */
function isValidPluginId(pluginId) {
  return typeof pluginId === 'string' && PLUGIN_ID_PATTERN.test(pluginId)
}

/**
 * @param {string} baseDir
 * @param {string} pluginId
 * @param {string[]} parts
 * @returns {string}
 */
function resolveInside(baseDir, pluginId, ...parts) {
  if (!isValidPluginId(pluginId)) {
    throw new Error('Invalid plugin id')
  }

  const resolvedBase = path.resolve(baseDir)
  const resolved = path.resolve(resolvedBase, pluginId, ...parts)
  const relative = path.relative(resolvedBase, resolved)

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid plugin path')
  }

  return resolved
}

/**
 * @param {string} source
 * @returns {{ name?: string, author?: string, description?: string, version?: string }}
 */
function parsePluginHeader(source) {
  const headerMatch = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source)
  if (!headerMatch) {
    return {}
  }

  /** @type {{ name?: string, author?: string, description?: string, version?: string }} */
  const meta = {}
  const linePattern = /^[\s*]*@(\w+)\s+(.+)$/gm
  let match = linePattern.exec(headerMatch[1])

  while (match !== null) {
    const key = match[1]
    const value = match[2].trim()

    if (key === 'name' || key === 'author' || key === 'description' || key === 'version') {
      meta[key] = value
    }

    match = linePattern.exec(headerMatch[1])
  }

  return meta
}

/**
 * @param {unknown} value
 * @param {number} max
 * @returns {string}
 */
function clampString(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

const MAX_PLUGIN_DEPENDS = 10

/**
 * @param {unknown} raw
 * @returns {string[]}
 */
function sanitizeDepends(raw) {
  if (!Array.isArray(raw)) {
    return []
  }

  const unique = []
  const seen = new Set()

  for (const value of raw.slice(0, MAX_PLUGIN_DEPENDS)) {
    if (typeof value !== 'string' || !isValidPluginId(value) || seen.has(value)) {
      continue
    }
    seen.add(value)
    unique.push(value)
  }

  return unique
}

/**
 * @param {unknown} raw
 * @returns {'plugin' | 'dependency'}
 */
function sanitizeRole(raw) {
  return raw === 'dependency' ? 'dependency' : 'plugin'
}

/**
 * @param {unknown} raw
 * @returns {object[]}
 */
function sanitizePluginSettings(raw) {
  if (!Array.isArray(raw)) {
    return []
  }

  /** @type {object[]} */
  const settings = []

  for (const item of raw.slice(0, MAX_PLUGIN_SETTINGS)) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      continue
    }

    if (!PLUGIN_SETTING_ID_PATTERN.test(item.id)) {
      continue
    }

    const type = item.type === 'boolean' ? 'toggle' : item.type
    if (!PLUGIN_SETTING_TYPES.has(type)) {
      continue
    }

    /** @type {object} */
    const setting = {
      id: item.id,
      type,
      label: clampString(item.label, 120) || item.id,
      description: clampString(item.description, 400)
    }

    if (type === 'select' || type === 'ranked') {
      const options = Array.isArray(item.options) ? item.options.slice(0, MAX_PLUGIN_SETTING_OPTIONS) : []
      setting.options = options
        .filter((option) => {
          return option !== null &&
            typeof option === 'object' &&
            typeof option.value === 'string' &&
            option.value.length > 0 &&
            option.value.length <= 64
        })
        .map((option) => ({
          value: option.value,
          label: clampString(option.label, 120) || option.value
        }))

      if (setting.options.length === 0) {
        continue
      }

      const values = new Set(setting.options.map((option) => option.value))
      if (type === 'ranked') {
        const rawDefault = Array.isArray(item.default)
          ? item.default
          : (typeof item.default === 'string' ? [item.default] : [])
        const unique = []
        const seen = new Set()
        for (const value of rawDefault) {
          if (typeof value !== 'string' || !values.has(value) || seen.has(value)) {
            continue
          }
          seen.add(value)
          unique.push(value)
        }
        setting.default = unique
      } else {
        setting.default = values.has(item.default) ? item.default : setting.options[0].value
      }
    } else if (type === 'toggle') {
      setting.default = Boolean(item.default)
    } else if (type === 'number') {
      if (Number.isFinite(item.min)) {
        setting.min = item.min
      }
      if (Number.isFinite(item.max)) {
        setting.max = item.max
      }

      const parsedDefault = Number(item.default)
      setting.default = Number.isFinite(parsedDefault) ? parsedDefault : (setting.min ?? 0)
    } else {
      setting.default = clampString(item.default, 200)
      setting.placeholder = clampString(item.placeholder, 80)
    }

    settings.push(setting)
  }

  return settings
}

/**
 * @param {string} filePath
 * @returns {Promise<string>}
 */
async function readTextFileCapped(filePath) {
  const stats = await asyncFs.stat(filePath)
  if (stats.size > MAX_PLUGIN_SOURCE_BYTES) {
    throw new Error('Plugin file is too large')
  }

  return await asyncFs.readFile(filePath, 'utf8')
}

/**
 * @param {string} source
 * @param {string} destination
 * @returns {Promise<void>}
 */
async function copyPluginDirectory(source, destination) {
  await asyncFs.mkdir(destination, { recursive: true })
  const entries = await asyncFs.readdir(source, { withFileTypes: true })

  for (const entry of entries) {
    const from = path.join(source, entry.name)
    const to = path.join(destination, entry.name)

    if (entry.isDirectory()) {
      await copyPluginDirectory(from, to)
    } else {
      await asyncFs.writeFile(to, await asyncFs.readFile(from))
    }
  }
}

/**
 * Creates the plugins directory, writes a README, and copies bundled examples
 * the first time the folder is created. Deleted examples are not restored.
 * @returns {Promise<void>}
 */
export async function ensurePluginsDirectory() {
  const pluginsDir = getPluginsDirectory()
  const isFirstRun = !existsSync(pluginsDir)
  await asyncFs.mkdir(pluginsDir, { recursive: true })
  await asyncFs.mkdir(getPluginDataDirectory(), { recursive: true })

  const readmePath = path.join(pluginsDir, 'README.txt')
  if (!existsSync(readmePath)) {
    await asyncFs.writeFile(readmePath, PLUGINS_README)
  }

  if (!isFirstRun) {
    await copyMissingBundledPlugins()
    return
  }

  await copyMissingBundledPlugins()
}

/**
 * Copies bundled example plugins that are not already installed.
 * Existing plugin folders are left untouched.
 * @returns {Promise<void>}
 */
async function copyMissingBundledPlugins() {
  const pluginsDir = getPluginsDirectory()
  const bundledDir = getBundledExamplePluginsDirectory()
  if (!existsSync(bundledDir)) {
    return
  }

  const examples = await asyncFs.readdir(bundledDir, { withFileTypes: true })
  for (const entry of examples) {
    if (!entry.isDirectory() || !isValidPluginId(entry.name)) {
      continue
    }

    const destination = path.join(pluginsDir, entry.name)
    if (existsSync(destination)) {
      continue
    }

    try {
      await copyPluginDirectory(path.join(bundledDir, entry.name), destination)
    } catch (error) {
      console.error(error)
    }
  }
}

/**
 * @returns {Promise<object[]>}
 */
export async function listPlugins() {
  try {
    await ensurePluginsDirectory()
  } catch (error) {
    console.error(error)
  }

  const pluginsDir = getPluginsDirectory()
  const entries = await asyncFs.readdir(pluginsDir, { withFileTypes: true })
  const plugins = []

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const plugin = await readDirectoryPlugin(pluginsDir, entry.name)
      if (plugin) {
        plugins.push(plugin)
      }
      continue
    }

    if (entry.isFile() && entry.name.endsWith(PLUGIN_FILE_SUFFIX)) {
      const plugin = await readFilePlugin(pluginsDir, entry.name)
      if (plugin) {
        plugins.push(plugin)
      }
    }
  }

  plugins.sort((a, b) => {
    if (a.role === 'dependency' && b.role !== 'dependency') {
      return -1
    }
    if (b.role === 'dependency' && a.role !== 'dependency') {
      return 1
    }

    return a.name.localeCompare(b.name)
  })
  return plugins
}

/**
 * @param {object} manifest
 * @param {string} fallbackName
 * @returns {{ name: string, author: string, version: string, description: string, settings: object[], role: string, depends: string[] }}
 */
function listingFromManifest(manifest, fallbackName) {
  return {
    name: typeof manifest.name === 'string' ? manifest.name : fallbackName,
    author: typeof manifest.author === 'string' ? manifest.author : '',
    version: typeof manifest.version === 'string' ? manifest.version : '',
    description: typeof manifest.description === 'string' ? manifest.description : '',
    settings: sanitizePluginSettings(manifest.settings),
    role: sanitizeRole(manifest.role),
    depends: sanitizeDepends(manifest.depends)
  }
}

/**
 * @param {string} pluginsDir
 * @param {string} folderName
 * @returns {Promise<object | null>}
 */
async function readDirectoryPlugin(pluginsDir, folderName) {
  if (!isValidPluginId(folderName)) {
    return null
  }

  const folderPath = path.join(pluginsDir, folderName)
  const manifestPath = path.join(folderPath, 'manifest.json')

  /** @type {object} */
  let manifest = {}
  if (existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(await asyncFs.readFile(manifestPath, 'utf8'))
    } catch {
      return {
        id: folderName,
        kind: 'directory',
        name: folderName,
        author: '',
        version: '',
        description: '',
        settings: [],
        error: 'Invalid manifest.json'
      }
    }
  }

  const mainFile = typeof manifest.main === 'string' && manifest.main.length > 0
    ? manifest.main
    : 'index.js'

  try {
    resolveInside(pluginsDir, folderName, mainFile)
  } catch {
    return {
      id: folderName,
      kind: 'directory',
      name: folderName,
      author: '',
      version: '',
      description: '',
      settings: [],
      error: 'Invalid main file path'
    }
  }

  const mainPath = path.join(folderPath, mainFile)
  if (!existsSync(mainPath)) {
    return {
      id: folderName,
      kind: 'directory',
      ...listingFromManifest(manifest, folderName),
      error: `Missing ${mainFile}`
    }
  }

  return {
    id: folderName,
    kind: 'directory',
    ...listingFromManifest(manifest, folderName),
    main: mainFile
  }
}

/**
 * @param {string} pluginsDir
 * @param {string} fileName
 * @returns {Promise<object | null>}
 */
async function readFilePlugin(pluginsDir, fileName) {
  const pluginId = fileName.slice(0, -PLUGIN_FILE_SUFFIX.length)
  if (!isValidPluginId(pluginId)) {
    return null
  }

  try {
    const source = await readTextFileCapped(path.join(pluginsDir, fileName))
    const header = parsePluginHeader(source)

    return {
      id: pluginId,
      kind: 'file',
      name: header.name || pluginId,
      author: header.author || '',
      version: header.version || '',
      description: header.description || '',
      settings: [],
      role: 'plugin',
      depends: [],
      main: fileName
    }
  } catch (error) {
    return {
      id: pluginId,
      kind: 'file',
      name: pluginId,
      author: '',
      version: '',
      description: '',
      settings: [],
      error: error instanceof Error ? error.message : 'Failed to read plugin'
    }
  }
}

/**
 * @param {string} pluginId
 * @returns {Promise<{ id: string, manifest: object, source: string, css: string | null } | { error: string }>}
 */
export async function getPluginCode(pluginId) {
  if (!isValidPluginId(pluginId)) {
    return { error: 'Invalid plugin id' }
  }

  const pluginsDir = getPluginsDirectory()
  const directoryPath = path.join(pluginsDir, pluginId)
  const filePath = path.join(pluginsDir, `${pluginId}${PLUGIN_FILE_SUFFIX}`)

  try {
    if (existsSync(directoryPath)) {
      const listing = await readDirectoryPlugin(pluginsDir, pluginId)
      if (!listing || listing.error) {
        return { error: listing?.error || 'Plugin not found' }
      }

      const source = await readTextFileCapped(path.join(directoryPath, listing.main))
      const cssPath = path.join(directoryPath, 'styles.css')
      const css = existsSync(cssPath) ? await readTextFileCapped(cssPath) : null

      return {
        id: pluginId,
        manifest: {
          id: pluginId,
          name: listing.name,
          author: listing.author,
          version: listing.version,
          description: listing.description,
          settings: listing.settings || [],
          role: listing.role || 'plugin',
          depends: listing.depends || []
        },
        source,
        css
      }
    }

    if (existsSync(filePath)) {
      const listing = await readFilePlugin(pluginsDir, `${pluginId}${PLUGIN_FILE_SUFFIX}`)
      if (!listing || listing.error) {
        return { error: listing?.error || 'Plugin not found' }
      }

      const source = await readTextFileCapped(filePath)

      return {
        id: pluginId,
        manifest: {
          id: pluginId,
          name: listing.name,
          author: listing.author,
          version: listing.version,
          description: listing.description,
          settings: listing.settings || [],
          role: listing.role || 'plugin',
          depends: listing.depends || []
        },
        source,
        css: null
      }
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Failed to load plugin' }
  }

  return { error: 'Plugin not found' }
}

/**
 * @param {string} pluginId
 * @returns {string}
 */
function resolvePluginStoragePath(pluginId) {
  if (!isValidPluginId(pluginId)) {
    throw new Error('Invalid plugin id')
  }

  const dataDir = path.resolve(getPluginDataDirectory())
  const resolved = path.resolve(dataDir, `${pluginId}.json`)
  const relative = path.relative(dataDir, resolved)

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid plugin path')
  }

  return resolved
}

/**
 * @param {string} pluginId
 * @returns {Promise<object>}
 */
async function readPluginStorage(pluginId) {
  const storagePath = resolvePluginStoragePath(pluginId)
  if (!existsSync(storagePath)) {
    return {}
  }

  try {
    const parsed = JSON.parse(await asyncFs.readFile(storagePath, 'utf8'))
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {}
  } catch {
    return {}
  }
}

/**
 * @param {string} pluginId
 * @param {unknown} value
 * @returns {Promise<void>}
 */
async function writePluginStorage(pluginId, value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Plugin storage must be a plain object')
  }

  const serialized = JSON.stringify(value)
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PLUGIN_STORAGE_BYTES) {
    throw new Error('Plugin storage is too large')
  }

  await asyncFs.mkdir(getPluginDataDirectory(), { recursive: true })
  await asyncFs.writeFile(resolvePluginStoragePath(pluginId), serialized)
}

/**
 * @returns {NodeJS.ProcessEnv}
 */
function hostDesktopEnv() {
  const env = { ...process.env }

  // AppImage sets these and they break the host file manager / xdg-open
  for (const key of ['APPIMAGE', 'APPDIR', 'LD_PRELOAD', 'LD_LIBRARY_PATH', 'PYTHONHOME', 'PYTHONPATH', 'PYTHONNOUSERSITE', 'GTK_PATH', 'GTK_DATA_PREFIX', 'GIO_MODULE_DIR', 'GSETTINGS_SCHEMA_DIR']) {
    delete env[key]
  }

  const systemPath = '/usr/bin:/bin:/usr/local/bin'
  env.PATH = process.env.PATH
    ? `${systemPath}:${process.env.PATH}`
    : systemPath

  return env
}

/**
 * @param {string} command
 * @param {string[]} args
 * @returns {Promise<boolean>}
 */
function spawnDetached(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      cwd: homedir(),
      env: hostDesktopEnv()
    })

    child.once('error', (error) => {
      console.error(error)
      resolve(false)
    })

    child.once('spawn', () => {
      child.unref()
      resolve(true)
    })
  })
}

/**
 * @param {string} directory
 * @returns {Promise<boolean>}
 */
async function openWithHostFileManager(directory) {
  const fileUrl = pathToFileURL(directory).href
  const attempts = [
    ['/usr/bin/xdg-open', [directory]],
    ['/usr/bin/kioclient', ['exec', fileUrl]],
    ['/usr/bin/kioclient5', ['exec', fileUrl]],
    ['/usr/bin/dolphin', [directory]],
    ['xdg-open', [directory]]
  ]

  for (const [command, args] of attempts) {
    if (command.startsWith('/') && !existsSync(command)) {
      continue
    }

    const opened = await spawnDetached(command, args)
    if (opened) {
      return true
    }
  }

  return false
}

/**
 * @param {string} directory
 * @returns {Promise<boolean>}
 */
export async function openDirectory(directory) {
  if (process.platform === 'linux') {
    const opened = await openWithHostFileManager(directory)
    if (opened) {
      return true
    }

    try {
      await shell.openExternal(pathToFileURL(directory).href)
      return true
    } catch (error) {
      console.error(error)
    }
  }

  const errorMessage = await shell.openPath(directory)
  if (errorMessage) {
    console.error(errorMessage)
    return false
  }

  return true
}

/**
 * @param {import('electron').IpcMainInvokeEvent} event
 * @returns {boolean}
 */
function isTrustedFrame(event) {
  return isFreeTubeUrl(event.senderFrame.url)
}

export function registerPluginIpcHandlers() {
  ipcMain.handle(IpcChannels.GET_PLUGINS, async (event) => {
    if (!isTrustedFrame(event)) {
      return []
    }

    try {
      return await listPlugins()
    } catch (error) {
      console.error(error)
      return []
    }
  })

  ipcMain.handle(IpcChannels.GET_PLUGIN_CODE, async (event, pluginId) => {
    if (!isTrustedFrame(event)) {
      return { error: 'Unauthorized' }
    }

    return await getPluginCode(pluginId)
  })

  ipcMain.handle(IpcChannels.GET_PLUGIN_STORAGE, async (event, pluginId) => {
    if (!isTrustedFrame(event) || !isValidPluginId(pluginId)) {
      return {}
    }

    try {
      return await readPluginStorage(pluginId)
    } catch (error) {
      console.error(error)
      return {}
    }
  })

  ipcMain.handle(IpcChannels.SET_PLUGIN_STORAGE, async (event, pluginId, value) => {
    if (!isTrustedFrame(event) || !isValidPluginId(pluginId)) {
      return false
    }

    try {
      await writePluginStorage(pluginId, value)
      return true
    } catch (error) {
      console.error(error)
      return false
    }
  })

  ipcMain.handle(IpcChannels.GET_PLUGINS_DIRECTORY, async (event) => {
    if (!isTrustedFrame(event)) {
      return ''
    }

    try {
      await ensurePluginsDirectory()
    } catch (error) {
      console.error(error)
    }

    return getPluginsDirectory()
  })

  ipcMain.handle(IpcChannels.OPEN_PLUGINS_FOLDER, async (event) => {
    const pluginsDir = getPluginsDirectory()

    if (!isTrustedFrame(event)) {
      return { ok: false, path: pluginsDir }
    }

    try {
      await ensurePluginsDirectory()
    } catch (error) {
      console.error(error)
    }

    try {
      const ok = await openDirectory(pluginsDir)
      return { ok, path: pluginsDir }
    } catch (error) {
      console.error(error)
      return { ok: false, path: pluginsDir }
    }
  })
}
