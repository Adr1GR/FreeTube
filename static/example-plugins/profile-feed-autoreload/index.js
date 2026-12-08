const DEFAULT_COOLDOWN_S = 180
const WINDOW_MS = 15 * 60 * 1000
const MAX_IN_WINDOW = 3

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function clampDelaySeconds(value) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) {
    return DEFAULT_COOLDOWN_S
  }
  return Math.min(3600, Math.max(0, parsed))
}

function isSubscriptionsRoute(route) {
  const ui = pluginUi()
  if (ui?.page?.().name === 'subscriptions' || ui?.dom?.get('subscriptions.page')) {
    return true
  }

  if (!route) {
    const path = window.location.hash.replace(/^#/, '') || '/'
    return path === '/' || path === '/subscriptions' || path.startsWith('/subscriptions/')
  }

  return route.name === 'subscriptions' ||
    route.name === 'default' ||
    route.path === '/' ||
    route.path === '/subscriptions' ||
    route.path.startsWith('/subscriptions/')
}

function refreshButton() {
  const tagged = pluginUi()?.dom?.get('subscriptions.refreshButton')
  const fallback = document.querySelector('.floatingRefreshSection button.iconButton, .floatingRefreshSection button')
  const el = tagged || fallback
  if (!el) {
    return null
  }

  if (el.matches?.('button')) {
    return el
  }

  return el.querySelector('button.iconButton, button') || null
}

function isRefreshDisabled(button) {
  if (!button) {
    return true
  }

  return button.getAttribute('aria-disabled') === 'true' ||
    button.classList.contains('disabled') ||
    Boolean(button.disabled)
}

function clickRefresh(button) {
  if (typeof button.click === 'function') {
    button.click()
    return
  }

  button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }))
}

function formatWait(ms) {
  if (ms < 60000) {
    const seconds = Math.max(1, Math.ceil(ms / 1000))
    return seconds === 1 ? '1 second' : `${seconds} seconds`
  }
  const minutes = Math.max(1, Math.ceil(ms / 60000))
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
}

module.exports = class ProfileFeedAutoReload {
  start() {
    this.pending = false
    this.timer = null
    this.reloadTimes = []
    this.reloadDelayMs = DEFAULT_COOLDOWN_S * 1000
    this.lastSkipToastAt = 0
    this.lastProfileId = document.querySelector('[data-profile-id][aria-selected="true"]')?.dataset.profileId || null

    this.loadState()
    this.watchDom()
    this.attachProfileUi()

    this.offSettings = FreeTube.on('settings-change', (settings) => {
      this.onSettingsChange(settings)
    })

    this.offRoute = FreeTube.on('route-change', (route) => {
      if (this.pending && isSubscriptionsRoute(route)) {
        this.scheduleReload()
      }
    })

    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.watchDom()
        this.attachProfileUi()
      }
    })

    FreeTube.log('Profile Feed AutoReload started')
  }

  stop() {
    this.clearTimer()
    this.offProfileChange?.()
    this.offRoute?.()
    this.offPluginStarted?.()
    this.offSettings?.()
    this.unwatchDom?.()
  }

  attachProfileUi() {
    this.offProfileChange?.()
    const ui = pluginUi()
    if (typeof ui?.onProfileChange !== 'function') {
      return
    }

    if (ui.page?.().profileId) {
      this.lastProfileId = ui.page().profileId
    }

    this.offProfileChange = ui.onProfileChange(({ profileId }) => {
      if (!profileId || profileId === this.lastProfileId) {
        return
      }

      this.lastProfileId = profileId

      const limit = this.getRateLimit()
      if (!limit.ok) {
        this.pending = false
        this.notifySkipped(limit.waitMs)
        return
      }

      this.pending = true
      this.scheduleReload()
    })
  }

  watchDom() {
    this.unwatchDom?.()
    this.unwatchDom = pluginUi()?.dom?.onChange?.(() => {
      if (this.pending && isSubscriptionsRoute() && !this.timer) {
        this.scheduleReload()
      }
    })
  }

  onSettingsChange(settings) {
    this.reloadDelayMs = clampDelaySeconds(settings?.reloadDelaySeconds) * 1000
  }

  async loadState() {
    try {
      const data = await FreeTube.storage.get()
      const times = Array.isArray(data?.reloadTimes) ? data.reloadTimes : []
      const now = Date.now()
      this.reloadTimes = times.filter((time) => typeof time === 'number' && now - time < WINDOW_MS)
      this.reloadDelayMs = clampDelaySeconds(data?.reloadDelaySeconds) * 1000
    } catch (error) {
      FreeTube.log('Could not load rate-limit state', error)
    }
  }

  async saveState() {
    try {
      const current = await FreeTube.storage.get().catch(() => ({}))
      const stored = current && typeof current === 'object' && !Array.isArray(current) ? current : {}
      await FreeTube.storage.set({
        ...stored,
        reloadTimes: this.reloadTimes
      })
    } catch (error) {
      FreeTube.log('Could not save rate-limit state', error)
    }
  }

  getRateLimit() {
    const now = Date.now()
    this.reloadTimes = this.reloadTimes.filter((time) => now - time < WINDOW_MS)

    const cooldownMs = this.reloadDelayMs
    const last = this.reloadTimes[this.reloadTimes.length - 1]
    if (cooldownMs > 0 && last && now - last < cooldownMs) {
      return { ok: false, waitMs: cooldownMs - (now - last) }
    }

    if (this.reloadTimes.length >= MAX_IN_WINDOW) {
      return { ok: false, waitMs: WINDOW_MS - (now - this.reloadTimes[0]) }
    }

    return { ok: true, waitMs: 0 }
  }

  recordReload() {
    this.reloadTimes.push(Date.now())
    this.saveState()
  }

  notifySkipped(waitMs) {
    FreeTube.log(`Skipped auto-reload, next one in ${formatWait(waitMs)}`)

    const now = Date.now()
    if (now - this.lastSkipToastAt < 8000) {
      return
    }

    this.lastSkipToastAt = now
    FreeTube.toast(`Feed auto-reload skipped. Try again in ${formatWait(waitMs)}.`)
  }

  scheduleReload() {
    if (this.timer) {
      return
    }

    let attempts = 0
    const maxAttempts = 80

    const tryReload = () => {
      this.timer = null

      if (!this.pending) {
        return
      }

      const limit = this.getRateLimit()
      if (!limit.ok) {
        this.pending = false
        this.notifySkipped(limit.waitMs)
        return
      }

      if (!isSubscriptionsRoute()) {
        this.retry(tryReload, attempts, maxAttempts)
        attempts += 1
        return
      }

      const button = refreshButton()
      if (button && !isRefreshDisabled(button)) {
        clickRefresh(button)
        this.recordReload()
        this.pending = false
        FreeTube.log('Reloaded subscriptions feed after profile change')
        return
      }

      attempts += 1
      this.retry(tryReload, attempts, maxAttempts)
    }

    this.timer = setTimeout(tryReload, 400)
  }

  retry(tryReload, attempts, maxAttempts) {
    if (attempts < maxAttempts) {
      this.timer = setTimeout(tryReload, 250)
      return
    }

    this.pending = false
    FreeTube.log('Auto-reload gave up waiting for the refresh button')
  }

  clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }
}
