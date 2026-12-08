const GRACE_MS = 5000

const LANGUAGES = [
  {
    id: 'ar',
    label: 'Arabic',
    codes: ['ar'],
    names: ['arabic', 'العربية']
  },
  {
    id: 'bn',
    label: 'Bengali',
    codes: ['bn'],
    names: ['bengali', 'bangla', 'বাংলা']
  },
  {
    id: 'zh',
    label: 'Chinese',
    codes: ['zh', 'zh-cn', 'zh-tw', 'zh-hans', 'zh-hant', 'cmn'],
    names: ['chinese', '中文', '普通话', '國語']
  },
  {
    id: 'cs',
    label: 'Czech',
    codes: ['cs'],
    names: ['czech', 'čeština']
  },
  {
    id: 'da',
    label: 'Danish',
    codes: ['da'],
    names: ['danish', 'dansk']
  },
  {
    id: 'nl',
    label: 'Dutch',
    codes: ['nl'],
    names: ['dutch', 'nederlands']
  },
  {
    id: 'en',
    label: 'English',
    codes: ['en'],
    names: ['english']
  },
  {
    id: 'tl',
    label: 'Filipino',
    codes: ['tl', 'fil'],
    names: ['filipino', 'tagalog']
  },
  {
    id: 'fi',
    label: 'Finnish',
    codes: ['fi'],
    names: ['finnish', 'suomi']
  },
  {
    id: 'fr',
    label: 'French',
    codes: ['fr'],
    names: ['french', 'français']
  },
  {
    id: 'de',
    label: 'German',
    codes: ['de'],
    names: ['german', 'deutsch']
  },
  {
    id: 'el',
    label: 'Greek',
    codes: ['el'],
    names: ['greek', 'ελληνικά']
  },
  {
    id: 'he',
    label: 'Hebrew',
    codes: ['he', 'iw'],
    names: ['hebrew', 'עברית']
  },
  {
    id: 'hi',
    label: 'Hindi',
    codes: ['hi'],
    names: ['hindi', 'हिन्दी']
  },
  {
    id: 'hu',
    label: 'Hungarian',
    codes: ['hu'],
    names: ['hungarian', 'magyar']
  },
  {
    id: 'id',
    label: 'Indonesian',
    codes: ['id'],
    names: ['indonesian', 'indonesia']
  },
  {
    id: 'it',
    label: 'Italian',
    codes: ['it'],
    names: ['italian', 'italiano']
  },
  {
    id: 'ja',
    label: 'Japanese',
    codes: ['ja', 'jp', 'jpn'],
    names: ['japanese', '日本語', 'japonais', 'japonés', 'japanisch']
  },
  {
    id: 'ko',
    label: 'Korean',
    codes: ['ko', 'kor'],
    names: ['korean', '한국어', '한국']
  },
  {
    id: 'ms',
    label: 'Malay',
    codes: ['ms'],
    names: ['malay', 'melayu']
  },
  {
    id: 'no',
    label: 'Norwegian',
    codes: ['no', 'nb', 'nn'],
    names: ['norwegian', 'norsk']
  },
  {
    id: 'fa',
    label: 'Persian',
    codes: ['fa'],
    names: ['persian', 'farsi', 'فارسی']
  },
  {
    id: 'pl',
    label: 'Polish',
    codes: ['pl'],
    names: ['polish', 'polski']
  },
  {
    id: 'pt',
    label: 'Portuguese',
    codes: ['pt', 'pt-br'],
    names: ['portuguese', 'português']
  },
  {
    id: 'ro',
    label: 'Romanian',
    codes: ['ro'],
    names: ['romanian', 'română']
  },
  {
    id: 'ru',
    label: 'Russian',
    codes: ['ru'],
    names: ['russian', 'русский']
  },
  {
    id: 'es',
    label: 'Spanish',
    codes: ['es'],
    names: ['spanish', 'español']
  },
  {
    id: 'sv',
    label: 'Swedish',
    codes: ['sv'],
    names: ['swedish', 'svenska']
  },
  {
    id: 'ta',
    label: 'Tamil',
    codes: ['ta'],
    names: ['tamil', 'தமிழ்']
  },
  {
    id: 'te',
    label: 'Telugu',
    codes: ['te'],
    names: ['telugu', 'తెలుగు']
  },
  {
    id: 'th',
    label: 'Thai',
    codes: ['th'],
    names: ['thai', 'ไทย']
  },
  {
    id: 'tr',
    label: 'Turkish',
    codes: ['tr'],
    names: ['turkish', 'türkçe']
  },
  {
    id: 'uk',
    label: 'Ukrainian',
    codes: ['uk'],
    names: ['ukrainian', 'українська']
  },
  {
    id: 'ur',
    label: 'Urdu',
    codes: ['ur'],
    names: ['urdu', 'اردو']
  },
  {
    id: 'vi',
    label: 'Vietnamese',
    codes: ['vi'],
    names: ['vietnamese', 'tiếng việt']
  }
]

