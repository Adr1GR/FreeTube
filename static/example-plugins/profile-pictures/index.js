const MAIN_PROFILE_ID = 'allChannels'
const PENDING_ID = '__pending__'
const MAX_SOURCE_BYTES = 15 * 1024 * 1024
const COMPRESS_STEPS = [
  { size: 256, quality: 0.82 },
  { size: 192, quality: 0.76 },
  { size: 128, quality: 0.7 }
]

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function langCode() {
  return (document.documentElement.lang || 'en').slice(0, 2)
}

function t(key) {
  const es = langCode() === 'es'
  const strings = {
    add: es ? 'Añadir foto' : 'Add photo',
    change: es ? 'Cambiar foto' : 'Change photo',
    remove: es ? 'Quitar foto' : 'Remove photo',
    camera: es ? 'Cambiar foto de perfil' : 'Change profile photo',
    hint: es
      ? 'La foto se guarda en este plugin y se muestra en el icono del perfil.'
      : 'The photo is saved by this plugin and shown on the profile icon.',
    tooLarge: es
      ? 'La imagen es demasiado grande para el almacenamiento del plugin. Prueba con otra más simple.'
      : 'The image is too large for plugin storage. Try a simpler photo.',
    badImage: es
      ? 'No se pudo leer ese archivo como imagen.'
      : 'That file could not be read as an image.'
  }

  return strings[key] || key
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function cssEscape(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value)
  }

  return String(value).replaceAll(/[^a-zA-Z0-9_-]/g, '\\$&')
}

function isProfilesPage() {
  const path = String(window.location.hash || '').replace(/^#/, '').split('?')[0]
  return path === '/settings/profile' || path.startsWith('/settings/profile/')
}

function isCreatingProfile() {
  const section = document.querySelector('.profilePreviewSection')
  if (!section) {
    return false
  }

  return section.querySelectorAll('.btn').length === 1
}

function previewCircle() {
  return document.querySelector('.profilePreviewSection > .colorOption, .profilePreviewSection .colorOption:has(.initial)')
}

function profileNameInput() {
  return document.querySelector('.profileEdit .profileName .ft-input')
}

function managerBubbles() {
  return [...document.querySelectorAll('.routerView .profileList .bubblePadding')]
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('decode'))
    }
    img.src = objectUrl
  })
}

function canvasToDataUrl(canvas, quality) {
  const webp = canvas.toDataURL('image/webp', quality)
  const jpeg = canvas.toDataURL('image/jpeg', quality)
  if (typeof webp === 'string' && webp.startsWith('data:image/webp') && webp.length < jpeg.length) {
    return webp
  }

  return jpeg
}

function drawCover(img, size, background) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background || '#808080'
  ctx.fillRect(0, 0, size, size)
  const side = Math.min(img.width, img.height) || 1
  const sx = (img.width - side) / 2
  const sy = (img.height - side) / 2
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
  return canvas
}

async function compressImage(file, background) {
  const img = await loadImage(file)
  let best = ''

  for (const step of COMPRESS_STEPS) {
    const dataUrl = canvasToDataUrl(drawCover(img, step.size, background), step.quality)
    if (!best || dataUrl.length < best.length) {
      best = dataUrl
    }
    if (dataUrl.length < 90_000) {
      return dataUrl
    }
  }

  return best
}

function avatarCss(id, dataUrl) {
  const selector = `[data-ft-avatar="${cssEscape(id)}"]`
  return `${selector} { background-image: url("${dataUrl}") !important; }`
}

