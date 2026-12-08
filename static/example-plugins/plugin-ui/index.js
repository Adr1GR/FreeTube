function applyCueStyle(el, style) {
  if (!el || !style || typeof style !== 'object') {
    return
  }

  for (const [key, value] of Object.entries(style)) {
    el.style[key] = value == null ? '' : String(value)
  }
}

function createVideoPreview(options = {}) {
  const wrap = document.createElement('div')
  wrap.className = 'ft-plugin-ui-preview'
  wrap.setAttribute('data-ft-plugin-ui', 'preview')

  const label = document.createElement('p')
  label.className = 'ft-plugin-ui-preview-label'
  label.textContent = typeof options.label === 'string' && options.label.length > 0
    ? options.label
    : 'Preview'

  const frame = document.createElement('div')
  frame.className = 'ft-plugin-ui-preview-frame'
  frame.setAttribute('aria-hidden', 'true')

  const cue = document.createElement('div')
  cue.className = 'ft-plugin-ui-preview-cue'
  cue.textContent = typeof options.sample === 'string' && options.sample.length > 0
    ? options.sample
    : 'Aa'

  frame.appendChild(cue)
  wrap.appendChild(label)
  wrap.appendChild(frame)
  applyCueStyle(cue, options.style)

  return {
    el: wrap,
    setCueStyle(style) {
      applyCueStyle(cue, style)
    },
    setSample(text) {
      if (typeof text === 'string') {
        cue.textContent = text
      }
    },
    destroy() {
      wrap.remove()
    }
  }
}

function createPreview(options = {}) {
  const preview = createVideoPreview(options)
  const scope = `ftui-preview-${Math.random().toString(36).slice(2, 10)}`
  preview.el.classList.add(scope)
  const styleEl = document.createElement('style')
  preview.el.prepend(styleEl)

  preview.setCss = (css) => {
    if (typeof css !== 'string') {
      styleEl.textContent = ''
      return
    }
    styleEl.textContent = css.replaceAll('&', `.${scope}`)
  }

  if (typeof options.css === 'string') {
    preview.setCss(options.css)
  }

  return preview
}

const FTUI_KEY = 'data-ftui'
const FTUI_ROLE = 'data-ftui-role'
const FTUI_OWNED = 'data-ftui-owned'
const FTUI_SET_ID = 'data-ftui-set-id'
const ID_PREFIX = 'ftui-'

const MOUNT_SLOTS = {
  'player.title.after': { key: 'player.title', where: 'after' },
  'player.options': { key: 'player.options', where: 'append' },
  'player.options.start': { key: 'player.options', where: 'prepend' },
  'player.controls': { key: 'player.controlsBar', where: 'append' },
  'player.controls.start': { key: 'player.controlsBar', where: 'prepend' },
  'player.overlay': { key: 'player.overlay', where: 'append' },
  'subscriptions.feed': { key: 'subscriptions.list', fallback: 'subscriptions.page', where: 'prepend' },
  'shell.topnav': { key: 'shell.topnav', where: 'append' },
  'shell.main': { key: 'shell.main', where: 'prepend' },
  'shell.nav.beforeHistory': {
    selector: '.sideNav .inner > a.navOption[href*="history"]',
    fallbackSelector: '.sideNav .inner > hr',
    where: 'before'
  }
}

function keyToId(key) {
  return ID_PREFIX + String(key).replaceAll(/[^A-Za-z0-9_-]+/g, '-')
}

