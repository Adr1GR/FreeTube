const COUNT_SUFFIX = /(\d[\d.,]*(?:\s*[KMBkmb])?)\s*$/

let historyFilter = 'all'
let notifiedPath = ''

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function watchElements() {
  const ui = pluginUi()
  if (ui?.dom?.get) {
    const row = ui.dom.get('player.channel')
    const name = ui.dom.get('player.channelName')
    const subscribe = ui.dom.get('player.subscribe')
    const button = ui.dom.get('player.subscribeButton')
    if (row && name) {
      return { row, name, subscribe, button }
    }
  }

  const info = document.querySelector('.watchVideoInfo')
  if (!info) {
    return null
  }

  return {
    row: info.querySelector('.profileRow'),
    name: info.querySelector('.channelName'),
    subscribe: info.querySelector('.ftSubscribeButton'),
    button: info.querySelector('.subscribeButton')
  }
}

function splitCount(text) {
  const raw = String(text || '').replaceAll(/\s+/g, ' ').trim()
  const match = raw.match(/^(.*?)\s+(\d[\d.,]*(?:\s*[KMBkmb])?)$/)
  let label = match?.[1] ? match[1].trim() : raw
  const count = match?.[2] && COUNT_SUFFIX.test(match[2])
    ? match[2].replaceAll(/\s+/g, '')
    : ''

  const words = label.split(/\s+/).filter(Boolean)
  if (words.length >= 2 && words[0].toLowerCase() === words[1].toLowerCase()) {
    label = words[0]
  }

  return { label, count }
}

function formatSubscribers(count) {
  const lang = (document.documentElement.lang || 'en').slice(0, 2)
  const labels = {
    de: `${count} Abonnenten`,
    es: `${count} suscriptores`,
    fr: `${count} abonnés`,
    it: `${count} iscritti`,
    pt: `${count} inscritos`
  }

  return labels[lang] || `${count} subscribers`
}