module.exports = class ProfilePictures {
  start() {
    this.avatars = {}
    this.pending = null
    this.editingId = null
    this.activeId = MAIN_PROFILE_ID
    this.syncTimer = null
    this.waitingForCreate = false

    this.profilesSettled = false

    this.sheet = document.createElement('style')
    this.sheet.dataset.ftPlugin = 'profile-pictures-avatars'
    document.head.appendChild(this.sheet)

    this.fileInput = document.createElement('input')
    this.fileInput.type = 'file'
    this.fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif'
    this.fileInput.hidden = true
    this.fileInput.className = 'ft-profile-picture-file'
    this.fileInput.addEventListener('change', () => {
      this.onFileChosen()
    })
    document.body.appendChild(this.fileInput)

    this.onClick = (event) => this.handleClick(event)
    this.onKeydown = (event) => this.handleKeydown(event)
    document.addEventListener('click', this.onClick, true)
    document.addEventListener('keydown', this.onKeydown, true)

    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.attach()
      }
    })
    this.offReady = FreeTube.on('ready', () => this.scheduleSync())
    this.offRoute = FreeTube.on('route-change', () => this.scheduleSync())

    this.attach()
    this.load().then(async () => {
      this.sync()
      await this.waitForProfiles()
    })
    FreeTube.log('Profile Pictures started')
  }

  stop() {
    clearTimeout(this.syncTimer)
    this.offPage?.()
    this.offDom?.()
    this.offProfile?.()
    this.offPluginStarted?.()
    this.offReady?.()
    this.offRoute?.()
    document.removeEventListener('click', this.onClick, true)
    document.removeEventListener('keydown', this.onKeydown, true)
    this.fileInput?.remove()
    this.sheet?.remove()
    document.querySelectorAll('[data-ft-avatar]').forEach((el) => {
      el.removeAttribute('data-ft-avatar')
    })
    document.querySelectorAll('.ft-profile-picture-tools').forEach((el) => el.remove())
  }

  attach() {
    this.offPage?.()
    this.offDom?.()
    this.offProfile?.()

    const ui = pluginUi()
    if (!ui) {
      return
    }

    this.offPage = ui.onPage('*', () => this.scheduleSync())
    this.offDom = ui.dom?.onChange?.(() => this.scheduleSync())
    this.offProfile = ui.onProfileChange?.(({ profileId }) => {
      if (profileId) {
        this.activeId = profileId
        this.scheduleSync()
      }
    })
  }

  async load() {
    const saved = await FreeTube.storage.get().catch(() => ({}))
    const avatars = saved?.avatars && typeof saved.avatars === 'object' ? saved.avatars : {}
    this.avatars = { ...avatars }
    this.pending = typeof saved?.pending === 'string' ? saved.pending : null
    this.updateSheet()
  }

  async save() {
    try {
      await FreeTube.storage.set({
        avatars: this.avatars,
        pending: this.pending
      })
      return true
    } catch (error) {
      FreeTube.log('Failed to save profile pictures', error)
      FreeTube.toast(t('tooLarge'))
      return false
    }
  }

  updateSheet() {
    const rules = []
    for (const [id, dataUrl] of Object.entries(this.avatars)) {
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        rules.push(avatarCss(id, dataUrl))
      }
    }
    if (typeof this.pending === 'string' && this.pending.startsWith('data:image/')) {
      rules.push(avatarCss(PENDING_ID, this.pending))
    }
    this.sheet.textContent = rules.join('\n')
  }

  scheduleSync() {
    clearTimeout(this.syncTimer)
    this.syncTimer = setTimeout(() => this.sync(), 50)
  }

  currentPhoto() {
    if (isCreatingProfile()) {
      return this.pending
    }

    const id = this.currentEditProfileId()
    return id ? this.avatars[id] : null
  }

  currentEditProfileId() {
    if (!isProfilesPage() || isCreatingProfile()) {
      return null
    }

    const input = profileNameInput()
    if (input?.disabled) {
      return MAIN_PROFILE_ID
    }

    const name = input?.value?.trim()
    const profiles = FreeTube.data.getProfiles() || []
    if (name) {
      const matches = profiles.filter((profile) => profile.name === name)
      if (matches.length === 1) {
        return matches[0]._id
      }
    }

    return this.editingId
  }

  activeProfileId() {
    const selected = document.querySelector('nav.topNav [data-profile-id][aria-selected="true"]')
    const fromDom = selected?.getAttribute('data-profile-id')
    if (fromDom) {
      this.activeId = fromDom
      return fromDom
    }

    const fromUi = pluginUi()?.page?.()?.profileId
    if (fromUi) {
      this.activeId = fromUi
      return fromUi
    }

    return this.activeId || MAIN_PROFILE_ID
  }

  paint(el, id) {
    if (!el) {
      return
    }

    const url = id === PENDING_ID ? this.pending : this.avatars[id]
    if (url) {
      if (el.getAttribute('data-ft-avatar') !== id) {
        el.setAttribute('data-ft-avatar', id)
      }
      return
    }

    if (el.hasAttribute('data-ft-avatar')) {
      el.removeAttribute('data-ft-avatar')
    }
  }

  profilesAreLoaded(profiles) {
    if (!Array.isArray(profiles) || profiles.length === 0) {
      return false
    }

    const ids = new Set(profiles.map((profile) => profile._id).filter(Boolean))
    if (ids.size === 0) {
      return false
    }

    const unmatched = Object.keys(this.avatars).filter((id) => !ids.has(id))
    if (unmatched.length === 0) {
      return true
    }

    // Plugins start before the profile DB is read. Until then the store only
    // has the All Channels placeholder, so missing custom ids are not deletions.
    return !(profiles.length === 1 && ids.has(MAIN_PROFILE_ID))
  }

  async waitForProfiles() {
    for (let i = 0; i < 60; i++) {
      const profiles = FreeTube.data.getProfiles() || []
      if (this.profilesAreLoaded(profiles)) {
        break
      }
      await sleep(100)
    }

    this.profilesSettled = true
    this.sync()
  }

  prune(profiles) {
    if (!this.profilesSettled && !this.profilesAreLoaded(profiles)) {
      return false
    }

    const ids = new Set(profiles.map((profile) => profile._id).filter(Boolean))
    if (ids.size === 0) {
      return false
    }

    let changed = false

    for (const id of Object.keys(this.avatars)) {
      if (!ids.has(id)) {
        delete this.avatars[id]
        changed = true
      }
    }

    return changed
  }

  sync() {
    const profiles = FreeTube.data.getProfiles() || []
    if (this.prune(profiles)) {
      this.updateSheet()
      this.save()
    }

    const toggle = [...document.querySelectorAll('nav.topNav .profiles .colorOption')]
      .find((el) => !el.closest('[data-profile-id]'))
    this.paint(toggle, this.activeProfileId())

    document.querySelectorAll('nav.topNav [data-profile-id]').forEach((row) => {
      this.paint(row.querySelector('.colorOption'), row.getAttribute('data-profile-id'))
    })

    managerBubbles().forEach((bubble, index) => {
      this.paint(bubble.querySelector('.bubble'), profiles[index]?._id)
    })

    this.paintSubscribe(profiles)

    if (isProfilesPage()) {
      this.syncEditor()
    } else {
      document.querySelectorAll('.ft-profile-picture-tools').forEach((el) => el.remove())
    }
  }

  paintSubscribe(profiles) {
    const items = [...document.querySelectorAll('.ftSubscribeButton .profileDropdown .profile')]
    const used = new Set()

    items.forEach((item, index) => {
      let id
      if (index === 0) {
        id = profiles[0]?._id || MAIN_PROFILE_ID
      } else {
        const name = item.querySelector('.profileName')?.textContent?.trim()
        const match = profiles.find((profile) => {
          return profile._id !== MAIN_PROFILE_ID && !used.has(profile._id) && profile.name === name
        })
        id = match?._id || null
      }

      if (id) {
        used.add(id)
        this.paint(item.querySelector('.colorOption'), id)
      }
    })
  }

  syncEditor() {
    const circle = previewCircle()
    if (!circle) {
      return
    }

    const creating = isCreatingProfile()
    this.paint(circle, creating ? PENDING_ID : this.currentEditProfileId())
    circle.setAttribute('role', 'button')
    circle.tabIndex = 0
    circle.setAttribute('aria-label', t('camera'))
    circle.title = t('camera')

    this.ensureTools(circle, creating)
  }

  ensureTools(circle, creating) {
    const section = circle.closest('.profilePreviewSection')
    if (!section) {
      return
    }

    let tools = section.querySelector('.ft-profile-picture-tools')
    if (!tools) {
      tools = document.createElement('div')
      tools.className = 'ft-profile-picture-tools'
      tools.innerHTML = `
        <div class="ft-profile-picture-actions">
          <button type="button" class="ft-plugin-button ft-profile-picture-add"></button>
          <button type="button" class="ft-plugin-button secondary ft-profile-picture-remove"></button>
        </div>
        <p class="ft-profile-picture-hint"></p>
        <p class="ft-profile-picture-error" hidden></p>
      `
      circle.after(tools)
    }

    const hasPhoto = Boolean(this.currentPhoto())
    const add = tools.querySelector('.ft-profile-picture-add')
    const remove = tools.querySelector('.ft-profile-picture-remove')
    const hint = tools.querySelector('.ft-profile-picture-hint')

    add.textContent = hasPhoto ? t('change') : t('add')
    remove.textContent = t('remove')
    remove.hidden = !hasPhoto
    hint.textContent = t('hint')
  }

  handleClick(event) {
    const target = event.target
    if (!(target instanceof Element)) {
      return
    }

    const profileRow = target.closest('nav.topNav [data-profile-id]')
    if (profileRow) {
      this.activeId = profileRow.getAttribute('data-profile-id') || this.activeId
    }

    const bubble = target.closest('.routerView .profileList .bubblePadding')
    if (bubble) {
      const list = [...bubble.parentElement.querySelectorAll(':scope > .bubblePadding')]
      const index = list.indexOf(bubble)
      const profiles = FreeTube.data.getProfiles() || []
      this.editingId = profiles[index]?._id || null
    }

    if (target.closest('.ft-profile-picture-remove')) {
      event.preventDefault()
      event.stopPropagation()
      this.removePhoto()
      return
    }

    const preview = target.closest('.profilePreviewSection .colorOption:has(.initial)')
    if (target.closest('.ft-profile-picture-add') || (preview && !target.closest('.btn'))) {
      event.preventDefault()
      this.clearError()
      this.fileInput.click()
      return
    }

    const createBtn = target.closest('.profilePreviewSection .btn')
    if (createBtn && isCreatingProfile() && this.pending && !this.waitingForCreate) {
      const previousIds = new Set((FreeTube.data.getProfiles() || []).map((profile) => profile._id))
      this.waitForNewProfile(previousIds)
    }
  }

  handleKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return
    }

    const target = event.target
    if (!(target instanceof Element)) {
      return
    }

    if (!target.closest('.profilePreviewSection > .colorOption, .profilePreviewSection .colorOption:has(.initial)')) {
      return
    }

    event.preventDefault()
    this.clearError()
    this.fileInput.click()
  }

  clearError() {
    document.querySelectorAll('.ft-profile-picture-error').forEach((el) => {
      el.hidden = true
      el.textContent = ''
    })
  }

  showError(message) {
    document.querySelectorAll('.ft-profile-picture-error').forEach((el) => {
      el.hidden = false
      el.textContent = message
    })
    FreeTube.toast(message)
  }

  async onFileChosen() {
    const file = this.fileInput.files?.[0]
    this.fileInput.value = ''
    if (!file) {
      return
    }

    if (file.size > MAX_SOURCE_BYTES) {
      this.showError(t('tooLarge'))
      return
    }

    const circle = previewCircle()
    const background = circle ? getComputedStyle(circle).backgroundColor : '#808080'

    let dataUrl
    try {
      dataUrl = await compressImage(file, background)
    } catch {
      this.showError(t('badImage'))
      return
    }

    if (!dataUrl) {
      this.showError(t('badImage'))
      return
    }

    if (isCreatingProfile() || !this.currentEditProfileId()) {
      this.pending = dataUrl
    } else {
      this.avatars[this.currentEditProfileId()] = dataUrl
    }

    this.updateSheet()
    const saved = await this.save()
    if (!saved) {
      if (isCreatingProfile()) {
        this.pending = null
      } else {
        delete this.avatars[this.currentEditProfileId()]
      }
      this.updateSheet()
    }

    this.sync()
  }

  async removePhoto() {
    if (isCreatingProfile() || !this.currentEditProfileId()) {
      this.pending = null
    } else {
      delete this.avatars[this.currentEditProfileId()]
    }

    this.updateSheet()
    await this.save()
    this.sync()
  }

  async waitForNewProfile(previousIds) {
    this.waitingForCreate = true
    const pending = this.pending

    try {
      for (let i = 0; i < 40; i++) {
        await sleep(100)
        const added = (FreeTube.data.getProfiles() || []).filter((profile) => !previousIds.has(profile._id))
        if (!added.length) {
          continue
        }

        if (pending && this.pending === pending) {
          this.avatars[added[added.length - 1]._id] = pending
          this.pending = null
          this.updateSheet()
          await this.save()
          this.sync()
        }
        return
      }
    } finally {
      this.waitingForCreate = false
    }
  }
}
