import { app, ipcMain } from 'electron'
import path from 'path'
import { pathToFileURL } from 'url'
import { existsSync } from 'fs'
import asyncFs from 'fs/promises'

import { IpcChannels } from '../constants'
import { isFreeTubeUrl } from './utils'
import { openDirectory } from './plugins'

const THEME_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const THEME_FILE_SUFFIX = '.theme.css'
const MAX_THEME_SOURCE_BYTES = 2 * 1024 * 1024
const THEME_SCHEMES = new Set(['dark', 'light', 'system'])
const BACKGROUND_PATTERN = /^#(?:[0-9A-Fa-f]{3,4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/

const THEMES_README = `FreeTube custom themes
======================

Place each theme in this folder, then enable it in Settings > Theme.

Custom themes overlay the built-in Base Theme, Main Color and Secondary Color.
You can enable several at once. They are applied from top to bottom in Settings:
later themes overlay earlier ones. Use a full theme first, then smaller ones (fonts, icons, corners).

Folder theme
------------
my-theme/
  manifest.json
  theme.css
  index.js     (optional)
  fonts/       (optional assets referenced from CSS)

manifest.json:
{
  "name": "My Theme",
  "version": "1.0.0",
  "author": "You",
  "description": "What it changes",
  "css": "theme.css",
  "main": "index.js",
  "scheme": "dark",
  "background": "#212121"
}

"scheme" is dark, light or system and controls the window chrome.
"background" is used as the window color while the app loads.

theme.css can override any FreeTube CSS variable, for example:

  body.customThemes {
    --bg-color: #0b1c24;
    --primary-color: #2ec4b6;
    --accent-color-rgb: 91 192 235;
  }

Relative urls in CSS (fonts, images) are resolved from the theme folder.

index.js is optional CommonJS. FreeTube is passed in as an argument:

  module.exports = class MyTheme {
    start() {
      this.removeCss = FreeTube.injectCSS('.example { letter-spacing: 0.02em }')
    }

    stop() {
      this.removeCss?.()
    }
  }

Single-file theme
-----------------
my-theme.theme.css with a header:

  /**
   * @name My Theme
   * @author You
   * @description What it changes
   * @version 1.0.0
   * @scheme dark
   * @background #212121
   */

Only install themes you trust. A theme with JavaScript runs as part of the app.
`

/**
 * @returns {string}
 */
export function getThemesDirectory() {
  return path.join(app.getPath('userData'), 'themes')
}

/**
 * @returns {string}
 */
function getBundledExampleThemesDirectory() {
  if (process.env.NODE_ENV === 'development') {
    return path.join(__dirname, '../../static/example-themes')
  }

  const fromResources = path.join(process.resourcesPath, 'example-themes')
  if (existsSync(fromResources)) {
    return fromResources
  }

  return path.join(__dirname, 'static/example-themes')
}

/**
 * @param {string} themeId
 * @returns {boolean}
 */
function isValidThemeId(themeId) {
  return typeof themeId === 'string' && THEME_ID_PATTERN.test(themeId)
}

/**
 * @param {string} baseDir
 * @param {string} themeId
 * @param {string[]} parts
 * @returns {string}
 */
function resolveInside(baseDir, themeId, ...parts) {
  if (!isValidThemeId(themeId)) {
    throw new Error('Invalid theme id')
  }

  const resolvedBase = path.resolve(baseDir)
  const resolved = path.resolve(resolvedBase, themeId, ...parts)
  const relative = path.relative(resolvedBase, resolved)

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid theme path')
  }

  return resolved
}

/**
 * @param {unknown} value
 * @param {number} max
 * @returns {string}
 */