function channelIdFrom(nameEl) {
  const href = nameEl?.getAttribute?.('href') ||
    nameEl?.closest?.('a')?.getAttribute?.('href') ||
    ''
  const match = String(href).replace(/^#/, '').match(/\/channel\/([^/?#]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function isSubscribed(channelId) {
  if (!channelId || typeof FreeTube.data?.getSubscriptions !== 'function') {
    return false
  }

  try {
    return FreeTube.data.getSubscriptions().some((channel) => channel?.id === channelId)
  } catch {
    return false
  }
}

function ensureCountEl(nameEl) {
  const parent = nameEl.parentElement
  if (!parent) {
    return null
  }

  let countEl = parent.querySelector('[data-yt-sub-count]')
  if (!countEl) {
    countEl = document.createElement('span')
    countEl.className = 'yt-subscriber-count'
    countEl.setAttribute('data-yt-sub-count', '1')
    nameEl.after(countEl)
  }

  return countEl
}

function sync() {
  const els = watchElements()
  if (els?.row && els.name) {
    els.row.classList.add('yt-channel-row')

    const parsed = splitCount(els.button?.textContent)
    if (els.button) {
      els.button.setAttribute('data-yt-action', parsed.label || els.button.textContent.trim())
    }

    const countEl = ensureCountEl(els.name)
    if (countEl) {
      if (parsed.count) {
        countEl.textContent = formatSubscribers(parsed.count)
        countEl.hidden = false
      } else {
        countEl.textContent = ''
        countEl.hidden = true
      }
    }

    if (els.subscribe) {
      els.subscribe.setAttribute(
        'data-yt-subscribed',
        isSubscribed(channelIdFrom(els.name)) ? '1' : '0'
      )
    }
  }

  syncActionButtons()
  syncPageTitle()
  syncComments()
  cleanupLikesPage()
  if (routeKey() === 'playlists') {
    syncPlaylistsPage()
  }
  if (routeKey() === 'history') {
    syncHistoryPage()
  }
}

function langCode() {
  return (document.documentElement.lang || 'en').slice(0, 2)
}

function rememberPath(path) {
  if (typeof path !== 'string' || path.length === 0) {
    return
  }

  const clean = (path.split('?')[0] || '/').replace(/\/+$/, '') || '/'
  notifiedPath = clean.startsWith('/') ? clean : `/${clean}`
}

function currentPath() {
  if (notifiedPath) {
    return notifiedPath
  }

  const raw = String(window.location.hash || '').replace(/^#/, '')
  const path = (raw.split('?')[0] || '/').replace(/\/+$/, '') || '/'
  return path.startsWith('/') ? path : `/${path}`
}

function routeKey(path) {
  const value = path || currentPath()
  const segment = value.replace(/^\//, '').split('/')[0] || ''
  if (segment === 'userplaylists') {
    return 'playlists'
  }
  if (segment === 'subscribedchannels') {
    return 'channels'
  }
  if (value === '/' || segment === 'subscriptions' || segment === '') {
    return 'subscriptions'
  }
  return segment
}

function pageTitleFor(path) {
  const segment = path.replace(/^\//, '').split('/')[0] || ''
  const es = langCode() === 'es'
  const names = {
    '': es ? 'Home' : 'Home',
    subscriptions: 'Home',
    subscribedchannels: es ? 'Canales' : 'Channels',
    trending: es ? 'Tendencias' : 'Trending',
    popular: es ? 'Popular' : 'Popular',
    userplaylists: es ? 'Listas' : 'Playlists',
    history: es ? 'Historial' : 'History',
    settings: es ? 'Ajustes' : 'Settings',
    about: es ? 'Acerca de' : 'About',
    search: es ? 'Búsqueda' : 'Search',
    liked: es ? 'Me gusta' : 'Liked'
  }

  if (path.startsWith('/settings/profile')) {
    return es ? 'Perfiles' : 'Profiles'
  }

  return Object.prototype.hasOwnProperty.call(names, segment) ? names[segment] : ''
}

function ensurePageTitleEl() {
  const logo = document.querySelector('.topNav a.logo, .topNav .logo')
  if (!logo) {
    return null
  }

  let el = document.querySelector('.yt-page-title')
  if (!el) {
    el = document.createElement('span')
    el.className = 'yt-page-title'
    logo.after(el)
  } else if (el.previousElementSibling !== logo) {
    logo.after(el)
  }

  return el
}

function syncPageTitle() {
  const path = currentPath()
  const title = pageTitleFor(path)
  const key = routeKey(path)
  const el = ensurePageTitleEl()
  const hideChromeTitle = key === 'playlists' || key === 'history'

  if (el) {
    el.textContent = title
    el.hidden = !title || hideChromeTitle
  }

  if (key) {
    document.body.setAttribute('data-yt-route', key)
  } else {
    document.body.removeAttribute('data-yt-route')
  }

  if (title) {
    document.body.setAttribute('data-yt-page', title)
    document.body.setAttribute('data-yt-hide-page-heading', '1')
  } else {
    document.body.removeAttribute('data-yt-page')
    document.body.removeAttribute('data-yt-hide-page-heading')
  }
}

function formatRepliesLabel(count) {
  const es = langCode() === 'es'
  if (count === '1') {
    return es ? '1 respuesta' : '1 reply'
  }

  return es ? `${count} respuestas` : `${count} replies`
}

const AVATAR_COLORS = [
  '#c2185b', '#7b1fa2', '#512da8', '#303f9f', '#1976d2',
  '#0288d1', '#0097a7', '#00796b', '#388e3c', '#689f38',
  '#f57c00', '#e64a19', '#5d4037', '#455a64', '#d81b60',
  '#8e24aa', '#3949ab', '#1e88e5', '#00acc1', '#43a047'
]

function avatarColor(key) {
  const value = String(key || '')
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function avatarLetter(el) {
  const author = el.closest('.comment')?.querySelector('.commentAuthor')?.textContent || ''
  const match = author.replace(/^@/, '').match(/[0-9A-Za-zÀ-ÿ]/)
  if (match) {
    return match[0].toUpperCase()
  }

  const fallback = el.textContent.trim()
  return fallback ? fallback.charAt(0).toUpperCase() : '?'
}

function syncCommentAvatars() {
  document.querySelectorAll('.commentThumbnailHidden').forEach((el) => {
    const href = el.closest('a')?.getAttribute('href') || ''
    const key = href.replace(/^#/, '') || el.textContent.trim()
    const color = avatarColor(key)
    const letter = avatarLetter(el)
    if (el.textContent.trim() !== letter) {
      el.textContent = letter
    }
    if (el.dataset.ytAvatar === color) {
      return
    }
    el.dataset.ytAvatar = color
    el.style.setProperty('--yt-avatar', color)
  })
}

function syncRepliesLabel(el) {
  const text = el.textContent.replaceAll(/\s+/g, ' ').trim()
  const match = text.match(/~?(\d[\d.,]*)/)
  if (match) {
    el.dataset.ytReplyCount = match[1]
  }

  const count = el.dataset.ytReplyCount
  if (!count) {
    return
  }

  el.dataset.ytReplies = formatRepliesLabel(count)
}

function syncComments() {
  document.querySelectorAll('.yt-comment-dislike').forEach((node) => node.remove())
  document.querySelectorAll('.commentMoreReplies').forEach(syncRepliesLabel)
  syncCommentAvatars()
}

function playlistIdFromHref(href) {
  const path = String(href || '').replace(/^#/, '')
  const match = path.match(/\/playlist\/([^/?#]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function playlistHref(href) {
  const value = String(href || '').trim()
  if (!value) {
    return '#'
  }
  if (value.startsWith('#') || /^(?:https?:|mailto:)/i.test(value)) {
    return value
  }
  return `#${value.startsWith('/') ? value : `/${value}`}`
}

function formatPlaylistUpdated(timestamp) {
  const time = Number(timestamp)
  if (!Number.isFinite(time) || time <= 0) {
    return ''
  }

  const es = langCode() === 'es'
  const delta = Date.now() - time
  const day = 24 * 60 * 60 * 1000

  if (delta < day) {
    return es ? 'Actualizada hoy' : 'Updated today'
  }
  if (delta < day * 2) {
    return es ? 'Actualizada ayer' : 'Updated yesterday'
  }

  const days = Math.max(2, Math.round(delta / day))
  if (days < 30) {
    return es ? `Actualizada hace ${days} días` : `Updated ${days} days ago`
  }

  const months = Math.max(1, Math.round(days / 30))
  if (months < 12) {
    if (es) {
      return months === 1 ? 'Actualizada hace 1 mes' : `Actualizada hace ${months} meses`
    }
    return months === 1 ? 'Updated 1 month ago' : `Updated ${months} months ago`
  }

  const years = Math.max(1, Math.round(days / 365))
  if (es) {
    return years === 1 ? 'Actualizada hace 1 año' : `Actualizada hace ${years} años`
  }
  return years === 1 ? 'Updated 1 year ago' : `Updated ${years} years ago`
}

function formatVideoCountLabel(count) {
  const es = langCode() === 'es'
  const n = Math.max(0, Math.floor(Number(count) || 0))
  if (n === 1) {
    return es ? '1 vídeo' : '1 video'
  }
  return es ? `${n} vídeos` : `${n} videos`
}

function isPluginOverlayCard(el) {
  return Boolean(el?.closest?.('.ft-likes-page, .ft-anki-modal'))
}

function mainPageCard() {
  const nodes = document.querySelectorAll('[role="main"] .ft-card, .routerView .ft-card')
  for (const el of nodes) {
    if (el.hidden || el.closest('[hidden]') || isPluginOverlayCard(el)) {
      continue
    }
    return el
  }
  return null
}

function pageElFor(route, key) {
  if (routeKey() !== route) {
    return null
  }

  const el = pluginUi()?.dom?.get(`${key}.page`) ||
    document.querySelector(`[data-ftui="${key}.page"]`) ||
    mainPageCard()
  if (!el || isPluginOverlayCard(el) || el.hidden || el.closest('[hidden]')) {
    return null
  }
  return el
}

function playlistsPageEl() {
  return pageElFor('playlists', 'playlists')
}

function ensurePlaylistMeta(card, playlist, href) {
  const info = card.querySelector('.info')
  if (!info) {
    return
  }

  const infoLine = card.querySelector('.infoLine')
  const channelName = infoLine?.querySelector('.channelName')
  if (infoLine && !(channelName?.textContent || '').trim()) {
    infoLine.hidden = true
  }

  let meta = card.querySelector('.yt-playlist-meta')
  if (!meta) {
    meta = document.createElement('div')
    meta.className = 'yt-playlist-meta'
    if (infoLine) {
      infoLine.after(meta)
    } else {
      info.append(meta)
    }
  }

  const es = langCode() === 'es'
  const count = Array.isArray(playlist?.videos) ? playlist.videos.length : Number(card.querySelector('.videoCountContainer .inner > div')?.textContent) || 0
  const key = `${playlist?._id || href}|${count}|${playlist?.lastUpdatedAt || ''}|${es ? 'es' : 'en'}`
  if (meta.dataset.ytKey === key) {
    return
  }
  meta.dataset.ytKey = key

  const privacy = document.createElement('p')
  privacy.className = 'yt-playlist-privacy'
  privacy.textContent = es ? 'Privada • Lista' : 'Private • Playlist'

  const updatedText = formatPlaylistUpdated(playlist?.lastUpdatedAt)
  const updated = document.createElement('p')
  updated.className = 'yt-playlist-updated'
  updated.textContent = updatedText
  updated.hidden = !updatedText

  const view = document.createElement('a')
  view.className = 'yt-playlist-view'
  view.href = playlistHref(href)
  view.textContent = es ? 'Ver lista completa' : 'View full playlist'

  meta.replaceChildren(privacy, updated, view)
}

function syncPlaylistsPage() {
  const page = playlistsPageEl()
  if (!page) {
    return
  }

  const playlists = typeof FreeTube.data?.getPlaylists === 'function'
    ? FreeTube.data.getPlaylists()
    : []
  const byId = new Map()
  for (const playlist of Array.isArray(playlists) ? playlists : []) {
    if (playlist?._id) {
      byId.set(playlist._id, playlist)
    }
  }

  for (const card of page.querySelectorAll('.ft-list-item')) {
    const link = card.querySelector('a.title, a.thumbnailLink')
    const href = link?.getAttribute('href') || ''
    const id = playlistIdFromHref(href)
    const playlist = byId.get(id)
    const countEl = card.querySelector('.videoCountContainer .inner > div:first-child')
    const count = Array.isArray(playlist?.videos)
      ? playlist.videos.length
      : Number(countEl?.textContent) || 0

    if (countEl) {
      countEl.dataset.ytCountLabel = formatVideoCountLabel(count)
    }

    ensurePlaylistMeta(card, playlist, href)
  }

  const sort = page.querySelector('.sortSelect select')
  const sortLabel = page.querySelector('.sortSelect .select-label')
  if (sort && sortLabel) {
    const selected = sort.options[sort.selectedIndex]?.textContent?.trim()
    if (selected) {
      sortLabel.setAttribute('data-yt-sort', selected)
    }
  }
}

function historyPageEl() {
  return pageElFor('history', 'history')
}

function cleanupLikesPage() {
  const page = document.querySelector('.ft-likes-page')
  if (!page) {
    return
  }

  page.querySelectorAll('.yt-history-chips, .yt-history-day, .yt-history-aside, .yt-history-tools').forEach((node) => {
    node.remove()
  })
  page.querySelectorAll('.yt-playlist-meta').forEach((node) => node.remove())
  page.querySelectorAll('.infoLine[hidden]').forEach((node) => {
    node.removeAttribute('hidden')
  })
  page.querySelectorAll('[data-yt-heading]').forEach((node) => {
    node.removeAttribute('data-yt-heading')
  })
  page.querySelectorAll('[data-yt-count-label]').forEach((node) => {
    node.removeAttribute('data-yt-count-label')
  })
  page.querySelectorAll('.grid > [hidden], .list > [hidden]').forEach((node) => {
    node.hidden = false
  })
}

function videoIdFromHref(href) {
  const path = String(href || '').replace(/^#/, '')
  const match = path.match(/\/watch\/([^/?#]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function isShortEntry(entry) {
  const length = Number(entry?.lengthSeconds)
  return Number.isFinite(length) && length > 0 && length <= 60
}

function formatHistoryDay(timestamp) {
  const time = Number(timestamp)
  if (!Number.isFinite(time) || time <= 0) {
    return ''
  }

  const es = langCode() === 'es'
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const watched = new Date(time)
  const start = new Date(watched.getFullYear(), watched.getMonth(), watched.getDate())
  const diffDays = Math.round((today.getTime() - start.getTime()) / 86400000)

  if (diffDays <= 0) {
    return es ? 'Hoy' : 'Today'
  }
  if (diffDays === 1) {
    return es ? 'Ayer' : 'Yesterday'
  }
  if (diffDays < 7) {
    const names = es
      ? ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
      : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    return names[start.getDay()]
  }

  return start.toLocaleDateString(es ? 'es' : 'en', {
    month: 'short',
    day: 'numeric',
    year: start.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
  })
}

function historyByVideoId() {
  const list = typeof FreeTube.data?.getHistory === 'function'
    ? FreeTube.data.getHistory()
    : []
  const map = new Map()
  for (const entry of Array.isArray(list) ? list : []) {
    if (entry?.videoId) {
      map.set(entry.videoId, entry)
    }
  }
  return map
}

function ensureHistoryChips(page) {
  const heading = page.querySelector(':scope > h2')
  let chips = page.querySelector(':scope > .yt-history-chips')
  const es = langCode() === 'es'

  if (!chips) {
    chips = document.createElement('div')
    chips.className = 'yt-history-chips'
    chips.setAttribute('role', 'tablist')
    const items = [
      ['all', es ? 'Todos' : 'All'],
      ['videos', es ? 'Vídeos' : 'Videos'],
      ['shorts', 'Shorts']
    ]
    for (const [id, label] of items) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'yt-history-chip'
      button.setAttribute('data-yt-chip', id)
      button.textContent = label
      chips.append(button)
    }
    chips.addEventListener('click', (event) => {
      const button = event.target.closest('[data-yt-chip]')
      if (!button) {
        return
      }
      historyFilter = button.getAttribute('data-yt-chip') || 'all'
      syncHistoryPage()
    })
    if (heading) {
      heading.after(chips)
    } else {
      page.prepend(chips)
    }
  }

  chips.querySelectorAll('[data-yt-chip]').forEach((button) => {
    button.classList.toggle('is-on', button.getAttribute('data-yt-chip') === historyFilter)
  })
}

function restoreHistoryControls(page) {
  const aside = page.querySelector(':scope > .yt-history-aside')
  if (!aside) {
    return
  }

  const heading = page.querySelector(':scope > h2')
  const chips = page.querySelector(':scope > .yt-history-chips')
  const search = aside.querySelector('.ft-input-component')
  const options = aside.querySelector('.optionsRow')
  const after = chips || heading

  if (search) {
    if (after) {
      after.after(search)
    } else {
      page.prepend(search)
    }
  }

  if (options) {
    const anchor = page.querySelector(':scope > .ft-input-component') || after
    if (anchor) {
      anchor.after(options)
    } else {
      page.prepend(options)
    }
  }
}

function ensureHistoryAside(page) {
  restoreHistoryControls(page)

  const es = langCode() === 'es'
  let aside = page.querySelector(':scope > .yt-history-aside')
  if (!aside) {
    aside = document.createElement('div')
    aside.className = 'yt-history-aside'
    page.append(aside)
  }

  let tools = aside.querySelector('.yt-history-tools')
  if (!tools) {
    tools = document.createElement('nav')
    tools.className = 'yt-history-tools'
    aside.append(tools)
  }

  const paused = FreeTube.data?.getSettings?.()?.rememberHistory === false
  const rows = [
    ['clear', 'trash', es ? 'Borrar todo el historial' : 'Clear all watch history'],
    ['pause', 'pause', paused
      ? (es ? 'Reanudar el historial' : 'Resume watch history')
      : (es ? 'Pausar el historial' : 'Pause watch history')],
    ['manage', 'gear', es ? 'Administrar el historial' : 'Manage all history']
  ]

  const key = rows.map((row) => row.join(':')).join('|')
  if (tools.dataset.ytKey !== key) {
    tools.dataset.ytKey = key
    tools.replaceChildren()
    for (const [id, icon, label] of rows) {
      const link = document.createElement('a')
      link.className = 'yt-history-tool'
      link.setAttribute('data-yt-tool', id)
      link.href = '#/settings'
      const mark = document.createElement('span')
      mark.className = 'yt-history-tool-icon'
      mark.setAttribute('data-icon', icon)
      mark.setAttribute('aria-hidden', 'true')
      const text = document.createElement('span')
      text.textContent = label
      link.append(mark, text)
      tools.append(link)
    }
  }

  const sort = page.querySelector('.sortSelect select')
  const sortLabel = page.querySelector('.sortSelect .select-label')
  if (sort && sortLabel) {
    const selected = sort.options[sort.selectedIndex]?.textContent?.trim()
    if (selected) {
      sortLabel.setAttribute('data-yt-sort', selected)
    }
  }

  return aside
}

function applyHistoryFilter(listEl, byId) {
  if (!listEl) {
    return
  }

  for (const wrap of listEl.children) {
    if (wrap.classList.contains('yt-history-day')) {
      continue
    }

    const card = wrap.querySelector('.ft-list-item') || (wrap.classList.contains('ft-list-item') ? wrap : null)
    if (!card) {
      continue
    }

    const id = card.getAttribute('data-ftui-video-id') ||
      videoIdFromHref(card.querySelector('a.title, a.thumbnailLink')?.getAttribute('href'))
    const entry = byId.get(id)
    const short = isShortEntry(entry)
    const hide = historyFilter === 'shorts' ? !short : historyFilter === 'videos' ? short : false
    if (wrap.hidden !== hide) {
      wrap.hidden = hide
    }
  }
}

function syncHistoryDays(listEl, byId) {
  if (!listEl) {
    return
  }

  const keep = new Set()
  let lastKey = ''

  for (const wrap of [...listEl.children]) {
    if (wrap.classList.contains('yt-history-day')) {
      continue
    }
    if (wrap.hidden) {
      const stray = wrap.previousElementSibling
      if (stray?.classList.contains('yt-history-day') && !keep.has(stray)) {
        stray.remove()
      }
      continue
    }

    const card = wrap.querySelector('.ft-list-item') || (wrap.classList.contains('ft-list-item') ? wrap : null)
    const id = card?.getAttribute('data-ftui-video-id') ||
      videoIdFromHref(card?.querySelector('a.title, a.thumbnailLink')?.getAttribute('href'))
    const entry = byId.get(id)
    const label = formatHistoryDay(entry?.timeWatched)
    if (!label) {
      continue
    }

    const key = label
    if (key === lastKey) {
      const prev = wrap.previousElementSibling
      if (prev?.classList.contains('yt-history-day') && !keep.has(prev)) {
        prev.remove()
      }
      continue
    }

    lastKey = key
    let header = wrap.previousElementSibling
    if (!header?.classList.contains('yt-history-day') || header.dataset.ytDay !== key) {
      if (header?.classList.contains('yt-history-day') && !keep.has(header)) {
        header.remove()
      }
      header = document.createElement('h3')
      header.className = 'yt-history-day'
      header.dataset.ytDay = key
      header.textContent = label
      wrap.before(header)
    } else if (header.textContent !== label) {
      header.textContent = label
    }
    keep.add(header)
  }

  listEl.querySelectorAll(':scope > .yt-history-day').forEach((header) => {
    if (!keep.has(header)) {
      header.remove()
    }
  })
}

function syncHistoryPage() {
  const page = historyPageEl()
  if (!page) {
    return
  }

  const es = langCode() === 'es'
  const heading = page.querySelector(':scope > h2')
  if (heading) {
    heading.setAttribute('data-yt-heading', es ? 'Historial' : 'Watch history')
  }

  ensureHistoryChips(page)
  ensureHistoryAside(page)

  const listEl = page.querySelector(':scope > .grid, :scope > .list')
  const byId = historyByVideoId()
  applyHistoryFilter(listEl, byId)
  syncHistoryDays(listEl, byId)
}

function actionLabel(button) {
  if (button.classList.contains('ft-likes-like') || button.classList.contains('ft-likes-dislike')) {
    return ''
  }

  const title = `${button.getAttribute('title') || ''} ${button.getAttribute('aria-label') || ''}`.toLowerCase()
  const es = langCode() === 'es'

  if (/share|compart/.test(title)) {
    return es ? 'Compartir' : 'Share'
  }
  if (/playlist|lista/.test(title)) {
    return es ? 'Añadir a lista' : 'Add to playlist'
  }
  if (/bookmark|watch later/.test(title)) {
    return es ? 'Guardar' : 'Save'
  }

  return ''
}

function syncActionButtons() {
  const buttons = document.querySelectorAll('.watchVideoInfo .videoOptions .iconButton')
  for (const button of buttons) {
    const label = actionLabel(button)
    if (label) {
      button.setAttribute('data-yt-label', label)
    } else {
      button.removeAttribute('data-yt-label')
    }
  }
}

module.exports = class YoutubeThemePlugin {
  start() {
    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.attachUi()
      }
    })
    this.offThemesReady = FreeTube.on('themes-ready', () => sync())
    this.offRoute = FreeTube.on('route-change', (route) => {
      rememberPath(route?.path)
      sync()
    })
    this.observer = new MutationObserver(() => {
      if (this.raf) {
        return
      }

      this.raf = window.requestAnimationFrame(() => {
        this.raf = 0
        sync()
      })
    })
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    })
    this.attachUi()
    rememberPath(currentPath())
    sync()
  }

  attachUi() {
    this.offPage?.()
    this.offHistory?.()
    this.offDom?.()

    const ui = pluginUi()
    this.offPage = ui?.onPage?.('*', () => sync())
    this.offDom = ui?.dom?.onChange?.(() => sync())
  }

  stop() {
    this.offPage?.()
    this.offHistory?.()
    this.offDom?.()
    this.offRoute?.()
    this.offPluginStarted?.()
    this.offThemesReady?.()
    this.observer?.disconnect()
    this.observer = null
    if (this.raf) {
      window.cancelAnimationFrame(this.raf)
      this.raf = 0
    }

    document.querySelectorAll('[data-yt-sub-count]').forEach((node) => node.remove())
    document.querySelectorAll('.yt-channel-row').forEach((node) => {
      node.classList.remove('yt-channel-row')
    })
    document.querySelectorAll('[data-yt-action]').forEach((node) => {
      node.removeAttribute('data-yt-action')
    })
    document.querySelectorAll('[data-yt-subscribed]').forEach((node) => {
      node.removeAttribute('data-yt-subscribed')
    })
    document.querySelectorAll('[data-yt-label]').forEach((node) => {
      node.removeAttribute('data-yt-label')
    })
    document.querySelectorAll('[data-yt-sort]').forEach((node) => {
      node.removeAttribute('data-yt-sort')
    })
    document.querySelectorAll('[data-yt-count-label]').forEach((node) => {
      node.removeAttribute('data-yt-count-label')
    })
    document.querySelectorAll('.yt-playlist-meta').forEach((node) => node.remove())
    document.querySelectorAll('.infoLine[hidden]').forEach((node) => {
      if (node.closest('.ft-list-item')) {
        node.removeAttribute('hidden')
      }
    })
    document.querySelectorAll('.yt-history-aside').forEach((aside) => {
      const page = aside.parentElement
      if (page) {
        ;[...aside.children].forEach((child) => {
          if (child.classList.contains('yt-history-tools')) {
            return
          }
          page.insertBefore(child, aside)
        })
      }
      aside.remove()
    })
    document.querySelectorAll('.yt-history-chips, .yt-history-day').forEach((node) => node.remove())
    document.querySelectorAll('[data-yt-heading]').forEach((node) => {
      node.removeAttribute('data-yt-heading')
    })
    document.querySelectorAll('.routerView .ft-card > .grid > [hidden], .routerView .ft-card > .list > [hidden]').forEach((node) => {
      node.hidden = false
    })
    historyFilter = 'all'
    document.querySelectorAll('.yt-comment-dislike').forEach((node) => node.remove())
    document.querySelectorAll('[data-yt-replies]').forEach((node) => {
      node.removeAttribute('data-yt-replies')
      node.removeAttribute('data-yt-reply-count')
    })
    document.querySelectorAll('.yt-page-title').forEach((node) => node.remove())
    document.body.removeAttribute('data-yt-page')
    document.body.removeAttribute('data-yt-route')
    document.body.removeAttribute('data-yt-hide-page-heading')
    notifiedPath = ''
  }
}
