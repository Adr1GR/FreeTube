const PAGE_PATH = '/liked'
const PAGE_HASH = '#/liked'

const THUMB_UP = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>'
const THUMB_DOWN = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z"/></svg>'

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function pathnameOf(path) {
  return String(path || '').split('?')[0] || '/'
}

function isLikedPage(path) {
  const pathname = pathnameOf(path)
  return pathname === PAGE_PATH || pathname.startsWith(`${PAGE_PATH}/`)
}

function channelIdFromHref(href) {
  const path = String(href || '').replace(/^#/, '')
  const match = path.match(/\/channel\/([^/?#]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function formatRelativeTime(timestamp) {
  const delta = Date.now() - Number(timestamp)
  if (!Number.isFinite(delta)) {
    return ''
  }

  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  const seconds = Math.round(delta / 1000)
  const minutes = Math.round(seconds / 60)
  const hours = Math.round(minutes / 60)
  const days = Math.round(hours / 24)
  const months = Math.round(days / 30)
  const years = Math.round(days / 365)

  if (Math.abs(seconds) < 60) {
    return rtf.format(-seconds, 'second')
  }
  if (Math.abs(minutes) < 60) {
    return rtf.format(-minutes, 'minute')
  }
  if (Math.abs(hours) < 24) {
    return rtf.format(-hours, 'hour')
  }
  if (Math.abs(days) < 30) {
    return rtf.format(-days, 'day')
  }
  if (Math.abs(months) < 12) {
    return rtf.format(-months, 'month')
  }
  return rtf.format(-years, 'year')
}

function isWatched(entry) {
  const length = Number(entry?.lengthSeconds) || 0
  const progress = Number(entry?.watchProgress) || 0
  if (length <= 0) {
    return false
  }
  return progress >= Math.max(length - 2, length * 0.9)
}

function progressPercent(entry) {
  const length = Number(entry?.lengthSeconds) || 0
  const progress = Number(entry?.watchProgress) || 0
  if (length <= 0 || progress <= 0) {
    return 0
  }
  return Math.min(100, (progress / length) * 100)
}

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  if (seconds <= 0) {
    return ''
  }

  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
  }
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function thumbnailFor(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
}

function textOf(el) {
  return el?.textContent?.replaceAll(/\s+/g, ' ').trim() || ''
}

function normalizeVideos(raw) {
  const videos = {}
  if (!raw || typeof raw !== 'object') {
    return videos
  }

  for (const [id, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') {
      continue
    }
    const videoId = String(entry.videoId || id || '').trim()
    const rating = entry.rating === 'dislike' ? 'dislike' : entry.rating === 'like' ? 'like' : ''
    if (!videoId || !rating) {
      continue
    }
    videos[videoId] = {
      videoId,
      title: String(entry.title || videoId),
      author: String(entry.author || ''),
      authorId: String(entry.authorId || ''),
      thumbnail: String(entry.thumbnail || thumbnailFor(videoId)),
      lengthSeconds: Math.max(0, Math.floor(Number(entry.lengthSeconds) || 0)),
      rating,
      ratedAt: Number(entry.ratedAt) || Date.now()
    }
  }
  return videos
}

function collectWatchMeta(ui, videoId) {
  const history = FreeTube.data?.getHistory?.() || []
  const hit = history.find((entry) => entry.videoId === videoId) || {}
  const title = textOf(ui.dom.get('player.title')) || hit.title || videoId
  const authorEl = ui.dom.get('player.channelName')
  const author = textOf(authorEl) || hit.author || ''
  const authorHref = authorEl?.closest?.('a')?.getAttribute('href') ||
    ui.dom.get('player.channel')?.querySelector?.('a')?.getAttribute('href') || ''
  const authorId = channelIdFromHref(authorHref) || hit.authorId || ''
  const video = ui.player?.getVideo?.()
  const lengthSeconds = Number.isFinite(video?.duration)
    ? Math.floor(video.duration)
    : (Number(hit.lengthSeconds) || 0)

  return {
    videoId,
    title,
    author,
    authorId,
    thumbnail: hit.thumbnail || thumbnailFor(videoId),
    lengthSeconds
  }
}

function createIconButton(options) {
  const wrap = document.createElement('div')
  wrap.className = 'ftIconButton'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'iconButton ft-likes-icon-button'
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

module.exports = class VideoLikes {
  async start() {
    this.videos = {}
    this.listTab = 'like'
    this.unmounts = []
    this.cleanups = []
    this.nav = null
    this.pageEl = null
    this.actions = null
    this.likeBtn = null
    this.dislikeBtn = null
    this.saving = null

    const saved = await FreeTube.storage.get().catch(() => ({}))
    this.videos = normalizeVideos(saved?.videos)
    this.listTab = saved?.listTab === 'dislike' ? 'dislike' : 'like'

    const ui = pluginUi()
    if (!ui) {
      FreeTube.log('Plugin UI is required')
      return
    }

    this.nav = ui.createNavItem({
      label: 'Liked',
      title: 'Liked',
      href: PAGE_HASH,
      icon: THUMB_UP,
      className: 'ft-likes-nav'
    })
    this.unmounts.push(ui.mount('shell.nav.beforeHistory', this.nav.el))

    this.pageEl = this.buildPage()
    this.unmounts.push(ui.mount('shell.main', this.pageEl))

    this.ensureWatchButtons()
    this.unmounts.push(ui.mount('player.options.start', this.actions))

    this.cleanups.push(ui.onPage('*', (page) => {
      this.syncForPage(page)
    }), ui.dom.onChange(() => {
      this.ensureWatchButtons()
      const page = ui.page()
      if (page.name === 'watch' && page.videoId) {
        this.syncWatchButtons(page.videoId)
      }
    }))

    this.syncForPage(ui.page())
    FreeTube.log('Video Likes started')
  }

  stop() {
    for (const off of this.cleanups) {
      try {
        off()
      } catch { }
    }
    this.cleanups = []
    for (const unmount of this.unmounts) {
      try {
        unmount()
      } catch { }
    }
    this.unmounts = []
    this.pageEl?.remove()
    this.actions?.remove()
    this.nav = null
    this.pageEl = null
    this.actions = null
    this.likeBtn = null
    this.dislikeBtn = null
  }

  ensureWatchButtons() {
    if (this.actions && this.likeBtn && this.dislikeBtn) {
      return
    }

    this.actions = document.createElement('span')
    this.actions.className = 'videoOptionsMobileRow ft-likes-actions'
    this.actions.dataset.ftPlugin = FreeTube.id

    const like = createIconButton({
      title: 'Like',
      icon: THUMB_UP,
      onClick: () => this.toggleRating('like')
    })
    const dislike = createIconButton({
      title: 'Dislike',
      icon: THUMB_DOWN,
      onClick: () => this.toggleRating('dislike')
    })
    like.button.classList.add('ft-likes-like')
    dislike.button.classList.add('ft-likes-dislike')
    this.likeBtn = like.button
    this.dislikeBtn = dislike.button
    this.actions.append(like.wrap, dislike.wrap)
  }

  buildPage() {
    const page = document.createElement('div')
    page.className = 'ft-likes-page'
    page.hidden = true
    page.dataset.ftPlugin = FreeTube.id

    const card = document.createElement('div')
    card.className = 'ft-card card ft-likes-card'

    const heading = document.createElement('h2')
    heading.className = 'ft-likes-heading'
    heading.innerHTML = `${THUMB_UP}<span>Liked</span>`

    const tabs = document.createElement('div')
    tabs.className = 'ft-likes-tabs'
    tabs.setAttribute('role', 'tablist')
    tabs.setAttribute('aria-label', 'Liked and disliked')

    this.likedTab = this.createPageTab('Liked', THUMB_UP, () => this.setListTab('like'))
    this.dislikedTab = this.createPageTab('Disliked', THUMB_DOWN, () => this.setListTab('dislike'))
    tabs.append(this.likedTab, this.dislikedTab)

    this.listEl = document.createElement('div')
    this.listEl.className = 'grid'

    card.append(heading, tabs, this.listEl)
    page.append(card)
    return page
  }

  createPageTab(label, icon, onSelect) {
    const tab = document.createElement('div')
    tab.className = 'ft-likes-tab'
    tab.setAttribute('role', 'tab')
    tab.tabIndex = -1
    tab.innerHTML = `${icon}<span>${label}</span>`
    const svg = tab.querySelector('svg')
    if (svg) {
      svg.classList.add('ft-likes-tab-icon')
      svg.setAttribute('aria-hidden', 'true')
    }
    tab.addEventListener('click', onSelect)
    tab.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onSelect()
      }
    })
    return tab
  }

  setListTab(tab) {
    this.listTab = tab === 'dislike' ? 'dislike' : 'like'
    this.renderPage()
    this.saveState()
  }

  syncForPage(page) {
    const onLiked = isLikedPage(page.path)
    this.nav?.setActive(onLiked)
    if (this.pageEl) {
      this.pageEl.hidden = !onLiked
    }

    if (onLiked) {
      this.renderPage()
    }

    if (page.name === 'watch' && page.videoId) {
      this.ensureWatchButtons()
      this.syncWatchButtons(page.videoId)
    }
  }

  syncWatchButtons(videoId) {
    const rating = this.videos[videoId]?.rating || ''
    this.setButtonState(this.likeBtn, rating === 'like')
    this.setButtonState(this.dislikeBtn, rating === 'dislike')
  }

  setButtonState(button, on) {
    if (!button) {
      return
    }
    button.classList.toggle('is-on', on)
    button.setAttribute('aria-pressed', on ? 'true' : 'false')
  }

  async toggleRating(rating) {
    const ui = pluginUi()
    const videoId = ui?.page?.().videoId
    if (!videoId) {
      return
    }

    const current = this.videos[videoId]
    if (current?.rating === rating) {
      delete this.videos[videoId]
    } else {
      const meta = collectWatchMeta(ui, videoId)
      this.videos[videoId] = {
        ...meta,
        rating,
        ratedAt: Date.now()
      }
    }

    this.syncWatchButtons(videoId)
    if (isLikedPage(ui.page().path)) {
      this.renderPage()
    }
    await this.saveState()
  }

  renderPage() {
    if (!this.listEl || !this.likedTab || !this.dislikedTab) {
      return
    }

    const tab = this.listTab === 'dislike' ? 'dislike' : 'like'
    this.likedTab.classList.toggle('selectedTab', tab === 'like')
    this.dislikedTab.classList.toggle('selectedTab', tab === 'dislike')
    this.likedTab.setAttribute('aria-selected', tab === 'like' ? 'true' : 'false')
    this.dislikedTab.setAttribute('aria-selected', tab === 'dislike' ? 'true' : 'false')
    this.likedTab.tabIndex = tab === 'like' ? 0 : -1
    this.dislikedTab.tabIndex = tab === 'dislike' ? 0 : -1

    const items = Object.values(this.videos)
      .filter((entry) => entry.rating === tab)
      .sort((a, b) => (b.ratedAt || 0) - (a.ratedAt || 0))

    const historyById = new Map()
    for (const entry of FreeTube.data?.getHistory?.() || []) {
      if (entry?.videoId) {
        historyById.set(entry.videoId, entry)
      }
    }

    this.listEl.replaceChildren()

    if (items.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'message'
      empty.textContent = tab === 'dislike'
        ? "You haven't disliked any videos yet."
        : "You haven't liked any videos yet."
      this.listEl.append(empty)
      return
    }

    for (const entry of items) {
      this.listEl.append(this.createCard(entry, historyById.get(entry.videoId)))
    }
  }

  createCard(entry, historyEntry) {
    const card = document.createElement('div')
    card.className = 'ft-list-video ft-list-item list result'
    if (isWatched(historyEntry)) {
      card.classList.add('watched')
    }

    const thumb = document.createElement('div')
    thumb.className = 'videoThumbnail'

    const link = document.createElement('a')
    link.className = 'thumbnailLink'
    link.href = `#/watch/${encodeURIComponent(entry.videoId)}`
    link.tabIndex = -1

    const img = document.createElement('img')
    img.className = 'thumbnailImage'
    img.src = entry.thumbnail || thumbnailFor(entry.videoId)
    img.alt = ''
    img.loading = 'lazy'
    link.append(img)
    thumb.append(link)

    if (isWatched(historyEntry)) {
      const watched = document.createElement('div')
      watched.className = 'videoWatched'
      watched.textContent = 'Watched'
      thumb.append(watched)
    }

    const duration = formatDuration(entry.lengthSeconds || historyEntry?.lengthSeconds)
    if (duration) {
      const badge = document.createElement('div')
      badge.className = 'videoDuration'
      badge.textContent = duration
      thumb.append(badge)
    }

    const percent = progressPercent(historyEntry)
    if (percent > 0) {
      const bar = document.createElement('div')
      bar.className = 'watchedProgressBar'
      bar.style.inlineSize = `${percent}%`
      thumb.append(bar)
    }

    const info = document.createElement('div')
    info.className = 'info'

    const title = document.createElement('a')
    title.className = 'title'
    title.href = `#/watch/${encodeURIComponent(entry.videoId)}`
    const heading = document.createElement('h3')
    heading.className = 'h3Title'
    heading.dir = 'auto'
    heading.textContent = entry.title || entry.videoId
    title.append(heading)

    const line = document.createElement('div')
    line.className = 'infoLine'

    if (entry.author) {
      const channel = document.createElement(entry.authorId ? 'a' : 'span')
      channel.className = 'channelName'
      channel.dir = 'auto'
      channel.textContent = entry.author
      if (entry.authorId) {
        channel.href = `#/channel/${encodeURIComponent(entry.authorId)}`
      }
      line.append(channel)
    }

    const when = formatRelativeTime(entry.ratedAt)
    if (when) {
      const time = document.createElement('span')
      time.className = 'uploadedTime'
      time.textContent = ` • ${when}`
      line.append(time)
    }

    info.append(title)
    if (line.childNodes.length > 0) {
      info.append(line)
    }

    card.append(thumb, info)
    return card
  }

  async saveState() {
    const run = async () => {
      const current = await FreeTube.storage.get().catch(() => ({}))
      await FreeTube.storage.set({
        ...(current && typeof current === 'object' ? current : {}),
        videos: this.videos,
        listTab: this.listTab
      })
    }

    this.saving = (this.saving || Promise.resolve()).then(run, run)
    return this.saving
  }
}
