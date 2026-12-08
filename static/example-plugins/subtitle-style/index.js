const DEFAULTS = {
  fontSize: '100',
  fontFamily: 'cjk',
  textColor: 'white',
  background: 'medium',
  outline: 'shadow',
  position: 'default',
  bold: true
}

const FONT_FAMILIES = {
  sans: 'system-ui, "Segoe UI", Roboto, sans-serif',
  cjk: '"Noto Sans CJK JP", "Noto Sans JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, system-ui, sans-serif',
  serif: 'Georgia, "Noto Serif CJK JP", "Yu Mincho", serif',
  rounded: '"Nunito", "Segoe UI Rounded", "Hiragino Maru Gothic ProN", system-ui, sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "Noto Sans Mono", monospace'
}

const TEXT_COLORS = {
  white: '#ffffff',
  yellow: '#ffe566',
  cyan: '#7fe7ff',
  lime: '#b6ff6a',
  pink: '#ff9ad5',
  orange: '#ffb347',
  red: '#ff6b6b',
  black: '#111111'
}

const BACKGROUNDS = {
  none: 'transparent',
  light: 'rgb(0 0 0 / 40%)',
  medium: 'rgb(0 0 0 / 72%)',
  solid: '#000000',
  white: 'rgb(255 255 255 / 88%)'
}

const OUTLINES = {
  none: 'none',
  thin: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000',
  thick: '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 0 6px #000',
  shadow: '0 0 0.12em #000, 0 0.08em 0.28em #000, 0 0.16em 0.4em rgb(0 0 0 / 80%)'
}

const POSITIONS = {
  lower: '2%',
  default: null,
  higher: '14%',
  highest: '22%'
}

const FONT_SIZES = {
  80: '2.4vh',
  100: null,
  130: '4.2vh',
  160: '5.5vh',
  200: '7vh'
}

const PREVIEW_POSITIONS = {
  lower: '2%',
  default: '8%',
  higher: '14%',
  highest: '22%'
}

const PREVIEW_FONT_SIZES = {
  80: '0.8125rem',
  100: '1rem',
  130: '1.3125rem',
  160: '1.625rem',
  200: '2rem'
}

/**
 * @param {object} raw
 */
function mergeSettings(raw) {
  const settings = { ...DEFAULTS }

  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(DEFAULTS)) {
      if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') {
        settings[key] = raw[key]
      }
    }
  }

  settings.bold = Boolean(settings.bold)
  return settings
}

/**
 * @param {string[]} declarations
 */
function rule(declarations) {
  return declarations.join('; ')
}

/**
 * @param {object} settings
 * @returns {string}
 */
function buildCss(settings) {
  const color = TEXT_COLORS[settings.textColor] || TEXT_COLORS.white
  const background = BACKGROUNDS[settings.background] || BACKGROUNDS.medium
  const outline = OUTLINES[settings.outline] || OUTLINES.shadow
  const fontFamily = FONT_FAMILIES[settings.fontFamily]
  const fontSize = FONT_SIZES[String(settings.fontSize)]
  const bottom = POSITIONS[settings.position]
  const padded = settings.background !== 'none'
  const textColor = settings.background === 'white' && settings.textColor === 'white'
    ? '#111111'
    : color

  const container = []
  const text = [
    `color: ${textColor} !important`,
    `-webkit-text-fill-color: ${textColor} !important`,
    `text-shadow: ${outline} !important`,
    `font-weight: ${settings.bold ? '700' : '500'} !important`,
    'font-size: inherit !important',
    'line-height: 1.35 !important'
  ]
  const box = [
    `background-color: ${background} !important`,
    'background-image: none !important',
    'border-radius: 0.25em !important',
    'box-decoration-break: clone !important',
    '-webkit-box-decoration-break: clone !important'
  ]
  const noBox = [
    'background: none !important',
    'background-color: transparent !important',
    'padding: 0 !important',
    'border-radius: 0 !important'
  ]

  if (fontFamily) {
    container.push(`font-family: ${fontFamily} !important`)
    text.push('font-family: inherit !important')
  }

  if (fontSize) {
    container.push(`font-size: ${fontSize} !important`)
  }

  if (bottom) {
    container.push(`inset-block-end: ${bottom} !important`, 'top: auto !important')
  }

  if (padded) {
    box.push('padding-block: 0.12em !important', 'padding-inline: 0.4em !important')
  } else {
    box.push('padding: 0 !important')
  }

  const containerCss = container.length > 0
    ? `.shaka-text-container { ${rule(container)}; }`
    : ''

  return `
    ${containerCss}

    .shaka-text-container span,
    .shaka-text-container div {
      ${rule(text.concat(noBox))};
    }

    .shaka-text-container > span,
    .shaka-text-container > div {
      ${rule(text.concat(box))};
    }

    .shaka-text-container span span,
    .shaka-text-container div span,
    .shaka-text-container span div {
      ${rule(noBox)};
    }

    .shaka-text-container[data-ft-sub-stack] > span,
    .shaka-text-container[data-ft-sub-stack] > div {
      ${rule(noBox.concat([
        'color: transparent !important',
        '-webkit-text-fill-color: transparent !important',
        'text-shadow: none !important'
      ]))};
    }

    .shaka-text-container[data-ft-sub-stack] > [data-ft-sub-box] {
      ${rule(text.concat(box))};
    }
  `
}