function getLanguage(id) {
  return LANGUAGES.find((language) => language.id === id) ||
    LANGUAGES.find((language) => language.id === 'ja') ||
    LANGUAGES[0]
}

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function isWatchRoute(route) {
  const ui = pluginUi()
  if (ui?.page?.().name === 'watch' || ui?.dom?.get('player.page')) {
    return true
  }

  const path = route?.path || window.location.hash.replace(/^#/, '') || '/'
  return path === '/watch' || path.startsWith('/watch/')
}

function getPlayer() {
  const ui = pluginUi()
  const fromApi = ui?.player?.get?.()
  if (fromApi && typeof fromApi.getTextTracks === 'function') {
    return fromApi
  }

  const container = ui?.player?.getContainer?.() || ui?.dom?.get('player.player') ||
    document.querySelector('.ftVideoPlayer.shaka-video-container') ||
    document.querySelector('.shaka-video-container')

  if (!container) {
    return null
  }

  const overlay = container.ui
  if (overlay && typeof overlay.getControls === 'function') {
    const player = overlay.getControls()?.getPlayer?.()
    if (player && typeof player.getTextTracks === 'function') {
      return player
    }
  }

  const video = ui?.player?.getVideo?.() || ui?.dom?.get('player.video') || container.querySelector('video')
  const videoOverlay = video?.ui
  if (videoOverlay && typeof videoOverlay.getControls === 'function') {
    const player = videoOverlay.getControls()?.getPlayer?.()
    if (player && typeof player.getTextTracks === 'function') {
      return player
    }
  }

  return null
}

function trackScore(track, language) {
  const lang = String(track.language || track.originalLanguage || '').toLowerCase()
  const label = String(track.label || '').toLowerCase()
  const langMatch = language.codes.some((code) => lang === code || lang.startsWith(`${code}-`))
  const nameMatch = language.names.some((name) => label.includes(name.toLowerCase()))

  if (!langMatch && !nameMatch) {
    return -1
  }

  // Auto-translated tracks are not the selected language existing on the video.
  if (label.includes('translat')) {
    return -1
  }

  return label.includes('auto') ? 1 : 2
}

function pickTrack(tracks, language) {
  let best = null
  let bestScore = -1

  for (const track of tracks) {
    const score = trackScore(track, language)
    if (score > bestScore) {
      best = track
      bestScore = score
    }
  }

  return best
}

const LANGUAGE_IDS = new Set(LANGUAGES.map((language) => language.id))
const DEFAULT_LANGUAGES = ['ja']

function normalizeLanguageIds(value) {
  const list = Array.isArray(value)
    ? value
    : (typeof value === 'string' && value.length > 0 ? [value] : DEFAULT_LANGUAGES)
  const unique = []
  const seen = new Set()

  for (const id of list) {
    if (!LANGUAGE_IDS.has(id) || seen.has(id)) {
      continue
    }
    seen.add(id)
    unique.push(id)
  }

  return unique
}

function languageListLabel(languageIds) {
  return languageIds.map((id) => getLanguage(id).label).join(', ')
}

function tracksEqual(left, right) {
  if (!left || !right) {
    return false
  }

  if (left === right) {
    return true
  }

  if (left.id != null && right.id != null && String(left.id) === String(right.id)) {
    return true
  }

  return left.language === right.language && left.label === right.label
}

function pickPreferred(tracks, languageIds) {
  for (const id of languageIds) {
    const language = getLanguage(id)
    const track = pickTrack(tracks, language)
    if (track) {
      return { track, language }
    }
  }

  return null
}

module.exports = class PreferredSubtitles {
  start() {
    this.preferredLanguages = [...DEFAULT_LANGUAGES]
    this.player = null
    this.playerListeners = []
    this.pollTimer = null
    this.graceTimer = null
    this.videoStartedAt = 0
    this.userOverride = false
    this.selecting = false
    this.hiddenBecauseMissing = false

    this.loadState()

    this.offRoute = FreeTube.on('route-change', () => {
      this.resetForNewVideo()
    })
    this.offSettings = FreeTube.on('settings-change', (settings) => {
      this.onSettingsChange(settings)
    })

    this.attachPlayerUi()
    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.attachPlayerUi()
      }
    })

    this.pollTimer = setInterval(() => {
      if (isWatchRoute()) {
        this.bindPlayer()
        this.trySelect()
      }
    }, 1000)

    if (isWatchRoute()) {
      this.bindPlayer()
    }

    FreeTube.log('Preferred Subtitles started')
  }

  stop() {
    this.unbindPlayer()
    this.detachPlayerUi()
    this.offRoute?.()
    this.offSettings?.()
    this.offPluginStarted?.()
    clearInterval(this.pollTimer)
    clearTimeout(this.graceTimer)
  }

  attachPlayerUi() {
    this.detachPlayerUi()
    const ui = pluginUi()
    if (!ui?.player) {
      return
    }

    this.offPlayerReady = ui.player.on('player-ready', () => this.bindPlayer())
    this.offTracksChanged = ui.player.on('tracks-changed', () => this.trySelect())
    this.offPlayerLoading = ui.player.on('loading', () => this.resetForNewVideo())
    this.offCaptionsMenu = ui.player.on('captions-menu', () => {
      setTimeout(() => this.noteCaptionMenuChange(), 150)
    })
    this.bindPlayer()
  }

  detachPlayerUi() {
    this.offPlayerReady?.()
    this.offTracksChanged?.()
    this.offPlayerLoading?.()
    this.offCaptionsMenu?.()
    this.offPlayerReady = null
    this.offTracksChanged = null
    this.offPlayerLoading = null
    this.offCaptionsMenu = null
  }

  noteCaptionMenuChange() {
    if (!this.player || this.selecting) {
      return
    }

    const tracks = this.player.getTextTracks?.() || []
    const preferred = pickPreferred(tracks, this.preferredLanguages)
    const active = tracks.find((track) => track.active)
    const visible = this.player.isTextTrackVisible?.() !== false
    if (!visible) {
      this.userOverride = true
    } else if (preferred) {
      if (active && !tracksEqual(active, preferred.track)) {
        this.userOverride = true
      }
    } else if (active) {
      this.userOverride = true
    }
  }

  onSettingsChange(settings) {
    const nextLanguages = normalizeLanguageIds(settings?.preferredLanguage)
    if (
      nextLanguages.length === this.preferredLanguages.length &&
      nextLanguages.every((id, index) => id === this.preferredLanguages[index])
    ) {
      return
    }

    this.preferredLanguages = nextLanguages
    this.userOverride = false
    this.hiddenBecauseMissing = false
    this.videoStartedAt = Date.now()
    this.trySelect()
    FreeTube.log(`Preferred subtitles: ${languageListLabel(this.preferredLanguages) || 'none'}`)
  }

  async loadState() {
    try {
      const data = await FreeTube.storage.get()
      this.preferredLanguages = normalizeLanguageIds(data?.preferredLanguage)
    } catch (error) {
      FreeTube.log('Could not load subtitle preference', error)
    }
  }

  resetForNewVideo() {
    this.userOverride = false
    this.selecting = false
    this.hiddenBecauseMissing = false
    this.videoStartedAt = Date.now()
    clearTimeout(this.graceTimer)
    this.graceTimer = setTimeout(() => this.trySelect(), GRACE_MS)
  }

  bindPlayer() {
    const player = getPlayer()
    if (!player || player === this.player) {
      return
    }

    this.unbindPlayer()
    this.player = player
    this.resetForNewVideo()

    const onChange = () => this.trySelect()
    const onLoading = () => this.resetForNewVideo()

    this.listen(player, 'trackschanged', onChange)
    this.listen(player, 'loaded', onChange)
    this.listen(player, 'loading', onLoading)
    this.listen(player, 'texttrackvisibility', () => {
      if (this.selecting || this.hiddenBecauseMissing) {
        return
      }

      if (Date.now() - this.videoStartedAt > GRACE_MS && this.player.isTextTrackVisible?.() === false) {
        this.userOverride = true
      }
    })

    this.trySelect()
  }

  listen(player, eventName, handler) {
    player.addEventListener(eventName, handler)
    this.playerListeners.push({ player, eventName, handler })
  }

  unbindPlayer() {
    for (const { player, eventName, handler } of this.playerListeners) {
      try {
        player.removeEventListener(eventName, handler)
      } catch { }
    }
    this.playerListeners = []
    this.player = null
  }

  trySelect() {
    if (this.userOverride || !this.player || !isWatchRoute()) {
      return
    }

    let tracks
    try {
      tracks = this.player.getTextTracks() || []
    } catch {
      return
    }

    const preferred = pickPreferred(tracks, this.preferredLanguages)

    if (preferred) {
      this.hiddenBecauseMissing = false
      const visible = typeof this.player.isTextTrackVisible === 'function'
        ? this.player.isTextTrackVisible()
        : true

      if (preferred.track.active && visible) {
        return
      }

      this.selecting = true
      try {
        this.player.selectTextTrack(preferred.track)
        this.player.setTextTrackVisibility?.(true)
        FreeTube.log(`Selected ${preferred.language.label} subtitles`)
      } catch (error) {
        FreeTube.log('Could not select subtitles', error)
      } finally {
        setTimeout(() => {
          this.selecting = false
        }, 50)
      }
      return
    }

    const stillLoading = tracks.length === 0 && Date.now() - this.videoStartedAt < GRACE_MS
    if (stillLoading) {
      return
    }

    const visible = typeof this.player.isTextTrackVisible === 'function'
      ? this.player.isTextTrackVisible()
      : false

    if (!visible) {
      this.hiddenBecauseMissing = true
      return
    }

    this.selecting = true
    this.hiddenBecauseMissing = true
    try {
      this.player.setTextTrackVisibility?.(false)
      this.player.selectTextTrack?.(null)
      const labels = languageListLabel(this.preferredLanguages) || 'the selected languages'
      FreeTube.log(`No ${labels} subtitles on this video, left captions off`)
    } catch (error) {
      FreeTube.log('Could not hide subtitles', error)
    } finally {
      setTimeout(() => {
        this.selecting = false
      }, 50)
    }
  }
}