function currentPath() {
  const raw = String(window.location.hash || '').replace(/^#/, '')
  const path = (raw.split('?')[0] || '/').replace(/\/+$/, '') || '/'
  return path.startsWith('/') ? path : `/${path}`
}

function pathAndQuery(path) {
  const [pathname, search = ''] = (path || currentPath()).split('?')
  const query = {}
  if (search) {
    for (const [name, value] of new URLSearchParams(search)) {
      query[name] = value
    }
  }
  return { pathname, query }
}

function pageName(route) {
  const name = typeof route?.name === 'string' ? route.name.toLowerCase() : ''
  if (name === 'watch' || name === 'subscriptions' || name === 'default' || name === 'channel' ||
      name === 'history' || name === 'userplaylists' || name === 'playlist' || name === 'search' ||
      name === 'settings' || name === 'trending' || name === 'popular' || name === 'subscribedchannels' ||
      name === 'hashtag' || name === 'post' || name === 'about' || name === 'profilesettings' ||
      name === 'liked') {
    return name === 'default' ? 'subscriptions' : name === 'userplaylists' ? 'playlists' : name === 'subscribedchannels' ? 'channels' : name === 'profilesettings' ? 'profiles' : name
  }

  const path = route?.path || currentPath()
  if (path === '/' || path === '/subscriptions' || path.startsWith('/subscriptions/')) {
    return 'subscriptions'
  }
  if (path.startsWith('/watch/')) {
    return 'watch'
  }
  if (path.startsWith('/channel/')) {
    return 'channel'
  }
  if (path.startsWith('/history')) {
    return 'history'
  }
  if (path.startsWith('/liked')) {
    return 'liked'
  }
  if (path.startsWith('/userplaylists')) {
    return 'playlists'
  }
  if (path.startsWith('/playlist/')) {
    return 'playlist'
  }
  if (path.startsWith('/search/')) {
    return 'search'
  }
  if (path.startsWith('/settings/profile')) {
    return 'profiles'
  }
  if (path.startsWith('/settings')) {
    return 'settings'
  }
  if (path.startsWith('/subscribedchannels')) {
    return 'channels'
  }
  if (path.startsWith('/trending')) {
    return 'trending'
  }
  if (path.startsWith('/popular')) {
    return 'popular'
  }
  if (path.startsWith('/hashtag/')) {
    return 'hashtag'
  }
  if (path.startsWith('/post/')) {
    return 'post'
  }
  if (path.startsWith('/about')) {
    return 'about'
  }
  return 'other'
}

function hrefOf(el) {
  const link = el.matches?.('a[href]') ? el : el.querySelector?.('a[href]')
  return link?.getAttribute('href') || ''
}

function matchPathId(href, prefix) {
  const path = href.replace(/^#/, '')
  const match = path.match(new RegExp(`/${prefix}/([^/?#]+)`))
  return match ? decodeURIComponent(match[1]) : ''
}

function tabKind(tab) {
  const icon = tab.querySelector('[data-icon]')?.getAttribute('data-icon')
  if (icon === 'video') {
    return 'videos'
  }
  if (icon === 'clapperboard') {
    return 'shorts'
  }
  if (icon === 'tower-broadcast') {
    return 'live'
  }
  if (icon === 'message') {
    return 'community'
  }
  return null
}

function navKind(href) {
  const path = href.replace(/^#/, '')
  if (path.startsWith('/subscriptions')) {
    return 'subscriptions'
  }
  if (path.startsWith('/subscribedchannels')) {
    return 'channels'
  }
  if (path.startsWith('/trending')) {
    return 'trending'
  }
  if (path.startsWith('/popular')) {
    return 'popular'
  }
  if (path.startsWith('/userplaylists')) {
    return 'playlists'
  }
  if (path.startsWith('/history')) {
    return 'history'
  }
  if (path.startsWith('/liked')) {
    return 'liked'
  }
  if (path.startsWith('/settings')) {
    return 'settings'
  }
  if (path.startsWith('/about')) {
    return 'about'
  }
  return ''
}

/**
 * @param {Element} el
 * @param {{ key: string, role?: string, extra?: Record<string, string> }} spec
 */
function tagElement(el, spec) {
  if (!el) {
    return
  }

  const role = spec.role || spec.key
  el.setAttribute(FTUI_KEY, spec.key)
  el.setAttribute(FTUI_ROLE, role)
  el.setAttribute(FTUI_OWNED, '')

  const id = keyToId(spec.key)
  if (!el.id) {
    el.id = id
    el.setAttribute(FTUI_SET_ID, '1')
  }

  if (spec.extra) {
    for (const [name, value] of Object.entries(spec.extra)) {
      if (value) {
        el.setAttribute(name, value)
      }
    }
  }
}

function untagElement(el) {
  if (el.getAttribute('data-ftui-created') === '1') {
    el.remove()
    return
  }

  if (el.getAttribute(FTUI_SET_ID) === '1' && el.id.startsWith(ID_PREFIX)) {
    el.removeAttribute('id')
  }

  el.removeAttribute(FTUI_KEY)
  el.removeAttribute(FTUI_ROLE)
  el.removeAttribute(FTUI_OWNED)
  el.removeAttribute(FTUI_SET_ID)
  el.removeAttribute('data-ftui-video-id')
  el.removeAttribute('data-ftui-post-id')
  el.removeAttribute('data-ftui-channel-id')
  el.removeAttribute('data-ftui-playlist-id')
  el.removeAttribute('data-ftui-profile-id')
}

function untagAll() {
  document.querySelectorAll(`[${FTUI_OWNED}]`).forEach((el) => untagElement(el))
}

function tagFirst(root, selector, spec) {
  const el = root.querySelector(selector)
  if (el) {
    tagElement(el, spec)
  }
  return el
}

function tagVideoCard(video, keyPrefix) {
  const videoId = matchPathId(hrefOf(video), 'watch')
  if (!videoId) {
    const playlistId = matchPathId(hrefOf(video), 'playlist')
    if (playlistId) {
      tagElement(video, {
        key: `${keyPrefix.replace(/\.video$/, '.playlist')}.${playlistId}`,
        role: 'playlist.card',
        extra: { 'data-ftui-playlist-id': playlistId }
      })
      tagFirst(video, '.videoThumbnail', { key: `${keyPrefix.replace(/\.video$/, '.playlist')}.${playlistId}.thumbnail`, role: 'playlist.thumbnail' })
      tagFirst(video, '.title, .h3Title', { key: `${keyPrefix.replace(/\.video$/, '.playlist')}.${playlistId}.title`, role: 'playlist.title' })
    }
    return
  }

  tagElement(video, {
    key: `${keyPrefix}.${videoId}`,
    role: 'video.card',
    extra: { 'data-ftui-video-id': videoId }
  })
  tagFirst(video, '.videoThumbnail', { key: `${keyPrefix}.${videoId}.thumbnail`, role: 'video.thumbnail' })
  tagFirst(video, '.thumbnailImage', { key: `${keyPrefix}.${videoId}.image`, role: 'video.image' })
  tagFirst(video, '.videoDuration', { key: `${keyPrefix}.${videoId}.duration`, role: 'video.duration' })
  tagFirst(video, '.title', { key: `${keyPrefix}.${videoId}.title`, role: 'video.title' })
  tagFirst(video, '.channelName', { key: `${keyPrefix}.${videoId}.channel`, role: 'video.channel' })
  tagFirst(video, '.playlistIcons', { key: `${keyPrefix}.${videoId}.menu`, role: 'video.menu' })
  tagFirst(video, '.addToPlaylistIcon', { key: `${keyPrefix}.${videoId}.addToPlaylist`, role: 'video.addToPlaylist' })
}

function tagListItems(root, keyPrefix) {
  root.querySelectorAll('.ft-list-video').forEach((video) => {
    tagVideoCard(video, keyPrefix)
  })
}

function tagRefresh(root, prefix) {
  const refresh = root.querySelector('.floatingRefreshSection') || document.querySelector('.floatingRefreshSection')
  if (!refresh) {
    return
  }

  tagElement(refresh, { key: `${prefix}.refresh` })
  tagFirst(refresh, '.lastRefreshTimestamp', { key: `${prefix}.refreshTimestamp` })
  tagFirst(refresh, 'button.iconButton, button', { key: `${prefix}.refreshButton` })
}

function findSubscriptionsPage() {
  const tablist = document.querySelector('.tabs[role="tablist"]')
  if (!tablist) {
    return null
  }

  return tablist.closest('.ft-card, .card')
}

function isUsableMainCard(el) {
  if (!el) {
    return false
  }
  if (el.hidden || el.closest('[hidden], .ft-likes-page, .ft-anki-modal')) {
    return false
  }
  return true
}

function findMainCard() {
  const view = document.querySelector('[role="main"]') || document.querySelector('.routerView')
  if (!view) {
    return null
  }

  const nodes = view.querySelectorAll('.playlistPage, .settingsPage, .channelDetails, .ft-card, .card')
  for (const el of nodes) {
    if (isUsableMainCard(el)) {
      return el
    }
  }
  return null
}

function tagShell() {
  const top = document.querySelector('nav.topNav')
  if (top) {
    tagElement(top, { key: 'shell.topnav' })
    tagFirst(top, '.menuButton', { key: 'shell.menuButton' })
    tagFirst(top, '.navSearchButton', { key: 'shell.searchToggle' })
    tagFirst(top, '.searchContainer', { key: 'shell.search' })
    tagFirst(top, '.searchInput', { key: 'shell.searchInput' })
    tagFirst(top, '.navFilterButton', { key: 'shell.searchFilters' })
    tagFirst(top, '.profiles', { key: 'shell.profiles' })
    tagFirst(top, '.profileList', { key: 'shell.profileList' })
    top.querySelectorAll('[data-profile-id]').forEach((profile) => {
      const id = profile.getAttribute('data-profile-id')
      if (!id) {
        return
      }
      tagElement(profile, {
        key: `shell.profile.${id}`,
        role: 'shell.profile',
        extra: { 'data-ftui-profile-id': id }
      })
    })
  }

  const main = document.querySelector('[role="main"]')
  if (main) {
    tagElement(main, { key: 'shell.main' })
  }

  const side = document.querySelector('.sideNav')
  if (side) {
    tagElement(side, { key: 'shell.sidenav' })
    tagFirst(side, ':scope > .inner', { key: 'shell.sidenav.inner' })
    side.querySelectorAll('a.navOption').forEach((link) => {
      const kind = navKind(link.getAttribute('href') || '')
      if (kind) {
        tagElement(link, { key: `shell.nav.${kind}`, role: 'shell.nav' })
      }
    })
  }
}

function tagWatchPage() {
  const page = document.querySelector('.videoLayout')
  if (!page) {
    return
  }

  const videoId = matchPathId(currentPath(), 'watch')
  tagElement(page, {
    key: 'player.page',
    extra: videoId ? { 'data-ftui-video-id': videoId } : undefined
  })

  tagFirst(page, '.videoArea', { key: 'player.videoArea' })
  tagFirst(page, '.infoArea', { key: 'player.infoArea' })
  tagFirst(page, '.sidebarArea', { key: 'player.sidebar' })
  tagFirst(page, '.ageRestricted', { key: 'player.ageRestricted' })

  if (!page.querySelector('.ftVideoPlayer')) {
    const loader = page.querySelector('.spinner')?.parentElement
    if (loader) {
      tagElement(loader, { key: 'player.loader' })
    }
  }

  const player = page.querySelector('.ftVideoPlayer') || page.querySelector('.videoAreaMargin > .videoPlayer')
  if (player) {
    tagElement(player, { key: 'player.player' })
    tagFirst(player, 'video.player, video', { key: 'player.video' })
    tagFirst(player, '.shaka-text-container', { key: 'player.captions' })
    tagFirst(player, '.shaka-controls-container', { key: 'player.controls' })
    tagFirst(player, '.shaka-controls-button-panel', { key: 'player.controlsBar' })
    tagFirst(player, '.shaka-play-button', { key: 'player.playButton' })
    tagFirst(player, '.shaka-captions-button', { key: 'player.captionsButton' })
    tagFirst(player, '.shaka-mute-button', { key: 'player.muteButton' })
    tagFirst(player, '.shaka-fullscreen-button', { key: 'player.fullscreenButton' })
    tagFirst(player, '.shaka-overflow-menu-button, .shaka-overflow-button', { key: 'player.overflowButton' })
    tagFirst(player, '.shaka-current-time', { key: 'player.time' })
    tagFirst(player, '.shaka-seek-bar-container', { key: 'player.seekBar' })
    tagFirst(player, '.shaka-volume-bar-container', { key: 'player.volume' })
    tagFirst(player, '.stats', { key: 'player.stats' })
    tagFirst(player, '.vrCanvas', { key: 'player.vrCanvas' })

    let overlay = player.querySelector(':scope > .ft-plugin-ui-overlay')
    if (!overlay) {
      overlay = document.createElement('div')
      overlay.className = 'ft-plugin-ui-overlay'
      overlay.setAttribute('data-ftui-created', '1')
      player.append(overlay)
    }
    tagElement(overlay, { key: 'player.overlay' })
  }

  tagFirst(page, '.premiereDate', { key: 'player.upcoming' })
  tagFirst(page, '.errorContainer', { key: 'player.error' })
  tagFirst(page, '.videoThumbnail', { key: 'player.thumbnail' })

  const info = page.querySelector('.watchVideoInfo')
  if (info) {
    tagElement(info, { key: 'player.info' })
    tagFirst(info, '.videoTitle', { key: 'player.title' })
    tagFirst(info, '.videoMetrics', { key: 'player.metrics' })
    tagFirst(info, '.videoViews', { key: 'player.views' })
    tagFirst(info, '.likeCount', { key: 'player.likes' })
    tagFirst(info, '.profileRow', { key: 'player.channel' })
    tagFirst(info, '.channelName', { key: 'player.channelName' })
    tagFirst(info, '.channelThumbnail', { key: 'player.channelThumbnail' })
    tagFirst(info, '.ftSubscribeButton', { key: 'player.subscribe' })
    tagFirst(info, '.subscribeButton', { key: 'player.subscribeButton' })
    tagFirst(info, '.videoOptions', { key: 'player.options' })
    tagFirst(info, '.quickBookmarkVideoIcon', { key: 'player.bookmark' })
  }

  const chapters = page.querySelector('.videoChapters')
  if (chapters) {
    tagElement(chapters, { key: 'player.chapters' })
    tagFirst(chapters, '.chaptersWrapper', { key: 'player.chapterList' })
    chapters.querySelectorAll('.chapter').forEach((chapter, index) => {
      tagElement(chapter, { key: `player.chapter.${index}`, role: 'player.chapter' })
    })
  }

  const description = page.querySelector('.videoDescription')
  if (description) {
    tagElement(description, { key: 'player.description' })
    tagFirst(description, '.description', { key: 'player.descriptionText' })
  }

  const comments = page.querySelector('.commentsTitle, .getCommentsTitle')?.closest('.ft-card, .card')
  if (comments) {
    tagElement(comments, { key: 'player.comments' })
    tagFirst(comments, '.commentsTitle', { key: 'player.commentsTitle' })
    tagFirst(comments, '.getCommentsTitle', { key: 'player.commentsLoad' })
    tagFirst(comments, '.hideComments', { key: 'player.commentsHide' })
    tagFirst(comments, '.commentSort', { key: 'player.commentsSort' })
    comments.querySelectorAll('.comment').forEach((comment, index) => {
      tagElement(comment, { key: `player.comment.${index}`, role: 'player.comment' })
    })
  }

  const chatCard = page.querySelector('.popoutChatButton, .liveChatMessage')?.closest('.ft-card, .card')
  if (chatCard) {
    tagElement(chatCard, { key: 'player.liveChat' })
  }

  const playlist = page.querySelector('.playlistTitle')?.closest('.ft-card, .watchVideoPlaylist, .card')
  if (playlist) {
    tagElement(playlist, { key: 'player.playlist' })
    tagFirst(playlist, '.playlistTitle', { key: 'player.playlistTitle' })
    tagFirst(playlist, '.playlistIndex', { key: 'player.playlistIndex' })
    tagFirst(playlist, '.playlistButtons', { key: 'player.playlistButtons' })
    tagListItems(playlist, 'player.playlistVideo')
  }

  const recommendations = page.querySelector('.watchVideoRecommendations')
  if (recommendations) {
    tagElement(recommendations, { key: 'player.recommendations' })
    tagListItems(recommendations, 'player.recommendation')
  }
}

function tagSubscriptionsPage() {
  const page = findSubscriptionsPage()
  if (!page) {
    return
  }

  tagElement(page, { key: 'subscriptions.page' })

  const heading = page.querySelector('h2')
  if (heading) {
    tagElement(heading, { key: 'subscriptions.heading' })
  }

  const tablist = page.querySelector('.tabs[role="tablist"]')
  if (tablist) {
    tagElement(tablist, { key: 'subscriptions.tabs' })
    tablist.querySelectorAll('[role="tab"]').forEach((tab) => {
      const kind = tabKind(tab)
      if (kind) {
        tagElement(tab, { key: `subscriptions.tab.${kind}`, role: 'subscriptions.tab' })
      }
    })
  }

  const panel = page.querySelector('[role="tabpanel"]') || document.getElementById('subscriptionsPanel')
  if (panel) {
    tagElement(panel, { key: 'subscriptions.panel' })
  }

  const loader = page.querySelector('.spinner')?.parentElement
  if (loader) {
    tagElement(loader, { key: 'subscriptions.loader' })
  }

  page.querySelectorAll('.message').forEach((message, index) => {
    tagElement(message, {
      key: index === 0 ? 'subscriptions.empty' : `subscriptions.empty.${index}`,
      role: 'subscriptions.empty'
    })
  })

  const errorsHeading = [...page.querySelectorAll('h3')].find((headingEl) => headingEl.textContent?.trim())
  if (errorsHeading && page.querySelector('.bubblePadding')) {
    tagElement(errorsHeading, { key: 'subscriptions.errors' })
  }

  page.querySelectorAll('.bubblePadding').forEach((bubble) => {
    const channelId = matchPathId(hrefOf(bubble), 'channel')
    if (channelId) {
      tagElement(bubble, {
        key: `subscriptions.errorChannel.${channelId}`,
        role: 'subscriptions.errorChannel',
        extra: { 'data-ftui-channel-id': channelId }
      })
    }
  })

  const firstItem = page.querySelector('.ft-list-video, .ft-list-post')
  const list = firstItem?.closest('.grid, .list')
  if (list) {
    tagElement(list, { key: 'subscriptions.list' })
  }

  tagListItems(page, 'subscriptions.video')

  page.querySelectorAll('.ft-list-post').forEach((post) => {
    const postId = post.id && !post.id.startsWith(ID_PREFIX)
      ? post.id
      : matchPathId(hrefOf(post), 'post')
    if (!postId) {
      return
    }

    tagElement(post, {
      key: `subscriptions.post.${postId}`,
      role: 'subscriptions.post',
      extra: { 'data-ftui-post-id': postId }
    })
  })

  const loadMore = page.querySelector('button.btn')
  if (loadMore) {
    tagElement(loadMore, { key: 'subscriptions.loadMore' })
  }

  tagRefresh(page, 'subscriptions')
}

function tagChannelPage() {
  const details = document.querySelector('.channelDetails')
  if (!details) {
    return
  }

  const page = details.parentElement || details
  const channelId = matchPathId(currentPath(), 'channel')
  tagElement(page, {
    key: 'channel.page',
    extra: channelId ? { 'data-ftui-channel-id': channelId } : undefined
  })
  tagElement(details, { key: 'channel.details' })
  tagFirst(details, '.bannerContainer', { key: 'channel.banner' })
  tagFirst(details, '.infoContainer', { key: 'channel.info' })
  tagFirst(details, '.name', { key: 'channel.name' })
  tagFirst(details, '.subCount', { key: 'channel.subscribers' })
  tagFirst(details, '.infoTabs', { key: 'channel.tabs' })
  tagFirst(details, '.ftSubscribeButton, .subscribeButton', { key: 'channel.subscribe' })

  const card = details.nextElementSibling
  if (card) {
    tagElement(card, { key: 'channel.content' })
    tagListItems(card, 'channel.video')
  }
}

function tagCardPage(prefix, extra = {}) {
  const card = findMainCard()
  if (!card) {
    return
  }

  tagElement(card, { key: `${prefix}.page`, extra })
  tagFirst(card, 'h2, .headingText', { key: `${prefix}.heading` })
  const list = card.querySelector('.grid, .list, .ft-element-list') || card
  tagListItems(card, `${prefix}.video`)
  if (card.querySelector('.ft-list-video')) {
    const first = card.querySelector('.ft-list-video')
    const wrap = first?.closest('.grid, .list') || list
    if (wrap && wrap !== card) {
      tagElement(wrap, { key: `${prefix}.list` })
    }
  }
  tagRefresh(document, prefix)
  return card
}

function stripForeignTagsFromLikes() {
  const page = document.querySelector('.ft-likes-page')
  if (!page) {
    return
  }

  const nodes = [page, ...page.querySelectorAll(`[${FTUI_OWNED}]`)]
  for (const el of nodes) {
    const key = el.getAttribute(FTUI_KEY) || ''
    if (key.startsWith('history.') || key.startsWith('playlists.')) {
      untagElement(el)
    }
  }
}

function tagHistoryPage() {
  tagCardPage('history')
}

function tagLikedPage() {
  const page = document.querySelector('.ft-likes-page:not([hidden])')
  if (!page) {
    return
  }

  tagElement(page, { key: 'liked.page' })
  const card = page.querySelector('.ft-likes-card, .ft-card, .card')
  if (!card) {
    return
  }

  tagElement(card, { key: 'liked.card' })
  tagFirst(card, 'h2, .ft-likes-heading', { key: 'liked.heading' })
  tagFirst(card, '.ft-likes-tabs', { key: 'liked.tabs' })
  const list = card.querySelector('.grid, .list')
  if (list) {
    tagElement(list, { key: 'liked.list' })
  }
  tagListItems(card, 'liked.video')
}

function tagSearchPage() {
  const card = tagCardPage('search')
  if (card) {
    tagFirst(card, '.getNextPage', { key: 'search.loadMore' })
  }
}

function tagPlaylistsPage() {
  const card = tagCardPage('playlists')
  if (card) {
    tagFirst(card, '.newPlaylistButton', { key: 'playlists.create' })
  }
}

function tagPlaylistPage() {
  const page = document.querySelector('.playlistPage')
  if (!page) {
    return
  }

  const playlistId = matchPathId(currentPath(), 'playlist')
  tagElement(page, {
    key: 'playlist.page',
    extra: playlistId ? { 'data-ftui-playlist-id': playlistId } : undefined
  })
  tagFirst(page, '.playlistInfoContainer, .playlistInfo', { key: 'playlist.info' })
  tagFirst(page, '.playlistItemsCard', { key: 'playlist.items' })
  tagListItems(page, 'playlist.video')
}

function tagSettingsPage() {
  const page = document.querySelector('.settingsPage')
  if (!page) {
    return
  }

  tagElement(page, { key: 'settings.page' })
  tagFirst(page, '.settingsContent', { key: 'settings.content' })
  tagFirst(page, '.returnToMenuMobileButton', { key: 'settings.back' })
}

function tagTrendingPage() {
  const card = tagCardPage('trending')
  if (card) {
    tagFirst(card, '.trendingInfoTabs, [role="tablist"]', { key: 'trending.tabs' })
    tagFirst(card, '#trendingPanel', { key: 'trending.panel' })
  }
}

function tagPopularPage() {
  tagCardPage('popular')
}

function tagChannelsPage() {
  tagCardPage('channels')
}

function getShakaPlayer(container, video) {
  const fromOverlay = (overlay) => {
    if (overlay && typeof overlay.getControls === 'function') {
      const player = overlay.getControls()?.getPlayer?.()
      if (player && typeof player.getTextTracks === 'function') {
        return player
      }
    }
    return null
  }

  return fromOverlay(container?.ui) || fromOverlay(video?.ui) || null
}

function isCaptionMenuTarget(target) {
  if (!target?.closest) {
    return false
  }

  return Boolean(target.closest([
    '[data-ftui="player.captionsButton"]',
    '[data-ftui="player.overflowButton"]',
    '.shaka-overflow-menu',
    '.shaka-settings-menu',
    '.shaka-text-languages',
    '.shaka-captions-button'
  ].join(', ')))
}

function readProfileId() {
  return document.querySelector('[data-profile-id][aria-selected="true"]')?.getAttribute('data-profile-id') || null
}

function createDomApi(getKeysSnapshot) {
  return {
    get(key) {
      if (typeof key !== 'string' || key.length === 0) {
        return null
      }

      return document.querySelector(`[${FTUI_KEY}="${CSS.escape(key)}"]`) ||
        document.getElementById(keyToId(key))
    },
    getAll(role) {
      if (typeof role !== 'string' || role.length === 0) {
        return []
      }

      const exact = document.querySelectorAll(`[${FTUI_ROLE}="${CSS.escape(role)}"]`)
      if (exact.length > 0) {
        return [...exact]
      }

      return [...document.querySelectorAll(`[${FTUI_KEY}^="${CSS.escape(role)}"]`)]
    },
    keys() {
      return getKeysSnapshot()
    }
  }
}

function optionLabel(option) {
  if (option && typeof option === 'object') {
    return option.label || String(option.value ?? '')
  }
  return String(option)
}

function optionValue(option) {
  if (option && typeof option === 'object') {
    return option.value
  }
  return option
}

function createRankedList(options = {}) {
  const wrap = document.createElement('div')
  wrap.className = 'ft-plugin-ui-ranked'
  if (options.label) {
    const label = document.createElement('p')
    label.className = 'ft-plugin-ui-field-label'
    label.textContent = options.label
    wrap.append(label)
  }

  const list = document.createElement('ul')
  list.className = 'ft-plugin-ui-ranked-list'
  const add = document.createElement('select')
  add.className = 'ft-plugin-select ft-plugin-ui-select'
  wrap.append(list, add)

  let values = Array.isArray(options.values) ? [...options.values] : []
  const choices = Array.isArray(options.options) ? options.options : []

  const emit = () => options.onChange?.([...values])

  const render = () => {
    list.replaceChildren()
    values.forEach((value, index) => {
      const item = document.createElement('li')
      item.className = 'ft-plugin-ui-ranked-item'
      const priority = document.createElement('span')
      priority.className = 'ft-plugin-ui-ranked-priority'
      priority.textContent = String(index + 1)
      const name = document.createElement('span')
      name.className = 'ft-plugin-ui-ranked-name'
      const choice = choices.find((entry) => optionValue(entry) === value)
      name.textContent = choice ? optionLabel(choice) : String(value)
      const actions = document.createElement('div')
      actions.className = 'ft-plugin-ui-ranked-actions'
      const up = document.createElement('button')
      up.type = 'button'
      up.className = 'ft-plugin-button secondary'
      up.textContent = '↑'
      up.disabled = index === 0
      up.addEventListener('click', () => {
        if (index === 0) {
          return
        }
        [values[index - 1], values[index]] = [values[index], values[index - 1]]
        render()
        emit()
      })
      const down = document.createElement('button')
      down.type = 'button'
      down.className = 'ft-plugin-button secondary'
      down.textContent = '↓'
      down.disabled = index === values.length - 1
      down.addEventListener('click', () => {
        if (index >= values.length - 1) {
          return
        }
        [values[index + 1], values[index]] = [values[index], values[index + 1]]
        render()
        emit()
      })
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'ft-plugin-button secondary'
      remove.textContent = '×'
      remove.addEventListener('click', () => {
        values.splice(index, 1)
        render()
        emit()
      })
      actions.append(up, down, remove)
      item.append(priority, name, actions)
      list.append(item)
    })

    const remaining = choices.filter((entry) => !values.includes(optionValue(entry)))
    add.replaceChildren()
    const placeholder = document.createElement('option')
    placeholder.value = ''
    placeholder.textContent = options.addLabel || 'Add'
    add.append(placeholder)
    remaining.forEach((entry) => {
      const option = document.createElement('option')
      option.value = String(optionValue(entry))
      option.textContent = optionLabel(entry)
      add.append(option)
    })
    add.hidden = remaining.length === 0
  }

  add.addEventListener('change', () => {
    if (!add.value) {
      return
    }
    values.push(add.value)
    add.value = ''
    render()
    emit()
  })

  render()

  return {
    el: wrap,
    getValues: () => [...values],
    setValues(next) {
      values = Array.isArray(next) ? [...next] : []
      render()
    },
    destroy() {
      wrap.remove()
    }
  }
}

function createColor(options = {}) {
  const wrap = document.createElement('label')
  wrap.className = 'ft-plugin-ui-field'
  if (options.label) {
    const text = document.createElement('span')
    text.className = 'ft-plugin-ui-field-label'
    text.textContent = options.label
    wrap.append(text)
  }
  const input = document.createElement('input')
  input.type = 'color'
  input.className = 'ft-plugin-ui-color'
  input.value = options.value || '#ffffff'
  input.addEventListener('input', () => options.onChange?.(input.value))
  wrap.append(input)
  return {
    el: wrap,
    getValue: () => input.value,
    setValue(value) {
      if (typeof value === 'string') {
        input.value = value
      }
    },
    destroy() {
      wrap.remove()
    }
  }
}

function createSlider(options = {}) {
  const wrap = document.createElement('label')
  wrap.className = 'ft-plugin-ui-field'
  if (options.label) {
    const text = document.createElement('span')
    text.className = 'ft-plugin-ui-field-label'
    text.textContent = options.label
    wrap.append(text)
  }
  const row = document.createElement('div')
  row.className = 'ft-plugin-ui-slider-row'
  const input = document.createElement('input')
  input.type = 'range'
  input.className = 'ft-input ft-plugin-ui-slider'
  input.min = String(options.min ?? 0)
  input.max = String(options.max ?? 100)
  input.step = String(options.step ?? 1)
  input.value = String(options.value ?? 0)
  const value = document.createElement('span')
  value.className = 'ft-plugin-ui-slider-value'
  const format = typeof options.format === 'function'
    ? options.format
    : (next) => String(next)
  const renderValue = () => {
    value.textContent = format(Number(input.value))
  }
  renderValue()
  input.addEventListener('input', () => {
    renderValue()
    options.onChange?.(Number(input.value))
  })
  row.append(input, value)
  wrap.append(row)
  return {
    el: wrap,
    getValue: () => Number(input.value),
    setValue(next) {
      input.value = String(next)
      renderValue()
    },
    destroy() {
      wrap.remove()
    }
  }
}

function createTags(options = {}) {
  const wrap = document.createElement('div')
  wrap.className = 'ft-plugin-ui-tags'
  if (options.label) {
    const label = document.createElement('p')
    label.className = 'ft-plugin-ui-field-label'
    label.textContent = options.label
    wrap.append(label)
  }
  const list = document.createElement('ul')
  list.className = 'ft-plugin-ui-tag-list'
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'ft-input ft-plugin-ui-input'
  input.placeholder = options.placeholder || 'Add'
  wrap.append(list, input)

  let values = Array.isArray(options.values) ? [...options.values] : []
  const emit = () => options.onChange?.([...values])

  const render = () => {
    list.replaceChildren()
    values.forEach((tag, index) => {
      const item = document.createElement('li')
      item.className = 'ft-plugin-ui-tag'
      const name = document.createElement('span')
      name.className = 'ft-plugin-ui-tag-name'
      name.textContent = tag
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'ft-plugin-button secondary'
      remove.textContent = '×'
      remove.addEventListener('click', () => {
        values.splice(index, 1)
        render()
        emit()
      })
      item.append(name, remove)
      list.append(item)
    })
  }

  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') {
      return
    }
    event.preventDefault()
    const next = input.value.trim()
    if (!next || values.includes(next)) {
      return
    }
    values.push(next)
    input.value = ''
    render()
    emit()
  })

  render()

  return {
    el: wrap,
    getValues: () => [...values],
    setValues(next) {
      values = Array.isArray(next) ? [...next] : []
      render()
    },
    destroy() {
      wrap.remove()
    }
  }
}

