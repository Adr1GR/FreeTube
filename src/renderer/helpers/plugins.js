import store from '../store/index'
import i18n from '../i18n/index'
import { deepCopy, showToast } from './utils'
import { insertPluginStyle, placeThemeStylesLast } from './userStyles'

/** @type {Map<string, Set<{ pluginId: string, handler: (payload?: unknown) => void }>>} */
const eventListeners = new Map()

/** @type {Map<string, { api: ReturnType<typeof createPluginApi>, instance: object }>} */
const loadedPlugins = new Map()

/** @type {Map<string, string>} */
const pluginErrors = new Map()

/** @type {Map<string, { pluginId: string, api: unknown }>} */
const providedServices = new Map()

/**
 * @param {string} eventName
 * @param {unknown} payload
 * @param {string} [pluginId]
 */
export function emitPluginEvent(eventName, payload, pluginId) {
  const listeners = eventListeners.get(eventName)
  if (!listeners) {
    return
  }

  for (const { pluginId: listenerId, handler } of listeners) {
    if (pluginId && listenerId !== pluginId) {
      continue
    }

    try {
      handler(payload)
    } catch (error) {
      console.error(`[plugin:${listenerId}] handler for '${eventName}' failed`, error)
    }
  }
}

/**
 * @returns {string[]}
 */
function getEnabledPluginIds() {
  try {
    const parsed = JSON.parse(store.getters.getEnabledPlugins || '[]')
    return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : []
  } catch {
    return []
  }
}

/**
 * @param {string} pluginId
 * @param {object} manifest
 */
function createPluginApi(pluginId, manifest) {
  const cleanups = []

  /**
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void}
   */
  function on(eventName, handler) {
    if (typeof eventName !== 'string' || typeof handler !== 'function') {
      return () => {}
    }

    let listeners = eventListeners.get(eventName)
    if (!listeners) {
      listeners = new Set()
      eventListeners.set(eventName, listeners)
    }

    const entry = { pluginId, handler }
    listeners.add(entry)

    const unsubscribe = () => {
      listeners.delete(entry)
    }

    cleanups.push(unsubscribe)
    return unsubscribe
  }

  /**
   * @param {string} eventName
   * @param {Function} handler
   */
  function off(eventName, handler) {
    const listeners = eventListeners.get(eventName)
    if (!listeners) {
      return
    }

    for (const entry of listeners) {
      if (entry.pluginId === pluginId && entry.handler === handler) {
        listeners.delete(entry)
      }
    }
  }

  return {
    id: pluginId,
    manifest,
    on,
    off,
    /**
     * @param {string} css
     * @returns {() => void}
     */
    injectCSS(css) {
      if (typeof css !== 'string' || css.length === 0) {
        return () => {}
      }

      const style = document.createElement('style')
      style.dataset.ftPlugin = pluginId
      style.textContent = css
      insertPluginStyle(style)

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
      console.warn(`[plugin:${pluginId}]`, ...args)
    },
    provide(name, api) {
      if (typeof name !== 'string' || name.length === 0 || name.length > 64 || api == null) {
        return () => {}
      }

      providedServices.set(name, { pluginId, api })

      const unprovide = () => {
        const current = providedServices.get(name)
        if (current?.pluginId === pluginId) {
          providedServices.delete(name)
        }
      }

      cleanups.push(unprovide)
      return unprovide
    },
    getService(name) {
      if (typeof name !== 'string') {
        return null
      }

      return providedServices.get(name)?.api ?? null
    },
    plugins: {
      get(id) {
        return loadedPlugins.get(id)?.instance ?? null
      },
      isRunning(id) {
        return loadedPlugins.has(id)
      }
    },
    storage: {
      get: () => window.ftElectron.getPluginStorage(pluginId),
      /**
       * @param {object} value
       */
      set: (value) => window.ftElectron.setPluginStorage(pluginId, value)
    },
    data: {
      getSubscriptions() {
        const profiles = store.getters.getProfileList
        return deepCopy(profiles[0]?.subscriptions ?? [])
      },
      getProfiles() {
        return deepCopy(store.getters.getProfileList)
      },
      getPlaylists() {
        return deepCopy(store.getters.getAllPlaylists)
      },
      getHistory() {
        return deepCopy(store.getters.getHistoryCacheSorted)
      },
      getSettings() {
        const settings = deepCopy(store.state.settings)
        delete settings.settingsPassword
        return settings
      }
    },
    http: {
      /**
       * @param {string | URL} url
       * @param {RequestInit} [options]
       */
      fetch(url, options) {
        return fetch(url, options)
      }
    },
    _cleanup() {
      while (cleanups.length > 0) {
        const cleanup = cleanups.pop()
        try {
          cleanup()
        } catch (error) {
          console.error(`[plugin:${pluginId}] cleanup failed`, error)
        }
      }

      document.querySelectorAll(`[data-ft-plugin="${pluginId}"]`).forEach((node) => {
        node.remove()
      })
    }
  }
}

