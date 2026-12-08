/**
 * Custom theme styles must load after app CSS and plugin styles so YouTube
 * (and other full themes) can restyle FreeTube and plugin-injected UI.
 * App CSS may live in <head> or at the end of <body> (webpack inject).
 */

let placingThemeStyles = false
let themeOrderObserver = null

/**
 * @returns {HTMLElement}
 */
function themeStyleParent() {
  return document.body || document.head
}

/**
 * @param {HTMLStyleElement} style
 */
export function insertPluginStyle(style) {
  const firstTheme = document.querySelector('style[data-ft-theme]')
  if (firstTheme?.parentNode) {
    firstTheme.parentNode.insertBefore(style, firstTheme)
    return
  }

  document.head.appendChild(style)
}

/**
 * @param {HTMLStyleElement} style
 */
export function insertThemeStyle(style) {
  themeStyleParent().appendChild(style)
}

export function placeThemeStylesLast() {
  const parent = themeStyleParent()
  if (!parent) {
    return
  }

  placingThemeStyles = true
  try {
    for (const node of document.querySelectorAll('style[data-ft-theme]')) {
      parent.appendChild(node)
    }
  } finally {
    placingThemeStyles = false
  }
}

/**
 * Webpack, Vue, and plugins can insert styles after the theme on startup.
 * Keep theme tags as the last elements in <body> so they actually win.
 */
export function watchThemeStyleOrder() {
  if (themeOrderObserver || typeof MutationObserver === 'undefined') {
    return
  }

  themeOrderObserver = new MutationObserver(() => {
    if (placingThemeStyles) {
      return
    }

    const themes = document.querySelectorAll('style[data-ft-theme]')
    if (themes.length === 0) {
      return
    }

    const parent = themeStyleParent()
    const lastTheme = themes[themes.length - 1]
    if (lastTheme.parentNode === parent && parent.lastElementChild === lastTheme) {
      return
    }

    placeThemeStylesLast()
  })

  themeOrderObserver.observe(document.head, { childList: true })
  if (document.body) {
    themeOrderObserver.observe(document.body, { childList: true })
  }
}