function createFieldGroup(options = {}) {
  const wrap = document.createElement('fieldset')
  wrap.className = 'ft-plugin-ui-group'
  if (options.label) {
    const legend = document.createElement('legend')
    legend.className = 'ft-plugin-ui-group-legend'
    legend.textContent = options.label
    wrap.append(legend)
  }
  return {
    el: wrap,
    append(...nodes) {
      wrap.append(...nodes)
    },
    destroy() {
      wrap.remove()
    }
  }
}

function createNavItem(options = {}) {
  const link = document.createElement('a')
  link.className = ['navOption', 'ft-plugin-ui-nav', options.mobileClass || 'mobileShow', options.className].filter(Boolean).join(' ')
  link.setAttribute('role', 'button')
  link.href = options.href || '#'
  link.title = options.title || options.label || ''
  if (options.ariaLabel) {
    link.setAttribute('aria-label', options.ariaLabel)
  }

  const thumb = document.createElement('div')
  thumb.className = 'thumbnailContainer'
  if (typeof options.icon === 'string' && options.icon.trim()) {
    thumb.innerHTML = options.icon
    const svg = thumb.querySelector('svg')
    if (svg) {
      svg.classList.add('navIcon')
      svg.setAttribute('aria-hidden', 'true')
    }
  } else if (options.icon instanceof Node) {
    thumb.append(options.icon)
  }

  const label = document.createElement('p')
  label.className = 'navLabel'
  label.textContent = options.label || ''
  link.append(thumb, label)

  if (typeof options.onClick === 'function') {
    link.addEventListener('click', options.onClick)
  }

  return {
    el: link,
    setActive(active) {
      const on = Boolean(active)
      link.classList.toggle('router-link-active', on)
      link.classList.toggle('router-link-exact-active', on)
      if (on) {
        link.setAttribute('aria-current', 'page')
      } else {
        link.removeAttribute('aria-current')
      }
    },
    setLabel(text) {
      label.textContent = text
      if (!options.title) {
        link.title = text
      }
    },
    destroy() {
      link.remove()
    }
  }
}

