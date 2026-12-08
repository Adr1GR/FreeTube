const DEFAULTS = {
  brightness: 100,
  gamma: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  temperature: 0,
  tint: 0,
  red: 100,
  green: 100,
  blue: 100,
  sepia: 0,
  grayscale: 0,
  invert: 0
}

const SLIDERS = [
  { group: 'Light', key: 'brightness', label: 'Brightness', min: 50, max: 200, format: percentLabel },
  { group: 'Light', key: 'gamma', label: 'Gamma', min: 50, max: 200, format: gammaLabel },
  { group: 'Light', key: 'contrast', label: 'Contrast', min: 50, max: 200, format: percentLabel },
  { group: 'Color', key: 'saturation', label: 'Saturation', min: 0, max: 200, format: percentLabel },
  { group: 'Color', key: 'hue', label: 'Hue', min: -180, max: 180, format: degreeLabel },
  { group: 'Color', key: 'temperature', label: 'Temperature', min: -100, max: 100, format: signedLabel },
  { group: 'Color', key: 'tint', label: 'Tint', min: -100, max: 100, format: signedLabel },
  { group: 'Channels', key: 'red', label: 'Red', min: 50, max: 150, format: percentLabel },
  { group: 'Channels', key: 'green', label: 'Green', min: 50, max: 150, format: percentLabel },
  { group: 'Channels', key: 'blue', label: 'Blue', min: 50, max: 150, format: percentLabel },
  { group: 'Effects', key: 'sepia', label: 'Sepia', min: 0, max: 100, format: percentLabel },
  { group: 'Effects', key: 'grayscale', label: 'Grayscale', min: 0, max: 100, format: percentLabel },
  { group: 'Effects', key: 'invert', label: 'Invert', min: 0, max: 100, format: percentLabel }
]

const BUILTIN_TEMPLATES = [
  { id: 'default', name: 'Default', builtin: true, values: { ...DEFAULTS } },
  {
    id: 'cinematic',
    name: 'Cinematic',
    builtin: true,
    values: { ...DEFAULTS, brightness: 96, gamma: 108, contrast: 118, saturation: 92, temperature: 12 }
  },
  {
    id: 'night',
    name: 'Night',
    builtin: true,
    values: { ...DEFAULTS, brightness: 84, gamma: 90, contrast: 112, saturation: 88, temperature: -18 }
  },
  {
    id: 'vivid',
    name: 'Vivid',
    builtin: true,
    values: { ...DEFAULTS, brightness: 104, contrast: 116, saturation: 138 }
  },
  {
    id: 'warm',
    name: 'Warm',
    builtin: true,
    values: { ...DEFAULTS, brightness: 103, saturation: 112, temperature: 38, red: 108, blue: 92 }
  },
  {
    id: 'cool',
    name: 'Cool',
    builtin: true,
    values: { ...DEFAULTS, brightness: 102, saturation: 96, temperature: -36, red: 92, blue: 110 }
  },
  {
    id: 'bw',
    name: 'Black & white',
    builtin: true,
    values: { ...DEFAULTS, contrast: 114, saturation: 100, grayscale: 100 }
  },
  {
    id: 'sepia',
    name: 'Sepia',
    builtin: true,
    values: { ...DEFAULTS, contrast: 108, temperature: 22, sepia: 72 }
  }
]

const SVG_ID = 'ft-player-picture-svg'
const FILTER_ID = 'ft-player-picture-filter'
const SUN_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0a.996.996 0 0 0 0-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z"/></svg>'

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function toast(message) {
  pluginUi()?.toast?.(message) || FreeTube.toast?.(message)
}

/**
 * @param {unknown} raw
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 */
function clamp(raw, min, max, fallback) {
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    return fallback
  }
  return Math.min(max, Math.max(min, Math.round(value)))
}

function percentLabel(value) {
  return `${Math.round(value)}%`
}

function gammaLabel(value) {
  return (Number(value) / 100).toFixed(2)
}

function degreeLabel(value) {
  const amount = Math.round(Number(value) || 0)
  return `${amount > 0 ? '+' : ''}${amount}°`
}