/**
 * @param {object} settings
 * @returns {Record<string, string>}
 */
function getPreviewCueStyle(settings) {
  const color = TEXT_COLORS[settings.textColor] || TEXT_COLORS.white
  const background = BACKGROUNDS[settings.background] || BACKGROUNDS.medium
  const outline = OUTLINES[settings.outline] || OUTLINES.shadow
  const fontFamily = FONT_FAMILIES[settings.fontFamily]
  const fontSize = PREVIEW_FONT_SIZES[String(settings.fontSize)] || PREVIEW_FONT_SIZES['100']
  const bottom = PREVIEW_POSITIONS[settings.position] || PREVIEW_POSITIONS.default
  const padded = settings.background !== 'none'
  const textColor = settings.background === 'white' && settings.textColor === 'white'
    ? '#111111'
    : color

  return {
    color: textColor,
    webkitTextFillColor: textColor,
    textShadow: outline,
    fontWeight: settings.bold ? '700' : '500',
    fontSize,
    lineHeight: '1.35',
    backgroundColor: background,
    borderRadius: padded ? '0.25em' : '0',
    padding: padded ? '0.12em 0.4em' : '0',
    bottom,
    fontFamily: fontFamily || 'inherit'
  }
}

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function captionContainers() {
  const tagged = pluginUi()?.dom?.get('player.captions')
  if (tagged) {
    return [tagged]
  }

  return [...document.querySelectorAll('.shaka-text-container')]
}

/**
 * Word-by-word / paint-on captions create nested spans or stacked cues.
 * Keep a single background on the current line, not one box per word.
 */
function decorateCues() {
  const containers = captionContainers()

  for (const container of containers) {
    const children = Array.from(container.children)
    if (children.length <= 1) {
      container.removeAttribute('data-ft-sub-stack')
      children.forEach((el) => el.removeAttribute('data-ft-sub-box'))
      continue
    }

    const groups = new Map()
    for (const el of children) {
      const y = Math.round(el.offsetTop / 4) * 4
      const group = groups.get(y) || []
      group.push(el)
      groups.set(y, group)
    }

    let stacked = false
    for (const group of groups.values()) {
      if (group.length < 2) {
        group.forEach((el) => el.removeAttribute('data-ft-sub-box'))
        continue
      }

      stacked = true
      let winner = group[group.length - 1]
      let max = (winner.textContent || '').length
      for (const el of group) {
        const len = (el.textContent || '').length
        if (len >= max) {
          max = len
          winner = el
        }
      }

      for (const el of group) {
        if (el === winner) {
          el.setAttribute('data-ft-sub-box', '')
        } else {
          el.removeAttribute('data-ft-sub-box')
        }
      }
    }

    if (stacked) {
      container.setAttribute('data-ft-sub-stack', '')
    } else {
      container.removeAttribute('data-ft-sub-stack')
    }
  }
}