function createFloatingButton(options = {}) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = ['ft-plugin-button', 'ft-plugin-ui-fab', options.className].filter(Boolean).join(' ')
  button.textContent = options.label || ''
  if (options.ariaLabel) {
    button.setAttribute('aria-label', options.ariaLabel)
  }
  if (typeof options.onClick === 'function') {
    button.addEventListener('click', options.onClick)
  }
  ;(options.parent || document.body).append(button)

  return {
    el: button,
    setLabel(label) {
      button.textContent = label
    },
    show() {
      button.hidden = false
    },
    hide() {
      button.hidden = true
    },
    destroy() {
      button.remove()
    }
  }
}

function createPanel(options = {}) {
  const el = document.createElement('section')
  el.className = ['ft-plugin-panel', 'ft-plugin-ui-panel', options.className].filter(Boolean).join(' ')
  const header = document.createElement('div')
  header.className = ['ft-plugin-ui-panel-header', options.headerClassName].filter(Boolean).join(' ')
  const title = document.createElement('h2')
  title.className = ['ft-plugin-ui-panel-title', options.titleClassName].filter(Boolean).join(' ')
  title.textContent = options.title || ''
  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'ft-plugin-ui-panel-close'
  close.setAttribute('aria-label', options.closeLabel || 'Close')
  close.textContent = '×'
  close.addEventListener('click', () => {
    if (typeof options.onClose === 'function') {
      options.onClose()
    } else {
      el.hidden = true
    }
  })
  header.append(title, close)
  const body = document.createElement('div')
  body.className = ['ft-plugin-ui-panel-body', options.bodyClassName].filter(Boolean).join(' ')
  el.append(header, body)
  ;(options.parent || document.body).append(el)

  return {
    el,
    header,
    body,
    setTitle(text) {
      title.textContent = text
    },
    show() {
      el.hidden = false
    },
    hide() {
      el.hidden = true
    },
    destroy() {
      el.remove()
    }
  }
}