/**
 * @param {string} source
 * @param {object} api
 */
function evaluatePluginSource(source, api) {
  const module = { exports: {} }
  // User plugins are loaded on purpose from the local plugins folder.
  // eslint-disable-next-line no-new-func -- plugin runtime
  const factory = new Function('module', 'exports', 'FreeTube', `"use strict";\n${source}`)
  factory(module, module.exports, api)
  return module.exports
}

/**
 * @param {string} pluginId
 * @returns {string | null}
 */
export function getPluginRuntimeError(pluginId) {
  return pluginErrors.get(pluginId) ?? null
}

/**
 * @param {string} pluginId
 * @returns {boolean}
 */
export function isPluginRunning(pluginId) {
  return loadedPlugins.has(pluginId)
}

/**
 * @param {string} pluginId
 */
export async function stopPlugin(pluginId) {
  const loaded = loadedPlugins.get(pluginId)
  if (!loaded) {
    return
  }

  loadedPlugins.delete(pluginId)

  try {
    if (typeof loaded.instance.stop === 'function') {
      await loaded.instance.stop()
    }
  } catch (error) {
    console.error(`[plugin:${pluginId}] stop() failed`, error)
  }

  loaded.api._cleanup()
  revokeServices(pluginId)
  emitPluginEvent('plugin-stopped', { id: pluginId })
}

/**
 * @param {string} pluginId
 */
function revokeServices(pluginId) {
  for (const [name, entry] of providedServices) {
    if (entry.pluginId === pluginId) {
      providedServices.delete(name)
    }
  }
}

/**
 * @param {string} pluginId
 */
export async function startPlugin(pluginId) {
  if (!process.env.IS_ELECTRON) {
    return
  }

  await stopPlugin(pluginId)
  pluginErrors.delete(pluginId)

  const payload = await window.ftElectron.getPluginCode(pluginId)
  if (!payload || payload.error) {
    const message = payload?.error || 'Failed to load plugin'
    pluginErrors.set(pluginId, message)
    throw new Error(message)
  }

  const api = createPluginApi(pluginId, payload.manifest)

  if (typeof payload.css === 'string' && payload.css.length > 0) {
    api.injectCSS(payload.css)
  }

  let exported
  try {
    exported = evaluatePluginSource(payload.source, api)
  } catch (error) {
    api._cleanup()
    const message = error instanceof Error ? error.message : 'Plugin evaluation failed'
    pluginErrors.set(pluginId, message)
    throw error
  }

  const instance = typeof exported === 'function'
    ? new exported() // eslint-disable-line new-cap
    : (exported ?? {})

  loadedPlugins.set(pluginId, { api, instance })

  try {
    if (typeof instance.start === 'function') {
      await instance.start()
    }
  } catch (error) {
    loadedPlugins.delete(pluginId)
    try {
      if (typeof instance.stop === 'function') {
        await instance.stop()
      }
    } catch { }

    api._cleanup()
    const message = error instanceof Error ? error.message : 'Plugin start() failed'
    pluginErrors.set(pluginId, message)
    throw error
  }

  emitPluginEvent('plugin-started', { id: pluginId })
  placeThemeStylesLast()
}