function signedLabel(value) {
  const amount = Math.round(Number(value) || 0)
  return `${amount > 0 ? '+' : ''}${amount}`
}

/**
 * @param {unknown} raw
 */
function normalizeValues(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  /** @type {typeof DEFAULTS} */
  const values = { ...DEFAULTS }
  for (const spec of SLIDERS) {
    values[spec.key] = clamp(source[spec.key], spec.min, spec.max, DEFAULTS[spec.key])
  }
  return values
}

/**
 * @param {typeof DEFAULTS} left
 * @param {typeof DEFAULTS} right
 */
function sameValues(left, right) {
  return SLIDERS.every((spec) => left[spec.key] === right[spec.key])
}

function isDefault(values) {
  return sameValues(values, DEFAULTS)
}

function newTemplateId() {
  return `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

/**
 * @param {unknown} raw
 */
function normalizeTemplates(raw) {
  if (!Array.isArray(raw)) {
    return []
  }

  const templates = []
  const used = new Set(BUILTIN_TEMPLATES.map((item) => item.id))
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') {
      continue
    }
    const name = String(entry.name || '').trim()
    if (!name) {
      continue
    }
    let id = String(entry.id || '').trim() || newTemplateId()
    if (used.has(id) || id.startsWith('builtin-')) {
      id = newTemplateId()
    }
    used.add(id)
    templates.push({
      id,
      name,
      builtin: false,
      values: normalizeValues(entry.values || entry)
    })
  }
  return templates
}

function uniqueTemplateName(name, templates, ignoreId) {
  const base = String(name || '').trim() || 'Untitled'
  const taken = new Set(
    [...BUILTIN_TEMPLATES, ...templates]
      .filter((item) => item.id !== ignoreId)
      .map((item) => item.name.toLowerCase())
  )
  if (!taken.has(base.toLowerCase())) {
    return base
  }
  let index = 2
  while (taken.has(`${base} ${index}`.toLowerCase())) {
    index += 1
  }
  return `${base} ${index}`
}

function ensureSvgFilter() {
  let svg = document.getElementById(SVG_ID)
  if (svg) {
    return svg
  }

  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.id = SVG_ID
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('ft-player-picture-svg')

  const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter')
  filter.id = FILTER_ID
  filter.setAttribute('color-interpolation-filters', 'sRGB')

  const gamma = document.createElementNS('http://www.w3.org/2000/svg', 'feComponentTransfer')
  gamma.setAttribute('data-ft-stage', 'gamma')
  for (const channel of ['feFuncR', 'feFuncG', 'feFuncB']) {
    const func = document.createElementNS('http://www.w3.org/2000/svg', channel)
    func.setAttribute('type', 'gamma')
    func.setAttribute('amplitude', '1')
    func.setAttribute('exponent', '1')
    func.setAttribute('offset', '0')
    func.setAttribute('data-channel', channel.slice(-1))
    gamma.append(func)
  }

  const linear = document.createElementNS('http://www.w3.org/2000/svg', 'feComponentTransfer')
  linear.setAttribute('data-ft-stage', 'linear')
  for (const channel of ['feFuncR', 'feFuncG', 'feFuncB']) {
    const func = document.createElementNS('http://www.w3.org/2000/svg', channel)
    func.setAttribute('type', 'linear')
    func.setAttribute('slope', '1')
    func.setAttribute('intercept', '0')
    func.setAttribute('data-channel', channel.slice(-1))
    linear.append(func)
  }

  filter.append(gamma, linear)
  svg.append(filter)
  document.body.append(svg)
  return svg
}

/**
 * @param {typeof DEFAULTS} values
 */
function needsSvg(values) {
  return Math.abs(values.gamma - 100) >= 1 ||
    Math.abs(values.temperature) >= 1 ||
    Math.abs(values.tint) >= 1 ||
    values.red !== 100 ||
    values.green !== 100 ||
    values.blue !== 100
}

/**
 * @param {typeof DEFAULTS} values
 */
function updateSvgFilter(values) {
  const svg = ensureSvgFilter()
  const exponent = 1 / Math.max(0.2, values.gamma / 100)
  svg.querySelectorAll('[data-ft-stage="gamma"] feFuncR, [data-ft-stage="gamma"] feFuncG, [data-ft-stage="gamma"] feFuncB').forEach((func) => {
    func.setAttribute('exponent', String(exponent))
  })

  const temperature = values.temperature / 100
  const tint = values.tint / 100
  const slopes = {
    R: (values.red / 100) * (1 + temperature * 0.18) * (1 - tint * 0.08),
    G: (values.green / 100) * (1 + tint * 0.16),
    B: (values.blue / 100) * (1 - temperature * 0.18) * (1 - tint * 0.08)
  }
  svg.querySelectorAll('[data-ft-stage="linear"] [data-channel]').forEach((func) => {
    const channel = func.getAttribute('data-channel')
    func.setAttribute('slope', String(slopes[channel] || 1))
  })
}

/**
 * @param {typeof DEFAULTS} values
 */
function cssFilter(values) {
  const parts = []
  const brightness = values.brightness / 100
  const contrast = values.contrast / 100
  const saturate = values.saturation / 100

  if (brightness !== 1) {
    parts.push(`brightness(${brightness})`)
  }
  if (contrast !== 1) {
    parts.push(`contrast(${contrast})`)
  }
  if (saturate !== 1) {
    parts.push(`saturate(${saturate})`)
  }
  if (values.hue) {
    parts.push(`hue-rotate(${values.hue}deg)`)
  }
  if (values.sepia) {
    parts.push(`sepia(${values.sepia / 100})`)
  }
  if (values.grayscale) {
    parts.push(`grayscale(${values.grayscale / 100})`)
  }
  if (values.invert) {
    parts.push(`invert(${values.invert / 100})`)
  }
  if (needsSvg(values)) {
    updateSvgFilter(values)
    parts.push(`url(#${FILTER_ID})`)
  }

  return parts.join(' ')
}