function createModal(options = {}) {
  const overlay = document.createElement('div')
  overlay.className = 'ft-plugin-ui-modal'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  const dialog = document.createElement('div')
  dialog.className = 'ft-plugin-ui-modal-dialog'
  const header = document.createElement('div')
  header.className = 'ft-plugin-ui-panel-header'
  const title = document.createElement('h2')
  title.className = 'ft-plugin-ui-panel-title'
  title.textContent = options.title || ''
  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'ft-plugin-ui-panel-close'
  close.setAttribute('aria-label', options.closeLabel || 'Close')
  close.textContent = '×'
  const body = document.createElement('div')
  header.append(title, close)
  dialog.append(header, body)
  overlay.append(dialog)

  const destroy = () => overlay.remove()
  close.addEventListener('click', () => {
    if (typeof options.onClose === 'function') {
      options.onClose()
    }
    destroy()
  })
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      if (typeof options.onClose === 'function') {
        options.onClose()
      }
      destroy()
    }
  })

  if (options.content) {
    body.append(options.content)
  }
  document.body.append(overlay)

  return {
    el: overlay,
    dialog,
    body,
    setTitle(text) {
      title.textContent = text
    },
    destroy
  }
}

function createToast(options = {}) {
  const message = typeof options === 'string' ? options : options.message
  if (typeof message === 'string' && message.length > 0) {
    FreeTube.toast(message)
  }
  return { destroy() {} }
}