export async function startEnabledPlugins() {
  if (!process.env.IS_ELECTRON) {
    return
  }

  let plugins = []
  try {
    plugins = await window.ftElectron.getPlugins()
  } catch (error) {
    console.error(error)
  }

  const byId = new Map(plugins.map((plugin) => [plugin.id, plugin]))
  const enabled = new Set(getEnabledPluginIds())

  for (const pluginId of [...enabled]) {
    for (const depId of byId.get(pluginId)?.depends || []) {
      const dep = byId.get(depId)
      if (dep && !dep.error) {
        enabled.add(depId)
      }
    }
  }

  const ordered = sortPluginsByDepends([...enabled], (id) => byId.get(id)?.depends || [])
  await store.dispatch('updateEnabledPlugins', JSON.stringify(ordered.filter((id) => enabled.has(id))))

  for (const pluginId of ordered) {
    try {
      await startPlugin(pluginId)
    } catch (error) {
      console.error(`[plugin:${pluginId}] failed to start`, error)
      showToast(i18n.global.t('Settings.Plugin Settings.Plugin failed to start', { plugin: pluginId }))
    }
  }

  placeThemeStylesLast()
  emitPluginEvent('ready')
}

/**
 * @param {string[]} pluginIds
 * @param {(id: string) => string[]} getDepends
 * @returns {string[]}
 */
function sortPluginsByDepends(pluginIds, getDepends) {
  const remaining = new Set(pluginIds)
  const ordered = []

  while (remaining.size > 0) {
    let progressed = false

    for (const id of [...remaining]) {
      const unmet = (getDepends(id) || []).filter((depId) => remaining.has(depId))
      if (unmet.length === 0) {
        ordered.push(id)
        remaining.delete(id)
        progressed = true
      }
    }

    if (!progressed) {
      ordered.push(...remaining)
      remaining.clear()
    }
  }

  return ordered
}

/**
 * @param {import('vue-router').RouteLocationNormalizedLoaded} route
 */
export function notifyPluginRouteChange(route) {
  emitPluginEvent('route-change', {
    path: route.path,
    name: route.name,
    params: { ...route.params },
    query: { ...route.query }
  })
}

/**
 * @param {string} pluginId
 * @param {boolean} open
 * @param {HTMLElement | null} [root]
 */
export function notifyPluginSettingsPanel(pluginId, open, root = null) {
  emitPluginEvent('settings-panel', {
    pluginId,
    open: Boolean(open),
    root: open ? root : null
  })
}

/**
 * @param {string} pluginId
 * @param {object} settings
 */
export function notifyPluginSettingsChange(pluginId, settings) {
  const loaded = loadedPlugins.get(pluginId)
  if (!loaded) {
    return
  }

  emitPluginEvent('settings-change', settings, pluginId)

  try {
    if (typeof loaded.instance.onSettingsChange === 'function') {
      loaded.instance.onSettingsChange(settings)
    }
  } catch (error) {
    console.error(`[plugin:${pluginId}] onSettingsChange() failed`, error)
  }
}

/**
 * @param {string} pluginId
 * @param {object} patch
 * @returns {Promise<object>}
 */
export async function updatePluginSettings(pluginId, patch) {
  const current = await window.ftElectron.getPluginStorage(pluginId)
  const next = {
    ...(current !== null && typeof current === 'object' && !Array.isArray(current) ? current : {}),
    ...patch
  }

  await window.ftElectron.setPluginStorage(pluginId, next)
  notifyPluginSettingsChange(pluginId, next)
  return next
}
