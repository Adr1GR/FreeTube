import store from '../store/index'
import i18n from '../i18n/index'
import { showToast } from './utils'
import { emitPluginEvent } from './plugins'
import { insertThemeStyle, placeThemeStylesLast, watchThemeStyleOrder } from './userStyles'

/** @type {Map<string, { api: ReturnType<typeof createThemeApi>, instance: object }>} */
const loadedThemes = new Map()

/** @type {Map<string, string>} */
const themeErrors = new Map()

/**
 * @param {unknown} raw
 * @returns {string[]}
 */
function parseEnabledThemeIds(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

/**
 * Makes `body` / `:root` / `html` rules overlay the built-in theme classes.
 * @param {string} css
 * @returns {string}
 */
function boostThemeCss(css) {
  return css
    .replaceAll(/(^|[\s,{])body(?!\.customThemes)(\s*\{)/g, '$1body.customThemes, body$2')
    .replaceAll(/(^|[\s,{]):root(\s*\{)/g, '$1body.customThemes, :root$2')
    .replaceAll(/(^|[\s,{])html(\s*\{)/g, '$1body.customThemes, html$2')
}

/**
 * @param {string} themeId
 * @param {object} manifest
 */
function createThemeApi(themeId, manifest) {
  const cleanups = []

  return {
    id: themeId,
    manifest,
    /**
     * @param {string} css
     * @returns {() => void}
     */
    injectCSS(css) {
      if (typeof css !== 'string' || css.length === 0) {
        return () => {}
      }

      const style = document.createElement('style')
      style.dataset.ftTheme = themeId
      style.textContent = boostThemeCss(css)
      insertThemeStyle(style)

      const remove = () => {
        style.remove()
      }

      cleanups.push(remove)
      return remove
    },
    /**
     * @param {string} message
     */
    toast(message) {
      if (typeof message === 'string' && message.length > 0) {
        showToast(message)
      }
    },
    log(...args) {
      console.warn(`[theme:${themeId}]`, ...args)
    },
    _cleanup() {
      while (cleanups.length > 0) {
        const cleanup = cleanups.pop()
        try {
          cleanup()
        } catch (error) {
          console.error(`[theme:${themeId}] cleanup failed`, error)
        }
      }

      document.querySelectorAll(`[data-ft-theme="${themeId}"]`).forEach((node) => {
        node.remove()
      })
    }
  }
}

/**
 * @param {string} source
 * @param {object} api
 */
function evaluateThemeSource(source, api) {
  const module = { exports: {} }
  // User themes are loaded on purpose from the local themes folder.
  // eslint-disable-next-line no-new-func -- theme runtime
  const factory = new Function('module', 'exports', 'FreeTube', `"use strict";\n${source}`)
  factory(module, module.exports, api)
  return module.exports
}

/**
 * @param {string} themeId
 * @returns {string | null}
 */
export function getThemeRuntimeError(themeId) {
  return themeErrors.get(themeId) ?? null
}

/**
 * @param {string} themeId
 */
export async function stopTheme(themeId) {
  const loaded = loadedThemes.get(themeId)
  if (!loaded) {
    return
  }

  loadedThemes.delete(themeId)

  try {
    if (typeof loaded.instance.stop === 'function') {
      await loaded.instance.stop()
    }
  } catch (error) {
    console.error(`[theme:${themeId}] stop() failed`, error)
  }

  loaded.api._cleanup()
}

export async function stopAllCustomThemes() {
  for (const themeId of [...loadedThemes.keys()]) {
    await stopTheme(themeId)
  }
}

/**
 * @param {string} themeId
 */
export async function startTheme(themeId) {
  if (!process.env.IS_ELECTRON) {
    return
  }

  await stopTheme(themeId)
  themeErrors.delete(themeId)

  const payload = await window.ftElectron.getThemeCode(themeId)
  if (!payload || payload.error) {
    const message = payload?.error || 'Failed to load theme'
    themeErrors.set(themeId, message)
    throw new Error(message)
  }

  const api = createThemeApi(themeId, payload.manifest)

  if (typeof payload.css === 'string' && payload.css.length > 0) {
    api.injectCSS(payload.css)
  }

  if (typeof payload.source !== 'string' || payload.source.length === 0) {
    loadedThemes.set(themeId, { api, instance: {} })
    return
  }

  let exported
  try {
    exported = evaluateThemeSource(payload.source, api)
  } catch (error) {
    api._cleanup()
    const message = error instanceof Error ? error.message : 'Theme evaluation failed'
    themeErrors.set(themeId, message)
    throw error
  }

  const instance = typeof exported === 'function'
    ? new exported() // eslint-disable-line new-cap
    : (exported ?? {})

  loadedThemes.set(themeId, { api, instance })

  try {
    if (typeof instance.start === 'function') {
      await instance.start()
    }
  } catch (error) {
    loadedThemes.delete(themeId)
    try {
      if (typeof instance.stop === 'function') {
        await instance.stop()
      }
    } catch { }

    api._cleanup()
    const message = error instanceof Error ? error.message : 'Theme start() failed'
    themeErrors.set(themeId, message)
    throw error
  }
}

/** @type {Promise<void> | null} */
let applyThemesChain = null

async function applyCustomThemesNow() {
  if (!process.env.IS_ELECTRON) {
    return
  }

  await stopAllCustomThemes()

  for (const themeId of parseEnabledThemeIds(store.getters.getEnabledCustomThemes)) {
    try {
      await startTheme(themeId)
    } catch (error) {
      console.error(`[theme:${themeId}] failed to start`, error)
      showToast(i18n.global.t('Settings.Theme Settings.Theme failed to start', { theme: themeId }))
    }
  }

  watchThemeStyleOrder()
  placeThemeStylesLast()
  emitPluginEvent('themes-ready')
}

export async function applyCustomThemes() {
  if (!process.env.IS_ELECTRON) {
    return
  }

  const previous = applyThemesChain ?? Promise.resolve()
  const next = previous.then(applyCustomThemesNow, applyCustomThemesNow)
  applyThemesChain = next
  await next
}