function clampString(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

/**
 * @param {unknown} value
 * @returns {'dark' | 'light' | 'system' | ''}
 */
function sanitizeScheme(value) {
  return THEME_SCHEMES.has(value) ? value : ''
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function sanitizeBackground(value) {
  return typeof value === 'string' && BACKGROUND_PATTERN.test(value) ? value : ''
}

/**
 * @param {object} manifest
 * @param {string} folderName
 * @returns {object}
 */
function themeMetaFromManifest(manifest, folderName) {
  return {
    name: clampString(manifest.name, 120) || folderName,
    author: clampString(manifest.author, 80),
    version: clampString(manifest.version, 32),
    description: clampString(manifest.description, 400),
    scheme: sanitizeScheme(manifest.scheme),
    background: sanitizeBackground(manifest.background)
  }
}

/**
 * @param {string} source
 * @returns {{ name?: string, author?: string, description?: string, version?: string, scheme?: string, background?: string }}
 */
function parseThemeHeader(source) {
  const headerMatch = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source)
  if (!headerMatch) {
    return {}
  }

  /** @type {{ name?: string, author?: string, description?: string, version?: string, scheme?: string, background?: string }} */
  const meta = {}
  const linePattern = /^[\s*]*@(\w+)\s+(.+)$/gm
  let match = linePattern.exec(headerMatch[1])

  while (match !== null) {
    const key = match[1]
    const value = match[2].trim()

    if (key === 'name' || key === 'author' || key === 'description' || key === 'version') {
      meta[key] = value
    } else if (key === 'scheme') {
      meta.scheme = sanitizeScheme(value)
    } else if (key === 'background') {
      meta.background = sanitizeBackground(value)
    }

    match = linePattern.exec(headerMatch[1])
  }

  return meta
}

/**
 * @param {string} filePath
 * @returns {Promise<string>}
 */
async function readTextFileCapped(filePath) {
  const stats = await asyncFs.stat(filePath)
  if (stats.size > MAX_THEME_SOURCE_BYTES) {
    throw new Error('Theme file is too large')
  }

  return await asyncFs.readFile(filePath, 'utf8')
}

/**
 * @param {string} source
 * @param {string} destination
 * @returns {Promise<void>}
 */
async function copyThemeDirectory(source, destination) {
  await asyncFs.mkdir(destination, { recursive: true })
  const entries = await asyncFs.readdir(source, { withFileTypes: true })

  for (const entry of entries) {
    const from = path.join(source, entry.name)
    const to = path.join(destination, entry.name)

    if (entry.isDirectory()) {
      await copyThemeDirectory(from, to)
    } else {
      await asyncFs.writeFile(to, await asyncFs.readFile(from))
    }
  }
}

/**
 * Rewrites relative url(...) values so fonts and images load from the theme folder.
 * @param {string} css
 * @param {string} themeDir
 * @returns {string}
 */
function rewriteCssUrls(css, themeDir) {
  return css.replaceAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, _quote, rawUrl) => {
    const url = rawUrl.trim()
    if (url.length === 0 || /^(data:|https?:|file:|\/\/|#)/i.test(url)) {
      return match
    }

    try {
      const resolved = path.resolve(themeDir, url)
      const relative = path.relative(path.resolve(themeDir), resolved)
      if (relative.startsWith('..') || path.isAbsolute(relative)) {
        return match
      }

      return `url(${JSON.stringify(pathToFileURL(resolved).href)})`
    } catch {
      return match
    }
  })
}

/**
 * Creates the themes directory, writes a README, and copies bundled examples
 * that are not already present.
 * @returns {Promise<void>}
 */
export async function ensureThemesDirectory() {
  const themesDir = getThemesDirectory()
  await asyncFs.mkdir(themesDir, { recursive: true })

  const readmePath = path.join(themesDir, 'README.txt')
  if (!existsSync(readmePath)) {
    await asyncFs.writeFile(readmePath, THEMES_README)
  }

  const bundledDir = getBundledExampleThemesDirectory()
  if (!existsSync(bundledDir)) {
    return
  }

  const examples = await asyncFs.readdir(bundledDir, { withFileTypes: true })
  for (const entry of examples) {
    if (!entry.isDirectory() || !isValidThemeId(entry.name)) {
      continue
    }

    const destination = path.join(themesDir, entry.name)
    if (existsSync(destination)) {
      continue
    }

    try {
      await copyThemeDirectory(path.join(bundledDir, entry.name), destination)
    } catch (error) {
      console.error(error)
    }
  }
}

/**
 * @returns {Promise<object[]>}
 */
export async function listThemes() {
  try {
    await ensureThemesDirectory()
  } catch (error) {
    console.error(error)
  }

  const themesDir = getThemesDirectory()
  const entries = await asyncFs.readdir(themesDir, { withFileTypes: true })
  const themes = []

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const theme = await readDirectoryTheme(themesDir, entry.name)
      if (theme) {
        themes.push(theme)
      }
      continue
    }

    if (entry.isFile() && entry.name.endsWith(THEME_FILE_SUFFIX)) {
      const theme = await readFileTheme(themesDir, entry.name)
      if (theme) {
        themes.push(theme)
      }
    }
  }

  themes.sort((a, b) => a.name.localeCompare(b.name))
  return themes
}

/**
 * @param {string} themesDir
 * @param {string} folderName
 * @returns {Promise<object | null>}
 */
async function readDirectoryTheme(themesDir, folderName) {
  if (!isValidThemeId(folderName)) {
    return null
  }

  const folderPath = path.join(themesDir, folderName)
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
        scheme: '',
        background: '',
        error: 'Invalid manifest.json'
      }
    }
  }

  const cssFile = typeof manifest.css === 'string' && manifest.css.length > 0
    ? manifest.css
    : (existsSync(path.join(folderPath, 'theme.css'))
        ? 'theme.css'
        : (existsSync(path.join(folderPath, 'styles.css')) ? 'styles.css' : ''))

  const mainFile = typeof manifest.main === 'string' && manifest.main.length > 0
    ? manifest.main
    : (existsSync(path.join(folderPath, 'index.js')) ? 'index.js' : '')

  try {
    if (cssFile) {
      resolveInside(themesDir, folderName, cssFile)
    }
    if (mainFile) {
      resolveInside(themesDir, folderName, mainFile)
    }
  } catch {
    return {
      id: folderName,
      kind: 'directory',
      name: folderName,
      author: '',
      version: '',
      description: '',
      scheme: '',
      background: '',
      error: 'Invalid theme file path'
    }
  }

  const meta = themeMetaFromManifest(manifest, folderName)

  if (cssFile && !existsSync(path.join(folderPath, cssFile))) {
    return {
      id: folderName,
      kind: 'directory',
      ...meta,
      error: `Missing ${cssFile}`
    }
  }

  if (mainFile && !existsSync(path.join(folderPath, mainFile))) {
    return {
      id: folderName,
      kind: 'directory',
      ...meta,
      error: `Missing ${mainFile}`
    }
  }

  if (!cssFile && !mainFile) {
    return {
      id: folderName,
      kind: 'directory',
      ...meta,
      error: 'Missing theme.css or index.js'
    }
  }

  return {
    id: folderName,
    kind: 'directory',
    ...meta,
    css: cssFile || undefined,
    main: mainFile || undefined
  }
}

