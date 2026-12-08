function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function commentsLoadButton() {
  const tagged = pluginUi()?.dom?.get('player.commentsLoad')
  if (tagged) {
    return tagged
  }

  return document.querySelector('.watchVideo .getCommentsTitle, .getCommentsTitle')
}

function commentsAlreadyOpen() {
  if (pluginUi()?.dom?.get('player.commentsTitle')) {
    return true
  }

  return Boolean(document.querySelector('.watchVideo .commentsTitle, .commentsTitle, .watchVideo .comment'))
}

function isLiveWatchPage() {
  return Boolean(pluginUi()?.dom?.get('player.liveChat') || document.querySelector('.popoutChatButton, .liveChatMessage'))
}

function clickEl(el) {
  if (typeof el.click === 'function') {
    el.click()
    return
  }

  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }))
}

module.exports = class VideoCommentsAutoReload {
  start() {
    this.videoId = null
    this.loadedFor = null
    this.timer = null
    this.attempts = 0

    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.attach()
      }
    })

    this.attach()
    FreeTube.log('Video Comments AutoReload started')
  }

  attach() {
    this.offPage?.()
    this.offDom?.()

    const ui = pluginUi()
    if (!ui) {
      return
    }

    this.offPage = ui.onPage('*', (page) => {
      this.onPage(page)
    })
    this.offDom = ui.dom?.onChange?.(() => {
      if (this.videoId && this.loadedFor !== this.videoId) {
        this.tryLoad()
      }
    })
  }

  stop() {
    this.clearTimer()
    this.offPage?.()
    this.offDom?.()
    this.offPluginStarted?.()
  }

  onPage(page) {
    if (page?.name !== 'watch' || !page.videoId) {
      this.videoId = null
      this.loadedFor = null
      this.clearTimer()
      return
    }

    if (page.videoId === this.videoId && this.loadedFor === page.videoId) {
      return
    }

    this.videoId = page.videoId
    this.loadedFor = null
    this.attempts = 0
    this.schedule()
  }

  schedule() {
    this.clearTimer()
    this.timer = setTimeout(() => this.tryLoad(), 300)
  }

  tryLoad() {
    this.timer = null
    if (!this.videoId || this.loadedFor === this.videoId) {
      return
    }

    if (commentsAlreadyOpen() || isLiveWatchPage()) {
      this.loadedFor = this.videoId
      return
    }

    const button = commentsLoadButton()
    if (button) {
      clickEl(button)
      this.loadedFor = this.videoId
      FreeTube.log('Loaded comments for', this.videoId)
      return
    }

    this.attempts += 1
    if (this.attempts < 40) {
      this.timer = setTimeout(() => this.tryLoad(), 250)
    }
  }

  clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }
}