function videoElements(ui) {
  const tagged = ui?.player?.getVideo?.() || ui?.dom?.get?.('player.video')
  const found = new Set()
  if (tagged) {
    found.add(tagged)
  }
  document.querySelectorAll('.ftVideoPlayer video, .player video, video.player').forEach((video) => {
    found.add(video)
  })
  return [...found]
}

function createIconButton(options) {
  const wrap = document.createElement('div')
  wrap.className = 'ftIconButton'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'iconButton ft-player-picture-icon-button'
  button.title = options.title
  button.setAttribute('aria-label', options.title)
  button.setAttribute('aria-pressed', 'false')
  button.innerHTML = options.icon
  const svg = button.querySelector('svg')
  if (svg) {
    svg.classList.add('icon')
    svg.setAttribute('aria-hidden', 'true')
  }
  if (typeof options.onClick === 'function') {
    button.addEventListener('click', options.onClick)
  }
  wrap.append(button)
  return { wrap, button }
}

function heading(text) {
  const el = document.createElement('p')
  el.className = 'ft-player-picture-heading'
  el.textContent = text
  return el
}

function actionButton(label, className, onClick) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.textContent = label
  button.addEventListener('click', onClick)
  return button
}

module.exports = class PlayerPicture {
  async start() {
    this.values = { ...DEFAULTS }
    this.templates = []
    this.selectedTemplateId = 'default'
    this.open = false
    this.unmounts = []
    this.cleanups = []
    this.sliders = {}
    this.panel = null
    this.watchButton = null
    this.controlButton = null
    this.appliedVideo = null
    this.saveTimer = 0
    this.templateSelect = null
    this.nameInput = null
    this.updateButton = null
    this.deleteButton = null

    const saved = await FreeTube.storage.get().catch(() => ({}))
    this.values = normalizeValues(saved.values || saved)
    this.templates = normalizeTemplates(saved.templates)
    this.selectedTemplateId = this.findMatchingTemplateId() || saved.selectedTemplateId || 'default'
    if (!this.getTemplate(this.selectedTemplateId) && this.selectedTemplateId !== 'custom') {
      this.selectedTemplateId = this.findMatchingTemplateId() || 'custom'
    }
    this.open = false

    const ui = pluginUi()
    if (!ui) {
      FreeTube.log('Plugin UI is required')
      return
    }

    this.buildPanel(ui)
    this.ensureButtons()
    this.apply()

    this.cleanups.push(ui.onPage('*', () => {
      this.ensureButtons()
      this.apply()
    }), ui.dom.onChange(() => {
      this.ensureButtons()
      this.apply()
    }))

    FreeTube.log('Player Picture started')
  }

  stop() {
    for (const off of this.cleanups) {
      try {
        off()
      } catch { }
    }
    this.cleanups = []
    clearTimeout(this.saveTimer)
    this.saveTimer = 0
    for (const unmount of this.unmounts) {
      try {
        unmount()
      } catch { }
    }
    this.unmounts = []
    this.clearFilters()
    this.panel?.destroy()
    this.watchButton?.wrap.remove()
    this.controlButton?.remove()
    document.getElementById(SVG_ID)?.remove()
    this.panel = null
    this.watchButton = null
    this.controlButton = null
    this.appliedVideo = null
    this.sliders = {}
    this.templateSelect = null
    this.nameInput = null
    this.updateButton = null
    this.deleteButton = null
  }

  allTemplates() {
    return [...BUILTIN_TEMPLATES, ...this.templates]
  }

  getTemplate(id) {
    return this.allTemplates().find((item) => item.id === id) || null
  }

  findMatchingTemplateId() {
    const match = this.allTemplates().find((item) => sameValues(item.values, this.values))
    return match?.id || ''
  }

  isDirty() {
    const selected = this.getTemplate(this.selectedTemplateId)
    if (!selected) {
      return !isDefault(this.values)
    }
    return !sameValues(selected.values, this.values)
  }

  buildPanel(ui) {
    this.panel = ui.createPanel({
      title: 'Picture',
      className: 'ft-player-picture-panel',
      onClose: () => this.setOpen(false)
    })
    this.panel.el.dataset.ftPlugin = FreeTube.id
    this.panel.el.addEventListener('keydown', (event) => event.stopPropagation())
    this.panel.el.addEventListener('keyup', (event) => event.stopPropagation())
    this.panel.el.addEventListener('keypress', (event) => event.stopPropagation())

    this.panel.body.append(this.buildTemplateSection())

    let lastGroup = ''
    for (const spec of SLIDERS) {
      if (spec.group !== lastGroup) {
        this.panel.body.append(heading(spec.group))
        lastGroup = spec.group
      }

      const slider = ui.createSlider({
        label: spec.label,
        min: spec.min,
        max: spec.max,
        step: 1,
        value: this.values[spec.key],
        format: spec.format,
        onChange: (value) => {
          this.values[spec.key] = clamp(value, spec.min, spec.max, DEFAULTS[spec.key])
          const match = this.findMatchingTemplateId()
          if (match) {
            this.selectedTemplateId = match
          }
          this.syncTemplateUi()
          this.apply()
          this.queueSave()
        }
      })
      this.sliders[spec.key] = slider
      this.panel.body.append(slider.el)
    }

    const reset = actionButton('Reset', 'ft-plugin-button secondary ft-player-picture-reset', () => {
      this.applyTemplate(BUILTIN_TEMPLATES[0], { select: true })
    })
    this.panel.body.append(reset)
    this.syncTemplateUi()

    if (this.open) {
      this.panel.show()
    } else {
      this.panel.hide()
    }
  }

  buildTemplateSection() {
    const section = document.createElement('div')
    section.className = 'ft-player-picture-templates'

    const label = document.createElement('label')
    label.className = 'ft-plugin-ui-field'
    const labelText = document.createElement('span')
    labelText.className = 'ft-plugin-ui-field-label'
    labelText.textContent = 'Template'
    this.templateSelect = document.createElement('select')
    this.templateSelect.className = 'ft-input ft-plugin-select ft-player-picture-select'
    this.templateSelect.setAttribute('aria-label', 'Picture template')
    this.templateSelect.addEventListener('change', () => {
      const id = this.templateSelect.value
      if (id === 'custom') {
        this.selectedTemplateId = 'custom'
        this.syncTemplateUi()
        this.queueSave()
        return
      }
      const template = this.getTemplate(id)
      if (template) {
        this.applyTemplate(template, { select: true })
      }
    })
    label.append(labelText, this.templateSelect)

    this.nameInput = document.createElement('input')
    this.nameInput.type = 'text'
    this.nameInput.className = 'ft-input ft-plugin-ui-input ft-player-picture-name'
    this.nameInput.placeholder = 'Template name'
    this.nameInput.setAttribute('aria-label', 'Template name')
    this.nameInput.setAttribute('autocomplete', 'off')

    const actions = document.createElement('div')
    actions.className = 'ft-player-picture-template-actions'
    const saveNew = actionButton('Save as new', 'ft-plugin-button', () => this.saveAsNew())
    this.updateButton = actionButton('Update', 'ft-plugin-button secondary', () => this.updateSelected())
    this.deleteButton = actionButton('Delete', 'ft-plugin-button secondary', () => this.deleteSelected())
    actions.append(saveNew, this.updateButton, this.deleteButton)

    section.append(label, this.nameInput, actions)
    return section
  }

  fillTemplateSelect() {
    if (!this.templateSelect) {
      return
    }

    const current = this.selectedTemplateId
    this.templateSelect.replaceChildren()

    const custom = document.createElement('option')
    custom.value = 'custom'
    custom.textContent = this.isDirty() ? 'Custom (unsaved)' : 'Custom'
    this.templateSelect.append(custom)

    const groups = [
      ['Built-in', BUILTIN_TEMPLATES],
      ['Yours', this.templates]
    ]
    for (const [label, items] of groups) {
      if (items.length === 0) {
        continue
      }
      const group = document.createElement('optgroup')
      group.label = label
      for (const item of items) {
        const option = document.createElement('option')
        option.value = item.id
        option.textContent = item.name
        group.append(option)
      }
      this.templateSelect.append(group)
    }

    const preferred = this.selectedTemplateId || current
    if ([...this.templateSelect.options].some((option) => option.value === preferred)) {
      this.templateSelect.value = preferred
    } else {
      this.templateSelect.value = 'custom'
      this.selectedTemplateId = 'custom'
    }
  }

  syncTemplateUi() {
    this.fillTemplateSelect()

    const selected = this.getTemplate(this.selectedTemplateId)
    const dirty = Boolean(selected && this.isDirty())
    if (this.templateSelect) {
      const option = this.templateSelect.selectedOptions[0]
      if (option && selected && dirty && option.value === selected.id) {
        option.textContent = `${selected.name} *`
      }
    }

    if (this.nameInput && document.activeElement !== this.nameInput) {
      this.nameInput.value = selected?.name || ''
    }

    const canEdit = Boolean(selected && !selected.builtin)
    if (this.updateButton) {
      this.updateButton.disabled = !canEdit
    }
    if (this.deleteButton) {
      this.deleteButton.disabled = !canEdit
    }
  }

  applyTemplate(template, options = {}) {
    if (!template) {
      return
    }
    this.values = normalizeValues(template.values)
    if (options.select) {
      this.selectedTemplateId = template.id
    }
    this.syncSliders()
    this.syncTemplateUi()
    this.apply()
    this.queueSave()
  }

  saveAsNew() {
    const name = uniqueTemplateName(this.nameInput?.value || 'Untitled', this.templates)
    const template = {
      id: newTemplateId(),
      name,
      builtin: false,
      values: normalizeValues(this.values)
    }
    this.templates.push(template)
    this.selectedTemplateId = template.id
    if (this.nameInput) {
      this.nameInput.value = name
    }
    this.syncTemplateUi()
    this.queueSave()
    toast(`Saved template “${name}”`)
  }

  updateSelected() {
    const selected = this.getTemplate(this.selectedTemplateId)
    if (!selected || selected.builtin) {
      toast('Save as new to keep a built-in template.')
      return
    }

    const name = uniqueTemplateName(this.nameInput?.value || selected.name, this.templates, selected.id)
    selected.name = name
    selected.values = normalizeValues(this.values)
    if (this.nameInput) {
      this.nameInput.value = name
    }
    this.syncTemplateUi()
    this.queueSave()
    toast(`Updated “${name}”`)
  }

  deleteSelected() {
    const selected = this.getTemplate(this.selectedTemplateId)
    if (!selected || selected.builtin) {
      return
    }
    if (!window.confirm(`Delete template “${selected.name}”?`)) {
      return
    }

    this.templates = this.templates.filter((item) => item.id !== selected.id)
    this.selectedTemplateId = this.findMatchingTemplateId() || 'custom'
    this.syncTemplateUi()
    this.queueSave()
    toast(`Deleted “${selected.name}”`)
  }

  ensureButtons() {
    const ui = pluginUi()
    if (!ui) {
      return
    }

    if (!this.watchButton) {
      this.watchButton = createIconButton({
        title: 'Picture',
        icon: SUN_ICON,
        onClick: () => this.toggle()
      })
      this.watchButton.wrap.classList.add('ft-player-picture-watch')
      this.watchButton.wrap.dataset.ftPlugin = FreeTube.id
      this.unmounts.push(ui.mount('player.options', this.watchButton.wrap))
    }

    if (!this.controlButton) {
      this.controlButton = document.createElement('button')
      this.controlButton.type = 'button'
      this.controlButton.className = 'shaka-tooltip ft-player-picture-control'
      this.controlButton.title = 'Picture'
      this.controlButton.setAttribute('aria-label', 'Picture')
      this.controlButton.innerHTML = SUN_ICON
      this.controlButton.dataset.ftPlugin = FreeTube.id
      this.controlButton.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        this.toggle()
      })
      this.unmounts.push(ui.mount('player.controls', this.controlButton))
    }

    this.syncButtons()
  }

  syncButtons() {
    const active = !isDefault(this.values)
    const pressed = this.open ? 'true' : 'false'
    if (this.watchButton?.button) {
      this.watchButton.button.classList.toggle('is-on', active || this.open)
      this.watchButton.button.setAttribute('aria-pressed', pressed)
    }
    if (this.controlButton) {
      this.controlButton.classList.toggle('is-on', active || this.open)
      this.controlButton.setAttribute('aria-pressed', pressed)
    }
  }

  syncSliders() {
    for (const [key, slider] of Object.entries(this.sliders)) {
      slider.setValue(this.values[key])
    }
  }

  toggle() {
    this.setOpen(!this.open)
  }

  setOpen(open) {
    this.open = Boolean(open)
    if (this.open) {
      this.panel?.show()
      this.syncTemplateUi()
    } else {
      this.panel?.hide()
    }
    this.syncButtons()
  }

  queueSave() {
    clearTimeout(this.saveTimer)
    this.saveTimer = window.setTimeout(() => {
      this.saveState()
    }, 160)
  }

  apply() {
    const filter = cssFilter(this.values)
    const ui = pluginUi()
    const videos = videoElements(ui)
    const live = new Set(videos)

    if (this.appliedVideo && !live.has(this.appliedVideo)) {
      this.appliedVideo.style.filter = ''
    }

    for (const video of videos) {
      video.style.filter = filter
      this.appliedVideo = video
    }

    this.syncButtons()
  }

  clearFilters() {
    const ui = pluginUi()
    for (const video of videoElements(ui)) {
      video.style.filter = ''
    }
    if (this.appliedVideo) {
      this.appliedVideo.style.filter = ''
      this.appliedVideo = null
    }
  }

  async saveState() {
    await FreeTube.storage.set({
      ...this.values,
      values: this.values,
      templates: this.templates,
      selectedTemplateId: this.selectedTemplateId
    })
  }
}