module.exports = class SubtitleStyle {
  start() {
    this.removeCss = null
    this.settings = { ...DEFAULTS }
    this.cueObserver = null
    this.observedContainer = null
    this.decorateFrame = 0
    this.preview = null
    this.unmountExtra = null

    this.loadState().then(() => {
      this.apply()
      this.preview?.setCueStyle(getPreviewCueStyle(this.settings))
    })

    this.offSettings = FreeTube.on('settings-change', (settings) => {
      this.onSettingsChange(settings)
    })

    this.offRoute = FreeTube.on('route-change', () => {
      this.ensureObserver()
    })

    this.findTimer = setInterval(() => this.ensureObserver(), 800)
    this.ensureObserver()
    this.attachUi()
    this.attachPlayerUi()
    this.watchDom()

    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.attachUi()
        this.attachPlayerUi()
        this.watchDom()
      }
    })
    this.offPluginStopped = FreeTube.on('plugin-stopped', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.detachUi()
        this.offPlayerReady?.()
        this.offPlayerReady = null
        this.unwatchDom?.()
        this.unwatchDom = null
      }
    })

    FreeTube.log('Subtitle Style started')
  }

  stop() {
    this.detachUi()
    this.offPlayerReady?.()
    this.offPlayerReady = null
    this.unwatchDom?.()
    this.offPluginStarted?.()
    this.offPluginStopped?.()
    this.offSettings?.()
    this.offRoute?.()
    clearInterval(this.findTimer)
    this.findTimer = null
    if (this.decorateFrame) {
      cancelAnimationFrame(this.decorateFrame)
      this.decorateFrame = 0
    }
    this.cueObserver?.disconnect()
    this.cueObserver = null
    this.observedContainer = null
    this.removeCss?.()
    this.removeCss = null
  }

  onSettingsChange(settings) {
    this.settings = mergeSettings(settings)
    this.apply()
    this.preview?.setCueStyle(getPreviewCueStyle(this.settings))
  }

  attachUi() {
    this.detachUi()
    const ui = FreeTube.getService?.('plugin-ui')
    if (!ui || typeof ui.mountSettingsExtra !== 'function' || typeof ui.createVideoPreview !== 'function') {
      return
    }

    this.unmountExtra = ui.mountSettingsExtra(FreeTube.id, (root) => {
      const preview = ui.createVideoPreview({
        label: 'Preview',
        sample: 'Subtitle preview · 字幕プレビュー',
        style: getPreviewCueStyle(this.settings)
      })
      root.append(preview.el)
      this.preview = preview
      return () => {
        preview.destroy()
        if (this.preview === preview) {
          this.preview = null
        }
      }
    })
  }

  detachUi() {
    this.unmountExtra?.()
    this.unmountExtra = null
    this.preview = null
  }

  watchDom() {
    this.unwatchDom?.()
    this.unwatchDom = pluginUi()?.dom?.onChange?.(() => this.ensureObserver())
  }

  attachPlayerUi() {
    this.offPlayerReady?.()
    this.offPlayerReady = pluginUi()?.player?.on?.('player-ready', () => this.ensureObserver())
    this.ensureObserver()
  }

  async loadState() {
    try {
      this.settings = mergeSettings(await FreeTube.storage.get())
    } catch (error) {
      FreeTube.log('Could not load subtitle style', error)
      this.settings = { ...DEFAULTS }
    }
  }

  apply() {
    this.removeCss?.()
    this.removeCss = FreeTube.injectCSS(buildCss(this.settings))
    this.scheduleDecorate()
  }

  ensureObserver() {
    const container = captionContainers()[0]
    if (!container) {
      this.cueObserver?.disconnect()
      this.cueObserver = null
      this.observedContainer = null
      return
    }

    if (this.observedContainer === container) {
      return
    }

    this.cueObserver?.disconnect()
    this.observedContainer = container
    this.cueObserver = new MutationObserver(() => this.scheduleDecorate())
    this.cueObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    })
    this.decorateCues()
  }

  scheduleDecorate() {
    if (this.decorateFrame) {
      return
    }

    this.decorateFrame = requestAnimationFrame(() => {
      this.decorateFrame = 0
      this.decorateCues()
    })
  }

  decorateCues() {
    decorateCues()
  }
}