/**
 * @param {string} themesDir
 * @param {string} fileName
 * @returns {Promise<object | null>}
 */
async function readFileTheme(themesDir, fileName) {
  const themeId = fileName.slice(0, -THEME_FILE_SUFFIX.length)
  if (!isValidThemeId(themeId)) {
    return null
  }

  try {
    const source = await readTextFileCapped(path.join(themesDir, fileName))
    const header = parseThemeHeader(source)

    return {
      id: themeId,
      kind: 'file',
      name: header.name || themeId,
      author: header.author || '',
      version: header.version || '',
      description: header.description || '',
      scheme: header.scheme || '',
      background: header.background || '',
      css: fileName
    }
  } catch (error) {
    return {
      id: themeId,
      kind: 'file',
      name: themeId,
      author: '',
      version: '',
      description: '',
      scheme: '',
      background: '',
      error: error instanceof Error ? error.message : 'Failed to read theme'
    }
  }
}

/**
 * @param {object} listing
 * @returns {object}
 */
function listingToManifest(listing) {
  return {
    id: listing.id,
    name: listing.name,
    author: listing.author,
    version: listing.version,
    description: listing.description,
    scheme: listing.scheme,
    background: listing.background
  }
}

/**
 * @param {string} themeId
 * @returns {Promise<{ id: string, manifest: object, source: string | null, css: string | null } | { error: string }>}
 */
export async function getThemeCode(themeId) {
  if (!isValidThemeId(themeId)) {
    return { error: 'Invalid theme id' }
  }

  const themesDir = getThemesDirectory()
  const directoryPath = path.join(themesDir, themeId)
  const filePath = path.join(themesDir, `${themeId}${THEME_FILE_SUFFIX}`)

  try {
    if (existsSync(directoryPath)) {
      const listing = await readDirectoryTheme(themesDir, themeId)
      if (!listing || listing.error) {
        return { error: listing?.error || 'Theme not found' }
      }

      const css = listing.css
        ? rewriteCssUrls(await readTextFileCapped(path.join(directoryPath, listing.css)), directoryPath)
        : null
      const source = listing.main
        ? await readTextFileCapped(path.join(directoryPath, listing.main))
        : null

      return {
        id: themeId,
        manifest: listingToManifest(listing),
        source,
        css
      }
    }

    if (existsSync(filePath)) {
      const listing = await readFileTheme(themesDir, `${themeId}${THEME_FILE_SUFFIX}`)
      if (!listing || listing.error) {
        return { error: listing?.error || 'Theme not found' }
      }

      return {
        id: themeId,
        manifest: listingToManifest(listing),
        source: null,
        css: rewriteCssUrls(await readTextFileCapped(filePath), themesDir)
      }
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Failed to load theme' }
  }

  return { error: 'Theme not found' }
}

/**
 * @param {import('electron').IpcMainInvokeEvent} event
 * @returns {boolean}
 */
function isTrustedFrame(event) {
  return isFreeTubeUrl(event.senderFrame.url)
}

export function registerThemeIpcHandlers() {
  ipcMain.handle(IpcChannels.GET_THEMES, async (event) => {
    if (!isTrustedFrame(event)) {
      return []
    }

    try {
      return await listThemes()
    } catch (error) {
      console.error(error)
      return []
    }
  })

  ipcMain.handle(IpcChannels.GET_THEME_CODE, async (event, themeId) => {
    if (!isTrustedFrame(event)) {
      return { error: 'Unauthorized' }
    }

    return await getThemeCode(themeId)
  })

  ipcMain.handle(IpcChannels.GET_THEMES_DIRECTORY, async (event) => {
    if (!isTrustedFrame(event)) {
      return ''
    }

    try {
      await ensureThemesDirectory()
    } catch (error) {
      console.error(error)
    }

    return getThemesDirectory()
  })

  ipcMain.handle(IpcChannels.OPEN_THEMES_FOLDER, async (event) => {
    const themesDir = getThemesDirectory()

    if (!isTrustedFrame(event)) {
      return { ok: false, path: themesDir }
    }

    try {
      await ensureThemesDirectory()
    } catch (error) {
      console.error(error)
    }

    try {
      const ok = await openDirectory(themesDir)
      return { ok, path: themesDir }
    } catch (error) {
      console.error(error)
      return { ok: false, path: themesDir }
    }
  })
}