module.exports = class PluginUi {
  start() {
    this.extras = new Map()
    this.active = null
    this.domListeners = new Set()
    this.pageListeners = new Set()
    this.profileListeners = new Set()
    this.playerListeners = new Map()
    this.mounts = []
    this.syncTimer = 0
    this.lastKeys = ''
    this.lastPage = null
    this.lastProfileId = readProfileId()
    this.currentPlayer = null
    this.currentVideo = null
    this.playerEventBindings = []

    const self = this
    const dom = createDomApi(() => this.currentKeys())

    this.unprovide = FreeTube.provide('plugin-ui', {
      mountSettingsExtra: (pluginId, render) => this.mountSettingsExtra(pluginId, render),
      createVideoPreview,
      createPreview,
      createRankedList,
      createColor,
      createSlider,
      createTags,
      createFieldGroup,
      createNavItem,
      createFloatingButton,
      createPanel,
      createModal,
      createToast,
      slots: Object.keys(MOUNT_SLOTS),
      mount: (slot, node) => this.mount(slot, node),
      page: () => this.page(),
      onPage: (name, handler) => this.onPage(name, handler),
      onProfileChange: (handler) => this.onProfileChange(handler),
      toast: (message) => createToast(message),
      dom: {
        ...dom,
        onChange: (handler) => this.onDomChange(handler)
      },
      player: {
        get: () => self.currentPlayer,
        getVideo: () => self.currentVideo || dom.get('player.video'),
        getContainer: () => dom.get('player.player'),
        getTextTracks: () => self.currentPlayer?.getTextTracks?.() || [],
        isCaptionsVisible: () => self.currentPlayer?.isTextTrackVisible?.() !== false,
        setCaptions(visible) {
          self.currentPlayer?.setTextTrackVisibility?.(Boolean(visible))
        },
        selectTextTrack(track) {
          self.currentPlayer?.selectTextTrack?.(track)
        },
        play() {
          return self.currentVideo?.play?.()
        },
        pause() {
          self.currentVideo?.pause?.()
        },
        on: (eventName, handler) => self.onPlayerEvent(eventName, handler)
      }
    })

    this.offPanel = FreeTube.on('settings-panel', (payload) => {
      this.onPanel(payload)
    })

    this.offRoute = FreeTube.on('route-change', (route) => {
      this.scheduleDomSync(route)
    })

    this.onDocumentClick = (event) => {
      const profile = event.target.closest?.('[data-profile-id]')
      if (profile) {
        this.maybeProfileChange(profile.getAttribute('data-profile-id'))
      }
      if (isCaptionMenuTarget(event.target)) {
        this.emitPlayer('captions-menu', { target: event.target })
      }
    }
    this.onDocumentKeydown = (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') {
        return
      }
      const profile = event.target.closest?.('[data-profile-id]')
      if (profile) {
        this.maybeProfileChange(profile.getAttribute('data-profile-id'))
      }
    }
    document.addEventListener('click', this.onDocumentClick, true)
    document.addEventListener('keydown', this.onDocumentKeydown, true)

    this.observer = new MutationObserver(() => {
      this.scheduleDomSync()
    })
    this.observer.observe(document.body, { childList: true, subtree: true })

    this.scheduleDomSync()
    FreeTube.log('Plugin UI started')
  }

  stop() {
    this.observer?.disconnect()
    this.observer = null
    if (this.syncTimer) {
      cancelAnimationFrame(this.syncTimer)
      this.syncTimer = 0
    }
    document.removeEventListener('click', this.onDocumentClick, true)
    document.removeEventListener('keydown', this.onDocumentKeydown, true)
    this.unbindPlayerEvents()
    untagAll()
    document.body.removeAttribute('data-ftui-page')
    this.teardownActive()
    this.offPanel?.()
    this.offRoute?.()
    this.unprovide?.()
    this.extras.clear()
    this.domListeners.clear()
    this.pageListeners.clear()
    this.profileListeners.clear()
    this.playerListeners.clear()
    for (const entry of this.mounts) {
      entry.node.remove()
    }
    this.mounts = []
  }

  currentKeys() {
    return [...document.querySelectorAll(`[${FTUI_OWNED}]`)]
      .map((el) => el.getAttribute(FTUI_KEY))
      .filter(Boolean)
  }

  scheduleDomSync(route) {
    if (this.syncTimer) {
      return
    }

    this.syncTimer = requestAnimationFrame(() => {
      this.syncTimer = 0
      this.syncDom(route)
    })
  }

  syncDom(route) {
    const name = pageName(route)
    if (name && name !== 'other') {
      document.body.setAttribute('data-ftui-page', name)
    } else {
      document.body.removeAttribute('data-ftui-page')
    }
    tagShell()
    stripForeignTagsFromLikes()

    if (name === 'watch') {
      tagWatchPage()
    } else if (name === 'subscriptions') {
      tagSubscriptionsPage()
    } else if (name === 'channel') {
      tagChannelPage()
    } else if (name === 'history') {
      tagHistoryPage()
    } else if (name === 'liked') {
      tagLikedPage()
    } else if (name === 'search') {
      tagSearchPage()
    } else if (name === 'playlists') {
      tagPlaylistsPage()
    } else if (name === 'playlist') {
      tagPlaylistPage()
    } else if (name === 'settings' || name === 'profiles') {
      tagSettingsPage()
    } else if (name === 'trending') {
      tagTrendingPage()
    } else if (name === 'popular') {
      tagPopularPage()
    } else if (name === 'channels') {
      tagChannelsPage()
    }

    this.applyMounts()
    this.syncPlayer()
    this.syncPageState(route)

    const selectedProfile = readProfileId()
    if (selectedProfile) {
      this.maybeProfileChange(selectedProfile)
    }

    const keys = this.currentKeys()
    const snapshot = keys.join(',')
    if (snapshot !== this.lastKeys) {
      this.lastKeys = snapshot
      this.notifyDomChange(keys)
    }
  }

  page(route) {
    const path = route?.path || currentPath()
    const { pathname, query } = pathAndQuery(path)
    const name = pageName(route || { path })
    return {
      name,
      path: pathname,
      query,
      videoId: matchPathId(pathname, 'watch') || null,
      channelId: matchPathId(pathname, 'channel') || null,
      playlistId: matchPathId(pathname, 'playlist') || null,
      profileId: this.lastProfileId
    }
  }

  syncPageState(route) {
    const next = this.page(route)
    const previous = this.lastPage
    this.lastPage = next
    if (!previous || previous.name !== next.name || previous.path !== next.path || previous.videoId !== next.videoId) {
      this.notifyPage(next, previous)
    }
  }

  onPage(name, handler) {
    if (typeof handler !== 'function') {
      return () => {}
    }

    const entry = { name, handler }
    this.pageListeners.add(entry)
    const current = this.page()
    if (name === '*' || name === current.name) {
      try {
        handler(current, null)
      } catch (error) {
        FreeTube.log('onPage handler failed', error)
      }
    }

    return () => {
      this.pageListeners.delete(entry)
    }
  }

  notifyPage(page, previous) {
    for (const { name, handler } of this.pageListeners) {
      if (name !== '*' && name !== page.name) {
        continue
      }
      try {
        handler(page, previous)
      } catch (error) {
        FreeTube.log('onPage handler failed', error)
      }
    }
  }

  onProfileChange(handler) {
    if (typeof handler !== 'function') {
      return () => {}
    }

    this.profileListeners.add(handler)
    return () => {
      this.profileListeners.delete(handler)
    }
  }

  maybeProfileChange(profileId) {
    if (!profileId || profileId === this.lastProfileId) {
      return
    }

    const previousId = this.lastProfileId
    this.lastProfileId = profileId
    for (const handler of this.profileListeners) {
      try {
        handler({ profileId, previousId })
      } catch (error) {
        FreeTube.log('onProfileChange handler failed', error)
      }
    }
  }

  mount(slot, node) {
    if (typeof slot !== 'string' || !node) {
      return () => {}
    }

    const entry = { slot, node }
    this.mounts.push(entry)
    this.applyMount(entry)
    return () => {
      this.mounts = this.mounts.filter((item) => item !== entry)
      node.remove()
    }
  }

  applyMounts() {
    for (const entry of this.mounts) {
      this.applyMount(entry)
    }
  }

  mountTarget(spec) {
    if (spec.selector) {
      const found = document.querySelector(spec.selector)
      if (found) {
        return found
      }
    }
    if (spec.key) {
      const found = this.lookup(spec.key)
      if (found) {
        return found
      }
    }
    if (spec.fallbackSelector) {
      const found = document.querySelector(spec.fallbackSelector)
      if (found) {
        return found
      }
    }
    if (spec.fallback) {
      return this.lookup(spec.fallback)
    }
    return null
  }

  applyMount(entry) {
    const spec = MOUNT_SLOTS[entry.slot]
    if (!spec) {
      return
    }

    const target = this.mountTarget(spec)
    if (!target) {
      return
    }

    if (spec.where === 'after') {
      if (entry.node.previousSibling !== target) {
        target.after(entry.node)
      }
    } else if (spec.where === 'before') {
      if (entry.node.nextSibling !== target) {
        target.before(entry.node)
      }
    } else if (spec.where === 'prepend') {
      if (entry.node.parentElement !== target || target.firstChild !== entry.node) {
        target.prepend(entry.node)
      }
    } else if (entry.node.parentElement !== target) {
      target.append(entry.node)
    }
  }

  lookup(key) {
    return document.querySelector(`[${FTUI_KEY}="${CSS.escape(key)}"]`) ||
      document.getElementById(keyToId(key))
  }

  onPlayerEvent(eventName, handler) {
    if (typeof eventName !== 'string' || typeof handler !== 'function') {
      return () => {}
    }

    let listeners = this.playerListeners.get(eventName)
    if (!listeners) {
      listeners = new Set()
      this.playerListeners.set(eventName, listeners)
    }
    listeners.add(handler)
    return () => {
      listeners.delete(handler)
    }
  }

  emitPlayer(eventName, payload) {
    const listeners = this.playerListeners.get(eventName)
    if (!listeners) {
      return
    }

    for (const handler of listeners) {
      try {
        handler(payload)
      } catch (error) {
        FreeTube.log('player event handler failed', error)
      }
    }
  }

  syncPlayer() {
    const container = this.lookup('player.player')
    const video = this.lookup('player.video') || container?.querySelector('video') || null
    const player = getShakaPlayer(container, video)

    if (player !== this.currentPlayer) {
      this.unbindPlayerEvents()
      this.currentPlayer = player
      this.currentVideo = video
      if (player) {
        this.bindPlayerEvents(player, video)
        this.emitPlayer('player-ready', { player, video, container })
      }
      return
    }

    if (video && video !== this.currentVideo) {
      this.bindVideoTime(video)
    }
  }

  bindPlayerEvents(player, video) {
    const onTracks = () => {
      this.emitPlayer('tracks-changed', { tracks: player.getTextTracks?.() || [] })
    }
    const onLoaded = () => this.emitPlayer('loaded', { player, video })
    const onLoading = () => this.emitPlayer('loading', { player, video })

    this.listenPlayer(player, 'trackschanged', onTracks)
    this.listenPlayer(player, 'loaded', onLoaded)
    this.listenPlayer(player, 'loading', onLoading)
    this.bindVideoTime(video)
  }

  bindVideoTime(video) {
    if (this.currentVideo && this.onTimeUpdate) {
      this.currentVideo.removeEventListener('timeupdate', this.onTimeUpdate)
    }

    this.currentVideo = video || null
    if (!video) {
      return
    }

    this.onTimeUpdate = () => {
      this.emitPlayer('timeupdate', {
        currentTime: video.currentTime,
        duration: video.duration
      })
    }
    video.addEventListener('timeupdate', this.onTimeUpdate)
  }

  listenPlayer(player, eventName, handler) {
    player.addEventListener(eventName, handler)
    this.playerEventBindings.push({ player, eventName, handler })
  }

  unbindPlayerEvents() {
    for (const { player, eventName, handler } of this.playerEventBindings) {
      try {
        player.removeEventListener(eventName, handler)
      } catch { }
    }
    this.playerEventBindings = []
    if (this.currentVideo && this.onTimeUpdate) {
      this.currentVideo.removeEventListener('timeupdate', this.onTimeUpdate)
    }
    this.onTimeUpdate = null
    this.currentPlayer = null
    this.currentVideo = null
  }

  onDomChange(handler) {
    if (typeof handler !== 'function') {
      return () => {}
    }

    this.domListeners.add(handler)
    return () => {
      this.domListeners.delete(handler)
    }
  }

  notifyDomChange(keys) {
    for (const handler of this.domListeners) {
      try {
        handler(keys)
      } catch (error) {
        FreeTube.log('dom.onChange handler failed', error)
      }
    }
  }

  mountSettingsExtra(pluginId, render) {
    if (typeof pluginId !== 'string' || typeof render !== 'function') {
      return () => {}
    }

    this.extras.set(pluginId, render)

    if (this.active?.pluginId === pluginId) {
      this.renderActive()
    }

    return () => {
      if (this.extras.get(pluginId) === render) {
        this.extras.delete(pluginId)
      }

      if (this.active?.pluginId === pluginId) {
        this.teardownActiveKeepTarget()
      }
    }
  }

  onPanel(payload) {
    this.teardownActive()

    if (!payload?.open || !payload.root) {
      return
    }

    this.active = {
      pluginId: payload.pluginId,
      root: payload.root,
      cleanup: null
    }
    this.renderActive()
  }

  renderActive() {
    if (!this.active?.root) {
      return
    }

    this.teardownActiveKeepTarget()
    const render = this.extras.get(this.active.pluginId)
    if (!render) {
      return
    }

    try {
      const cleanup = render(this.active.root)
      this.active.cleanup = typeof cleanup === 'function' ? cleanup : null
    } catch (error) {
      FreeTube.log('Settings extra failed', error)
    }
  }

  teardownActiveKeepTarget() {
    if (!this.active) {
      return
    }

    try {
      this.active.cleanup?.()
    } catch { }

    this.active.cleanup = null
    this.active.root.replaceChildren()
  }

  teardownActive() {
    this.teardownActiveKeepTarget()
    this.active = null
  }
}
