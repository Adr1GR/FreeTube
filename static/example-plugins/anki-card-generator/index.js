const PLUGIN_MODEL_NAME = 'FreeTube'

const DEFAULTS = {
  ankiUrl: 'http://127.0.0.1:8765',
  apiKey: '',
  defaultDeck: '',
  defaultModel: PLUGIN_MODEL_NAME,
  targetLanguage: 'es',
  tags: 'freetube',
  includeClip: true,
  clipDurationSeconds: 4,
  addFurigana: true,
  pauseOnHover: true
}

function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function mergeSettings(raw) {
  const settings = { ...DEFAULTS }
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(DEFAULTS)) {
      if (raw[key] !== undefined && raw[key] !== null) {
        settings[key] = raw[key]
      }
    }
  }
  settings.includeClip = Boolean(settings.includeClip)
  settings.clipDurationSeconds = clampClipDuration(settings.clipDurationSeconds)
  settings.addFurigana = Boolean(settings.addFurigana)
  settings.pauseOnHover = Boolean(settings.pauseOnHover)
  settings.ankiUrl = String(settings.ankiUrl || DEFAULTS.ankiUrl).replace(/\/+$/, '')
  settings.apiKey = String(settings.apiKey || '').trim()
  settings.defaultDeck = String(settings.defaultDeck || '').trim()
  settings.defaultModel = String(settings.defaultModel || DEFAULTS.defaultModel).trim() || DEFAULTS.defaultModel
  settings.targetLanguage = String(settings.targetLanguage || DEFAULTS.targetLanguage).trim() || DEFAULTS.targetLanguage
  settings.tags = String(settings.tags || '').trim()
  return settings
}

function parseTags(value) {
  return String(value || '')
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

const BASIC_MODEL_NAMES = [
  PLUGIN_MODEL_NAME,
  'Basic',
  'Básica',
  'Básico',
  'Basique',
  'Einfach',
  'Basico',
  'Basic (and reversed card)',
  'Básica (y tarjeta invertida)'
]

function isClozeModel(name) {
  return /cloze|ocultar|lücken|穴埋め/i.test(name)
}

function preferredModel(models, wanted) {
  const names = Array.isArray(models) ? models.filter(Boolean) : []
  if (wanted && names.includes(wanted)) {
    return wanted
  }

  const usable = names.filter((name) => !isClozeModel(name))
  const list = usable.length > 0 ? usable : names
  for (const name of BASIC_MODEL_NAMES) {
    if (list.includes(name)) {
      return name
    }
  }

  const fuzzy = list.find((name) => /basic|básic|basique|einfach/i.test(name))
  return fuzzy || list[0] || ''
}

function normalizeFieldName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
}

function findField(fieldNames, patterns) {
  return fieldNames.find((name) => {
    const normalized = normalizeFieldName(name)
    return patterns.some((pattern) => pattern.test(normalized))
  })
}

function mapNoteFields(fieldNames, payload) {
  const fields = {}
  for (const name of fieldNames) {
    fields[name] = ''
  }

  if (fieldNames.length === 0) {
    return fields
  }

  const front = findField(fieldNames, [
    /^(front|anverso|recto|vorderseite|question|pregunta|expression|word|palabra)$/,
    /front|anverso|expression/
  ]) || fieldNames[0]

  const back = findField(fieldNames, [
    /^(back|reverso|verso|ruckseite|answer|respuesta|meaning|definition|significado)$/,
    /back|reverso|meaning|definition/
  ]) || fieldNames.find((name) => name !== front) || front

  fields[front] = payload.word
  if (back === front) {
    fields[front] = `${payload.word}<br><br>${payload.back}`
  } else {
    fields[back] = payload.back
  }

  const sentenceField = findField(fieldNames, [/sentence|frase|example|ejemplo|例文/])
  if (sentenceField && sentenceField !== front && sentenceField !== back) {
    fields[sentenceField] = payload.sentence
  }

  const extraField = findField(fieldNames, [/^extra$/, /context|notes|detalle/])
  if (extraField && extraField !== front && extraField !== back && extraField !== sentenceField) {
    fields[extraField] = payload.extra || payload.sentence || ''
    if (payload.meaning) {
      fields[back] = payload.meaning
    }
  }

  return fields
}

function markAppInput(el) {
  el.classList.add('ft-input')
  el.setAttribute('autocomplete', 'off')
  return el
}

const LANGUAGE_LABELS = {
  ar: 'Arabic',
  bn: 'Bengali',
  ca: 'Catalan',
  'zh-CN': 'Chinese (Simplified)',
  'zh-TW': 'Chinese (Traditional)',
  cs: 'Czech',
  da: 'Danish',
  nl: 'Dutch',
  en: 'English',
  fi: 'Finnish',
  fr: 'French',
  de: 'German',
  el: 'Greek',
  he: 'Hebrew',
  hi: 'Hindi',
  hu: 'Hungarian',
  id: 'Indonesian',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  ms: 'Malay',
  no: 'Norwegian',
  pl: 'Polish',
  pt: 'Portuguese',
  ro: 'Romanian',
  ru: 'Russian',
  es: 'Spanish',
  sv: 'Swedish',
  tl: 'Tagalog',
  th: 'Thai',
  tr: 'Turkish',
  uk: 'Ukrainian',
  vi: 'Vietnamese'
}

function languageLabel(code) {
  return LANGUAGE_LABELS[code] || code
}

function guessSourceLang(text) {
  if (/[\u3040-\u30FF]/.test(text)) {
    return 'ja'
  }
  if (/[\uAC00-\uD7AF]/.test(text)) {
    return 'ko'
  }
  if (/[\u4E00-\u9FFF]/.test(text)) {
    return 'zh-CN'
  }
  if (/[\u0400-\u04FF]/.test(text)) {
    return 'ru'
  }
  if (/[\u0600-\u06FF]/.test(text)) {
    return 'ar'
  }
  if (/[\u0E00-\u0E7F]/.test(text)) {
    return 'th'
  }
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi'
  }
  return 'en'
}

async function readJson(response) {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return response.json()
}

async function translateGoogle(text, target) {
  const url = 'https://translate.googleapis.com/translate_a/single?' + new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: target,
    dt: 't',
    q: text
  })
  const data = await readJson(await FreeTube.http.fetch(url))
  const translated = Array.isArray(data?.[0])
    ? data[0].map((part) => (part && part[0]) || '').join('')
    : ''
  if (!translated.trim()) {
    throw new Error('empty Google result')
  }
  return translated.trim()
}

async function translateLingva(text, target) {
  const url = `https://lingva.ml/api/v1/auto/${encodeURIComponent(target)}/${encodeURIComponent(text)}`
  const data = await readJson(await FreeTube.http.fetch(url))
  const translated = String(data?.translation || '').trim()
  if (!translated) {
    throw new Error('empty Lingva result')
  }
  return translated
}

async function translateMyMemory(text, target) {
  const url = 'https://api.mymemory.translated.net/get?' + new URLSearchParams({
    q: text,
    langpair: `${guessSourceLang(text)}|${target}`
  })
  const data = await readJson(await FreeTube.http.fetch(url))
  const translated = String(data?.responseData?.translatedText || '').trim()
  if (!translated || Number(data?.responseStatus) >= 400) {
    throw new Error('empty MyMemory result')
  }
  return translated
}

async function translateText(text, target) {
  const query = String(text || '').trim()
  const lang = String(target || '').trim()
  if (!query || !lang) {
    return ''
  }

  const errors = []
  for (const fn of [translateGoogle, translateLingva, translateMyMemory]) {
    try {
      return await fn(query, lang)
    } catch (error) {
      errors.push(error)
    }
  }

  const last = errors[errors.length - 1]
  throw last instanceof Error ? last : new Error('Translation failed')
}

function hasKanji(text) {
  return /[\u4E00-\u9FFF]/.test(text)
}

function kataToHira(text) {
  return String(text || '').replaceAll(/[\u30A1-\u30F6]/g, (char) => {
    return String.fromCharCode(char.charCodeAt(0) - 0x60)
  })
}

function rubyToken(surface, reading) {
  const text = String(surface || '')
  const hira = kataToHira(reading)
  if (!text) {
    return ''
  }
  if (!hira || !hasKanji(text) || kataToHira(text) === hira) {
    return escapeHtml(text)
  }
  return `<ruby>${escapeHtml(text)}<rp>(</rp><rt>${escapeHtml(hira)}</rt><rp>)</rp></ruby>`
}

function tokensToRuby(tokens) {
  return tokens.map((token) => {
    return rubyToken(token.surface || token.text || '', token.reading || token.kana || '')
  }).join('')
}

async function furiganaShirabe(text) {
  const response = await FreeTube.http.fetch('https://shirabe.dev/api/v1/text/furigana', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  })
  const data = await readJson(response)
  if (!Array.isArray(data?.tokens) || data.tokens.length === 0) {
    throw new Error('empty Shirabe furigana')
  }
  return tokensToRuby(data.tokens)
}

function parseBraceRuby(value) {
  const raw = String(value || '')
  if (!raw.trim()) {
    throw new Error('empty ruby result')
  }

  let last = 0
  let html = ''
  const pattern = /\{([^／/}]+)[／/]([^}]+)\}/g
  let match = pattern.exec(raw)
  while (match) {
    html += escapeHtml(raw.slice(last, match.index))
    html += rubyToken(match[1], match[2])
    last = match.index + match[0].length
    match = pattern.exec(raw)
  }
  html += escapeHtml(raw.slice(last))
  return html
}

async function furiganaRyuuneko(text) {
  const url = 'https://ryuuneko.com/furigana?' + new URLSearchParams({
    text,
    mode: 'ruby'
  })
  const data = await readJson(await FreeTube.http.fetch(url))
  const raw = String(data?.result || data?.ruby || data?.text || '')
  if (!/\{.+[／/].+\}/.test(raw)) {
    throw new Error('empty Ryuuneko furigana')
  }
  return parseBraceRuby(raw)
}

const jishoReadingCache = new Map()

async function jishoReading(word) {
  if (jishoReadingCache.has(word)) {
    return jishoReadingCache.get(word)
  }
  const url = 'https://jisho.org/api/v1/search/words?' + new URLSearchParams({ keyword: word })
  const data = await readJson(await FreeTube.http.fetch(url))
  const reading = kataToHira(String(data?.data?.[0]?.japanese?.[0]?.reading || ''))
  jishoReadingCache.set(word, reading)
  return reading
}

async function furiganaJisho(text) {
  const segments = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map((item) => item.segment)
    : [text]
  const parts = []
  for (const segment of segments) {
    if (!hasKanji(segment)) {
      parts.push(escapeHtml(segment))
      continue
    }
    try {
      parts.push(rubyToken(segment, await jishoReading(segment)))
    } catch {
      parts.push(escapeHtml(segment))
    }
  }
  return parts.join('')
}

async function toFuriganaHtml(text) {
  const query = String(text || '').trim()
  if (!query) {
    return ''
  }
  if (!hasKanji(query)) {
    return escapeHtml(query)
  }

  const errors = []
  for (const fn of [furiganaShirabe, furiganaRyuuneko, furiganaJisho]) {
    try {
      const html = await fn(query)
      if (html.trim()) {
        return html
      }
    } catch (error) {
      errors.push(error)
    }
  }

  FreeTube.log('Furigana failed', errors[errors.length - 1])
  return escapeHtml(query)
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function tokenize(text) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const locale = /[\u3040-\u30FF\u3400-\u9FFF]/.test(text) ? 'ja' : undefined
    return [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)].map((item) => ({
      text: item.segment,
      word: Boolean(item.isWordLike) || /[^\s\p{P}\p{S}]/u.test(item.segment)
    }))
  }

  return text.split(/(\s+)/).map((chunk) => ({
    text: chunk,
    word: chunk.length > 0 && !/^\s+$/.test(chunk) && /[^\s]/.test(chunk)
  }))
}

function wrapWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue) {
        return NodeFilter.FILTER_REJECT
      }
      if (node.parentElement?.closest('.ft-anki-word, .ft-anki-modal')) {
        return NodeFilter.FILTER_REJECT
      }
      return NodeFilter.FILTER_ACCEPT
    }
  })

  const nodes = []
  while (walker.nextNode()) {
    nodes.push(walker.currentNode)
  }

  for (const node of nodes) {
    const parts = tokenize(node.nodeValue)
    if (!parts.some((part) => part.word)) {
      continue
    }

    const fragment = document.createDocumentFragment()
    for (const part of parts) {
      if (part.word) {
        const word = document.createElement('span')
        word.className = 'ft-anki-word'
        word.style.pointerEvents = 'auto'
        word.textContent = part.text
        fragment.append(word)
      } else {
        fragment.append(document.createTextNode(part.text))
      }
    }
    node.parentNode.replaceChild(fragment, node)
  }

  for (const child of root.children) {
    child.style.pointerEvents = 'auto'
  }
}

function unwrapWords(root) {
  if (!root) {
    return
  }

  root.querySelectorAll('.ft-anki-word').forEach((word) => {
    word.replaceWith(document.createTextNode(word.textContent || ''))
  })
  root.normalize()
}

function cueText(word) {
  const cue = word.closest('.shaka-text-container > *, [data-ftui="player.captions"] > *')
  return (cue?.textContent || word.textContent || '').replaceAll(/\s+/g, ' ').trim()
}

const CLIP_BACK_RATIO = 0.75
const CLIP_FORWARD_RATIO = 0.25
const CLIP_DURATION_DEFAULT = 4
const CLIP_DURATION_MIN = 1
const CLIP_DURATION_MAX = 20
const CLIP_MAX_WIDTH = 1280
const CLIP_FPS = 24
const CLIP_VIDEO_BPS = 2000000
const CLIP_AUDIO_BPS = 96000
const CLIP_PLAYBACK_VOLUME = 0.3

function clampClipDuration(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) {
    return CLIP_DURATION_DEFAULT
  }
  return Math.min(CLIP_DURATION_MAX, Math.max(CLIP_DURATION_MIN, Math.round(n)))
}

function formatClipSeconds(value) {
  const n = Math.round(Number(value) * 10) / 10
  if (!Number.isFinite(n)) {
    return '0'
  }
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function clipWindow(currentTime, durationSeconds, videoDuration) {
  const total = clampClipDuration(durationSeconds)
  const lookback = total * CLIP_BACK_RATIO
  const lookahead = total * CLIP_FORWARD_RATIO
  const start = Math.max(0, currentTime - lookback)
  const maxEnd = Number.isFinite(videoDuration) && videoDuration > 0
    ? videoDuration
    : currentTime + lookahead
  const end = Math.min(maxEnd, currentTime + lookahead)
  return {
    start,
    duration: Math.max(0.4, end - start),
    lookback,
    lookahead
  }
}

function clipHintText(durationSeconds) {
  const total = clampClipDuration(durationSeconds)
  return `Records ${formatClipSeconds(total * CLIP_BACK_RATIO)} s before and ${formatClipSeconds(total * CLIP_FORWARD_RATIO)} s after where the video is now.`
}

function pickRecorderMime() {
  const types = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=h264,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ]
  return types.find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) || ''
}

function clipExtension(mimeType) {
  return String(mimeType || '').startsWith('video/mp4') ? 'mp4' : 'webm'
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error || new Error('Could not read clip'))
    reader.readAsDataURL(blob)
  })
}

function waitOnce(target, name, timeoutMs) {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) {
        return
      }
      done = true
      clearTimeout(timer)
      target.removeEventListener(name, finish)
      resolve()
    }
    const timer = setTimeout(finish, timeoutMs)
    target.addEventListener(name, finish)
  })
}

function waitForPlaying(video, timeoutMs = 2500) {
  if (!video.paused && video.readyState >= 2) {
    return Promise.resolve()
  }
  return waitOnce(video, 'playing', timeoutMs)
}

function waitForFrame(video, timeoutMs = 800) {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) {
        return
      }
      done = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, timeoutMs)
    if (typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(() => finish())
      return
    }
    video.addEventListener('timeupdate', finish, { once: true })
  })
}

function clipSize(video) {
  const sourceWidth = video.videoWidth || 1280
  const width = Math.min(CLIP_MAX_WIDTH, sourceWidth)
  const height = Math.max(2, Math.round(width * (video.videoHeight || 9) / (sourceWidth || 16)))
  return { width, height }
}

function createRecorder(stream, mimeType) {
  const options = [
    {
      mimeType,
      bitsPerSecond: CLIP_VIDEO_BPS + CLIP_AUDIO_BPS,
      videoBitsPerSecond: CLIP_VIDEO_BPS,
      audioBitsPerSecond: CLIP_AUDIO_BPS
    },
    { mimeType, videoBitsPerSecond: CLIP_VIDEO_BPS, audioBitsPerSecond: CLIP_AUDIO_BPS },
    { mimeType, videoBitsPerSecond: CLIP_VIDEO_BPS },
    { mimeType }
  ]
  for (const option of options) {
    try {
      return new MediaRecorder(stream, option)
    } catch {}
  }
  return new MediaRecorder(stream)
}

function startCanvasCapture(video) {
  const { width, height } = clipSize(video)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.style.cssText = [
    'position:fixed',
    'left:-10000px',
    'top:0',
    `width:${width}px`,
    `height:${height}px`,
    'opacity:0',
    'pointer-events:none'
  ].join(';')
  const host = document.fullscreenElement || document.body
  host.append(canvas)

  const context = canvas.getContext('2d', { alpha: false, desynchronized: true })
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(video, 0, 0, width, height)

  const stream = canvas.captureStream(CLIP_FPS)
  const canvasTrack = stream.getVideoTracks()[0]
  let frameCallback = 0
  let drawTimer = 0

  const draw = () => {
    try {
      context.drawImage(video, 0, 0, width, height)
      canvasTrack?.requestFrame?.()
    } catch {}
  }

  if (typeof video.requestVideoFrameCallback === 'function') {
    const onFrame = () => {
      draw()
      frameCallback = video.requestVideoFrameCallback(onFrame)
    }
    frameCallback = video.requestVideoFrameCallback(onFrame)
  } else {
    drawTimer = window.setInterval(draw, Math.round(1000 / CLIP_FPS))
  }

  return {
    stream,
    width,
    height,
    stop() {
      window.clearInterval(drawTimer)
      if (frameCallback && typeof video.cancelVideoFrameCallback === 'function') {
        video.cancelVideoFrameCallback(frameCallback)
      }
      stream.getTracks().forEach((track) => track.stop())
      canvas.remove()
    }
  }
}

function liveCapture(video) {
  try {
    return video.captureStream?.(0) || video.captureStream?.() || video.mozCaptureStream?.(0) || null
  } catch {
    return null
  }
}

function waitForSeek(video, timeoutMs = 2500) {
  if (!video.seeking) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs)
    video.addEventListener('seeked', () => {
      clearTimeout(timer)
      resolve()
    }, { once: true })
  })
}

function waitUntilTime(video, target, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, timeoutMs)
    function finish() {
      clearTimeout(timer)
      video.removeEventListener('timeupdate', onTime)
      video.removeEventListener('ended', finish)
      resolve()
    }
    function onTime() {
      if (video.currentTime >= target || video.ended) {
        finish()
      }
    }
    video.addEventListener('timeupdate', onTime)
    video.addEventListener('ended', finish, { once: true })
    if (video.currentTime >= target || video.ended) {
      finish()
    }
  })
}

function captureFrame(video, width = 1280) {
  if (!video || video.readyState < 2 || video.videoWidth < 2) {
    return null
  }

  const height = Math.max(2, Math.round(width * (video.videoHeight || 9) / (video.videoWidth || 16)))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    canvas.getContext('2d').drawImage(video, 0, 0, width, height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
    const comma = dataUrl.indexOf(',')
    if (comma < 0) {
      return null
    }
    return {
      data: dataUrl.slice(comma + 1),
      filename: `freetube-${Date.now()}-poster.jpg`
    }
  } catch {
    return null
  }
}

function clipMarkup(clipName, posterName) {
  if (!clipName) {
    return posterName ? `<img class="clip" src="${escapeHtml(posterName)}" alt="">` : ''
  }

  const poster = posterName ? ` poster="${escapeHtml(posterName)}"` : ''
  const vol = `this.volume=${CLIP_PLAYBACK_VOLUME}`
  return `<video class="clip" controls autoplay playsinline preload="metadata" onloadstart="${vol}" onloadedmetadata="${vol}" oncanplay="${vol}"${poster} src="${escapeHtml(clipName)}"></video>`
}

async function captureClip(video, durationSeconds = CLIP_DURATION_DEFAULT) {
  if (!video || video.readyState < 2 || video.videoWidth < 2) {
    return null
  }

  const poster = captureFrame(video, Math.min(1280, video.videoWidth || 1280))
  if (typeof MediaRecorder === 'undefined') {
    return poster ? { poster } : null
  }

  const mimeType = pickRecorderMime()
  if (!mimeType) {
    return poster ? { poster } : null
  }

  const origTime = video.currentTime
  const origPaused = video.paused
  const origMuted = video.muted
  const origRate = video.playbackRate
  const { start, duration } = clipWindow(origTime, durationSeconds, Number(video.duration))

  let canvasCapture = null
  let recorder = null
  const chunks = []

  try {
    video.muted = false
    video.playbackRate = 1
    video.currentTime = start
    await waitForSeek(video)
    try {
      await video.play()
    } catch {
      return poster ? { poster } : null
    }
    await waitForPlaying(video)
    await waitForFrame(video)

    canvasCapture = startCanvasCapture(video)
    const live = liveCapture(video)
    const stream = new MediaStream([
      ...canvasCapture.stream.getVideoTracks(),
      ...(live?.getAudioTracks?.() || [])
    ])
    FreeTube.log('Anki clip canvas', clipSize(video), mimeType)

    recorder = createRecorder(stream, mimeType)
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data)
      }
    })
    const stopped = new Promise((resolve, reject) => {
      recorder.addEventListener('stop', () => resolve(), { once: true })
      recorder.addEventListener('error', () => reject(new Error('Could not record clip')), { once: true })
    })

    recorder.start()
    await waitUntilTime(video, start + duration, (duration + 2) * 1000)
    if (recorder.state === 'recording') {
      recorder.stop()
    }
    await stopped
  } finally {
    canvasCapture?.stop()
    video.pause()
    video.playbackRate = origRate
    video.muted = origMuted
    video.currentTime = origTime
    await waitForSeek(video)
    if (!origPaused) {
      video.pause()
    }
  }

  const blob = new Blob(chunks, { type: mimeType.split(';')[0] })
  FreeTube.log('Anki clip size', blob.size, mimeType)
  if (blob.size < 200) {
    return poster ? { poster } : null
  }

  return {
    data: await blobToBase64(blob),
    filename: `freetube-${Date.now()}-clip.${clipExtension(mimeType)}`,
    poster
  }
}

function field(labelText, control) {
  const wrap = document.createElement('div')
  wrap.className = 'ft-anki-field'
  const label = document.createElement('label')
  label.textContent = labelText
  wrap.append(label, control)
  return wrap
}

module.exports = class AnkiCardGenerator {
  start() {
    this.settings = { ...DEFAULTS }
    this.lastDeck = ''
    this.lastModel = ''
    this.pausedByPlugin = false
    this.hovering = false
    this.modalOpen = false
    this.wrapping = false
    this.wrapFrame = 0
    this.observed = null
    this.observer = null
    this.modal = null
    this.resumeTimer = 0
    this.capturingClip = false

    this.loadState().then(() => {
      this.attach()
    })

    this.offSettings = FreeTube.on('settings-change', (settings) => {
      this.onSettingsChange(settings)
    })
    this.offRoute = FreeTube.on('route-change', () => {
      this.closeModal()
      this.resumeNow()
      this.attach()
    })
    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.attach()
      }
    })

    this.onKeydown = (event) => {
      if (event.key === 'Escape' && this.modalOpen) {
        event.stopPropagation()
        this.closeModal(true)
      }
    }
    this.onPointerMove = (event) => this.handlePointerMove(event)
    this.onClickCapture = (event) => this.handleClick(event)

    document.addEventListener('keydown', this.onKeydown, true)
    document.addEventListener('pointermove', this.onPointerMove, true)
    document.addEventListener('click', this.onClickCapture, true)

    this.attach()
    this.findTimer = setInterval(() => this.bindCaptions(), 800)
    FreeTube.log('Anki Card Generator started')
  }

  stop() {
    this.closeModal()
    this.resumeNow()
    this.detachCaptions()
    this.offDom?.()
    this.offPlayerReady?.()
    this.offSettings?.()
    this.offRoute?.()
    this.offPluginStarted?.()
    document.removeEventListener('keydown', this.onKeydown, true)
    document.removeEventListener('pointermove', this.onPointerMove, true)
    document.removeEventListener('click', this.onClickCapture, true)
    clearInterval(this.findTimer)
    this.findTimer = null
    if (this.wrapFrame) {
      cancelAnimationFrame(this.wrapFrame)
    }
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer)
    }
  }

  onSettingsChange(settings) {
    this.settings = mergeSettings({ ...this.settings, ...settings })
    this.saveState()
  }

  async loadState() {
    try {
      const saved = await FreeTube.storage.get()
      this.settings = mergeSettings(saved)
      this.lastDeck = typeof saved?.lastDeck === 'string' ? saved.lastDeck : ''
      this.lastModel = typeof saved?.lastModel === 'string' ? saved.lastModel : ''
    } catch (error) {
      FreeTube.log('Could not load Anki settings', error)
      this.settings = { ...DEFAULTS }
    }
  }

  async saveState() {
    try {
      await FreeTube.storage.set({
        ...this.settings,
        lastDeck: this.lastDeck,
        lastModel: this.lastModel
      })
    } catch (error) {
      FreeTube.log('Could not save Anki settings', error)
    }
  }

  attach() {
    this.offDom?.()
    this.offPlayerReady?.()
    const ui = pluginUi()
    this.offDom = ui?.dom?.onChange?.(() => this.bindCaptions())
    this.offPlayerReady = ui?.player?.on?.('player-ready', () => this.bindCaptions())
    this.bindCaptions()
  }

  captionsEl() {
    return pluginUi()?.dom?.get('player.captions') ||
      document.querySelector('.shaka-text-container')
  }

  bindCaptions() {
    const container = this.captionsEl()
    if (!container) {
      this.detachCaptions()
      return
    }

    if (this.observed === container) {
      this.scheduleWrap()
      return
    }

    this.detachCaptions()
    this.observed = container
    container.style.zIndex = '10'
    container.style.pointerEvents = 'none'

    this.observer = new MutationObserver(() => this.scheduleWrap())
    this.observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    })
    this.scheduleWrap()
  }

  detachCaptions() {
    if (this.observed) {
      unwrapWords(this.observed)
    }
    this.observer?.disconnect()
    this.observer = null
    this.observed = null
  }

  scheduleWrap() {
    if (this.wrapFrame || this.wrapping) {
      return
    }

    this.wrapFrame = requestAnimationFrame(() => {
      this.wrapFrame = 0
      const container = this.observed || this.captionsEl()
      if (!container) {
        return
      }
      this.wrapping = true
      try {
        wrapWords(container)
      } finally {
        this.wrapping = false
      }
    })
  }

  stackAt(event) {
    return document.elementsFromPoint(event.clientX, event.clientY)
  }

  hitWord(event) {
    const fromTarget = event.target?.closest?.('.ft-anki-word')
    if (fromTarget) {
      return fromTarget
    }

    return this.stackAt(event).find((el) => el.classList?.contains('ft-anki-word')) || null
  }

  hitCaption(event) {
    if (event.target?.closest?.('.ft-anki-modal')) {
      return true
    }

    return this.stackAt(event).some((el) => {
      return el.classList?.contains('ft-anki-word') ||
        el.classList?.contains('shaka-text-container') ||
        el.getAttribute?.('data-ftui') === 'player.captions' ||
        Boolean(el.closest?.('.shaka-text-container, [data-ftui="player.captions"]'))
    })
  }

  handlePointerMove(event) {
    if (this.modalOpen) {
      return
    }

    if (this.hitCaption(event)) {
      this.pauseForHover()
    } else if (this.hovering) {
      this.scheduleResume()
    }
  }

  handleClick(event) {
    if (event.button !== 0 || this.modalOpen) {
      return
    }

    const word = this.hitWord(event)
    if (word) {
      event.preventDefault()
      event.stopPropagation()
      this.openModal(word)
      return
    }

    const cue = this.stackAt(event).find((el) => {
      const parent = el.parentElement
      return parent?.classList?.contains('shaka-text-container') ||
        parent?.getAttribute?.('data-ftui') === 'player.captions'
    })
    if (!cue || cue.classList.contains('ft-anki-modal')) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    this.openModal(cue)
  }

  videoEl() {
    return pluginUi()?.player?.getVideo?.() ||
      pluginUi()?.dom?.get('player.video') ||
      document.querySelector('.ftVideoPlayer video, video.player, video')
  }

  pauseForHover() {
    this.hovering = true
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer)
      this.resumeTimer = 0
    }
    if (!this.settings.pauseOnHover || this.modalOpen || this.capturingClip) {
      return
    }

    const video = this.videoEl()
    if (!video || video.paused) {
      return
    }

    this.pausedByPlugin = true
    video.pause()
  }

  scheduleResume() {
    this.hovering = false
    if (this.modalOpen || !this.pausedByPlugin) {
      return
    }

    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer)
    }
    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = 0
      if (!this.hovering && !this.modalOpen) {
        this.resumeNow()
      }
    }, 180)
  }

  resumeNow() {
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer)
      this.resumeTimer = 0
    }
    if (!this.pausedByPlugin || this.capturingClip) {
      return
    }

    this.pausedByPlugin = false
    const video = this.videoEl()
    if (video && video.paused) {
      Promise.resolve(pluginUi()?.player?.play?.() || video.play?.()).catch(() => {})
    }
  }

  async anki(action, params = {}) {
    const url = this.settings.ankiUrl || DEFAULTS.ankiUrl
    const body = { action, version: 6, params }
    if (this.settings.apiKey) {
      body.key = this.settings.apiKey
    }

    let response
    try {
      response = await FreeTube.http.fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
    } catch {
      throw new Error('Could not reach Anki. Open Anki with AnkiConnect installed.')
    }

    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(payload.error || `AnkiConnect answered ${response.status}`)
    }
    if (payload.error) {
      throw new Error(payload.error)
    }
    return payload.result
  }

  pluginModelSpec() {
    return {
      modelName: PLUGIN_MODEL_NAME,
      inOrderFields: ['Front', 'Back', 'Extra'],
      isCloze: false,
      css: [
        '.card {',
        '  font-family: "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", "Noto Sans", system-ui, sans-serif;',
        '  font-size: 36px;',
        '  text-align: center;',
        '  color: #252522;',
        '  background-color: #faf8f4;',
        '  line-height: 1.55;',
        '  padding: 32px 20px;',
        '  box-sizing: border-box;',
        '}',
        '.card-content {',
        '  max-width: 900px;',
        '  margin: 0 auto;',
        '}',
        '.label {',
        '  margin-bottom: 10px;',
        '  font-size: 0.28em;',
        '  font-weight: 700;',
        '  letter-spacing: 0.18em;',
        '  color: #9a978f;',
        '  text-transform: uppercase;',
        '}',
        '.word {',
        '  font-size: 1.25em;',
        '  font-weight: 700;',
        '  letter-spacing: 0.04em;',
        '  line-height: 1.85;',
        '  padding-top: 0.35em;',
        '  color: #1f2520;',
        '}',
        '.word.hide-furigana {',
        '  line-height: 1.35;',
        '  padding-top: 0;',
        '}',
        'hr#answer {',
        '  width: 52%;',
        '  max-width: 420px;',
        '  height: 0;',
        '  margin: 28px auto;',
        '  border: none;',
        '  border-top: 1px solid rgba(0, 0, 0, 0.14);',
        '}',
        '.meaning {',
        '  font-size: 0.78em;',
        '  font-weight: 500;',
        '  line-height: 1.55;',
        '  color: #3f5946;',
        '}',
        '.extra {',
        '  margin-top: 28px;',
        '  padding-top: 22px;',
        '  border-top: 1px solid rgba(0, 0, 0, 0.08);',
        '  font-size: 0.58em;',
        '  font-weight: 400;',
        '  line-height: 1.7;',
        '  color: #77736c;',
        '}',
        '.extra-content {',
        '  max-width: 780px;',
        '  margin: 0 auto;',
        '}',
        '.extra blockquote,',
        '.sentence,',
        '.sentence-meaning {',
        '  margin: 10px auto 0;',
        '  padding: 0;',
        '  max-width: 780px;',
        '  text-align: inherit;',
        '  font-size: 1.12em;',
        '  font-weight: 400;',
        '  font-style: normal;',
        '  line-height: 1.7;',
        '  color: #77736c;',
        '  background: none;',
        '  border: none;',
        '  border-radius: 0;',
        '}',
        '.extra blockquote p:first-child { margin-top: 0; }',
        '.extra blockquote p:last-child { margin-bottom: 0; }',
        '.hide-furigana rt,',
        '.hide-furigana rp {',
        '  display: none;',
        '}',
        'ruby { ruby-position: over; }',
        'rt {',
        '  font-size: 0.42em;',
        '  font-weight: 500;',
        '  letter-spacing: 0;',
        '  color: #88847e;',
        '}',
        'audio {',
        '  width: 100%;',
        '  max-width: 420px;',
        '  margin: 16px auto 0;',
        '}',
        '.extra video, .clip {',
        '  display: block;',
        '  width: 100%;',
        '  max-width: 720px;',
        '  height: auto;',
        '  margin: 18px auto 0;',
        '  border-radius: 12px;',
        '  background: #000;',
        '}',
        '.extra img {',
        '  display: block;',
        '  max-width: 100%;',
        '  max-height: 500px;',
        '  margin: 18px auto 0;',
        '  border-radius: 12px;',
        '}',
        '.nightMode .card {',
        '  color: #ece9e2;',
        '  background-color: #161513;',
        '}',
        '.nightMode .word { color: #f2efe8; }',
        '.nightMode .label { color: #8f8b83; }',
        '.nightMode .meaning { color: #b9d0bd; }',
        '.nightMode hr#answer { border-top-color: rgba(255, 255, 255, 0.14); }',
        '.nightMode .extra {',
        '  color: #aaa59c;',
        '  border-top-color: rgba(255, 255, 255, 0.08);',
        '}',
        '.nightMode .extra blockquote,',
        '.nightMode .sentence,',
        '.nightMode .sentence-meaning {',
        '  color: #aaa69f;',
        '  background: none;',
        '  border: none;',
        '}',
        '.nightMode rt { color: #aaa69f; }',
        '@media (max-width: 600px) {',
        '  .card { font-size: 30px; padding: 24px 14px; }',
        '  .word { font-size: 1.15em; }',
        '  hr#answer { width: 65%; margin: 24px auto; }',
        '  .extra { font-size: 0.62em; }',
        '}'
      ].join('\n'),
      cardTemplates: [
        {
          Name: 'Card',
          Front: [
            '<div class="card-content">',
            '    <div class="word hide-furigana">{{Front}}</div>',
            '</div>'
          ].join('\n'),
          Back: [
            '<div class="card-content">',
            '    <div class="word">{{Front}}</div>',
            '</div>',
            '',
            '<hr id="answer">',
            '',
            '<div class="card-content">',
            '    <div class="label">MEANING</div>',
            '    <div class="meaning">{{Back}}</div>',
            '',
            '    {{#Extra}}',
            '    <div class="extra">',
            '        <div class="extra-content">{{Extra}}</div>',
            '    </div>',
            '    {{/Extra}}',
            '</div>',
            '',
            '<script>',
            'document.querySelectorAll("video").forEach(function(video) {',
            `    video.volume = ${CLIP_PLAYBACK_VOLUME};`,
            '    video.preload = "metadata";',
            '});',
            '</script>'
          ].join('\n')
        }
      ]
    }
  }

  async ensurePluginModel(existingNames) {
    const names = Array.isArray(existingNames) ? [...existingNames] : []
    if (!names.includes(PLUGIN_MODEL_NAME)) {
      try {
        await this.anki('createModel', this.pluginModelSpec())
        names.push(PLUGIN_MODEL_NAME)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (/exist|already/i.test(message)) {
          names.push(PLUGIN_MODEL_NAME)
        } else {
          throw error
        }
      }
    }

    await this.syncPluginModel()
    return names
  }

  async syncPluginModel() {
    const spec = this.pluginModelSpec()
    const card = spec.cardTemplates[0]
    try {
      await this.anki('updateModelStyling', {
        model: { name: PLUGIN_MODEL_NAME, css: spec.css }
      })
    } catch (error) {
      FreeTube.log('Could not update FreeTube card style', error)
    }

    let templates
    try {
      templates = await this.anki('modelTemplates', { modelName: PLUGIN_MODEL_NAME })
    } catch (error) {
      FreeTube.log('Could not read FreeTube card templates', error)
      return
    }
    if (!templates || typeof templates !== 'object') {
      return
    }

    const names = Object.keys(templates)
    const primary = names.find((name) => /forward|card 1|^card$/i.test(name)) || names[0]
    const updates = {}
    if (primary) {
      updates[primary] = { Front: card.Front, Back: card.Back }
    }
    for (const name of names) {
      if (name !== primary && /reverse|card 2/i.test(name)) {
        updates[name] = {
          Front: '{{#Front}}{{/Front}}',
          Back: '{{Front}}'
        }
      }
    }
    if (Object.keys(updates).length === 0) {
      return
    }

    try {
      await this.anki('updateModelTemplates', {
        model: { name: PLUGIN_MODEL_NAME, templates: updates }
      })
    } catch (error) {
      FreeTube.log('Could not update FreeTube card templates', error)
    }
  }

  preferredDeck(decks) {
    const wanted = this.settings.defaultDeck || this.lastDeck
    if (wanted && decks.includes(wanted)) {
      return wanted
    }
    return decks[0] || 'Default'
  }

  openModal(word) {
    this.closeModal()
    this.pauseForHover()
    this.modalOpen = true

    const video = this.videoEl()
    const clipEnabled = this.settings.includeClip

    const overlay = document.createElement('div')
    overlay.className = 'ft-anki-modal'
    overlay.dataset.ftPlugin = FreeTube.id

    const dialog = document.createElement('div')
    dialog.className = 'ft-anki-dialog'
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')

    const header = document.createElement('div')
    header.className = 'ft-anki-header'
    const heading = document.createElement('h2')
    heading.className = 'ft-anki-title'
    heading.textContent = 'Add Anki card'
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'ft-plugin-ui-panel-close'
    close.setAttribute('aria-label', 'Close')
    close.textContent = '×'
    close.addEventListener('click', () => this.closeModal(true))
    header.append(heading, close)

    const form = document.createElement('form')
    form.className = 'ft-anki-form'

    const wordInput = markAppInput(document.createElement('input'))
    wordInput.classList.add('ft-plugin-ui-input')
    wordInput.value = word.textContent.trim()
    wordInput.required = true

    const targetName = languageLabel(this.settings.targetLanguage)

    const sentenceInput = markAppInput(document.createElement('textarea'))
    sentenceInput.value = cueText(word)

    const translateSentenceButton = document.createElement('button')
    translateSentenceButton.type = 'button'
    translateSentenceButton.className = 'ft-plugin-button secondary ft-anki-translate'
    translateSentenceButton.textContent = `Translate sentence to ${targetName}`

    const sentenceHint = document.createElement('p')
    sentenceHint.className = 'ft-anki-meta'
    sentenceHint.textContent = 'The full subtitle line.'

    const sentenceMeaningInput = markAppInput(document.createElement('textarea'))
    sentenceMeaningInput.placeholder = 'Translation of the whole sentence'
    const sentenceMeaningHint = document.createElement('p')
    sentenceMeaningHint.className = 'ft-anki-meta'

    const sentenceField = field('Sentence', sentenceInput)
    sentenceField.append(translateSentenceButton, sentenceHint)
    const sentenceMeaningField = field('Sentence translation', sentenceMeaningInput)
    sentenceMeaningField.append(sentenceMeaningHint)

    const meaningInput = markAppInput(document.createElement('textarea'))
    meaningInput.placeholder = 'Translation or definition'
    meaningInput.required = true

    const translateButton = document.createElement('button')
    translateButton.type = 'button'
    translateButton.className = 'ft-plugin-button secondary ft-anki-translate'
    translateButton.textContent = `Translate word to ${targetName}`

    const translateHint = document.createElement('p')
    translateHint.className = 'ft-anki-meta'
    translateHint.textContent = 'Detecting source language…'

    const meaningField = field('Meaning', meaningInput)
    meaningField.append(translateButton, translateHint)

    const deckSelect = markAppInput(document.createElement('select'))
    deckSelect.classList.add('ft-plugin-select')
    const loading = document.createElement('option')
    loading.textContent = 'Loading decks…'
    deckSelect.append(loading)

    const modelSelect = markAppInput(document.createElement('select'))
    modelSelect.classList.add('ft-plugin-select')
    const modelLoading = document.createElement('option')
    modelLoading.textContent = 'Loading note types…'
    modelSelect.append(modelLoading)

    const newDeckInput = markAppInput(document.createElement('input'))
    newDeckInput.placeholder = 'New deck name'
    const addDeckButton = document.createElement('button')
    addDeckButton.type = 'button'
    addDeckButton.className = 'ft-plugin-button secondary'
    addDeckButton.textContent = 'Add deck'
    const deckRow = document.createElement('div')
    deckRow.className = 'ft-anki-deck-row'
    deckRow.append(newDeckInput, addDeckButton)

    const clipCheck = document.createElement('input')
    clipCheck.type = 'checkbox'
    clipCheck.checked = clipEnabled && Boolean(video)
    clipCheck.disabled = !video
    const clipLabel = document.createElement('label')
    clipLabel.className = 'ft-anki-check'
    clipLabel.append(clipCheck, document.createTextNode('Attach clip'))

    const durationInput = markAppInput(document.createElement('input'))
    durationInput.type = 'number'
    durationInput.min = String(CLIP_DURATION_MIN)
    durationInput.max = String(CLIP_DURATION_MAX)
    durationInput.step = '1'
    durationInput.value = String(clampClipDuration(this.settings.clipDurationSeconds))
    durationInput.disabled = !clipCheck.checked
    durationInput.setAttribute('aria-label', 'Clip duration in seconds')

    const durationLabel = document.createElement('label')
    durationLabel.className = 'ft-anki-duration'
    durationLabel.append(
      document.createTextNode('Duration'),
      durationInput,
      document.createTextNode('s')
    )

    const clipRow = document.createElement('div')
    clipRow.className = 'ft-anki-clip-row'
    clipRow.append(clipLabel, durationLabel)

    const clipWrap = document.createElement('div')
    clipWrap.className = 'ft-anki-clip'
    const clipHint = document.createElement('p')
    clipHint.className = 'ft-anki-meta'
    const updateClipHint = () => {
      if (!video) {
        clipHint.textContent = 'No video is available to clip.'
        return
      }
      clipHint.textContent = clipCheck.checked
        ? clipHintText(durationInput.value)
        : 'Turn this on to record a clip around the current position.'
    }
    updateClipHint()
    clipCheck.addEventListener('change', () => {
      durationInput.disabled = !clipCheck.checked
      updateClipHint()
    })
    durationInput.addEventListener('input', updateClipHint)
    clipWrap.append(clipRow, clipHint)

    const status = document.createElement('p')
    status.className = 'ft-anki-status'
    status.textContent = 'Connecting to Anki…'

    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'ft-plugin-button secondary'
    cancel.textContent = 'Cancel'
    cancel.addEventListener('click', () => this.closeModal(true))

    const submit = document.createElement('button')
    submit.type = 'submit'
    submit.className = 'ft-plugin-button'
    submit.textContent = 'Add card'

    const actions = document.createElement('div')
    actions.className = 'ft-anki-actions'
    actions.append(cancel, submit)

    form.append(
      field('Word', wordInput),
      meaningField,
      sentenceField,
      sentenceMeaningField,
      field('Deck', deckSelect),
      field('Note type', modelSelect),
      field('Create deck', deckRow),
      clipWrap
    )
    form.append(status, actions)

    dialog.append(header, form)
    overlay.append(dialog)
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        this.closeModal(true)
        return
      }
      event.stopPropagation()
    })
    overlay.addEventListener('keyup', (event) => event.stopPropagation())
    overlay.addEventListener('keypress', (event) => event.stopPropagation())

    const host = document.fullscreenElement || document.body
    host.append(overlay)
    this.modal = overlay
    meaningInput.focus()

    const fillTranslation = async () => {
      const text = wordInput.value.trim()
      if (!text) {
        translateHint.textContent = 'Type a word to translate.'
        return
      }

      translateButton.disabled = true
      meaningInput.placeholder = 'Translating…'
      translateHint.textContent = `Translating to ${targetName}…`
      try {
        const translated = await translateText(text, this.settings.targetLanguage)
        meaningInput.value = translated
        translateHint.textContent = `Translated to ${targetName}`
      } catch {
        translateHint.textContent = `Could not translate to ${targetName}. You can type the meaning yourself.`
      } finally {
        translateButton.disabled = false
        meaningInput.placeholder = 'Translation or definition'
      }
    }

    translateButton.addEventListener('click', () => {
      fillTranslation()
    })
    fillTranslation()

    const fillSentenceTranslation = async () => {
      const text = sentenceInput.value.trim()
      if (!text) {
        sentenceMeaningHint.textContent = 'Type the sentence first.'
        return
      }

      translateSentenceButton.disabled = true
      sentenceMeaningInput.placeholder = 'Translating sentence…'
      sentenceMeaningHint.textContent = `Translating sentence to ${targetName}…`
      try {
        const translated = await translateText(text, this.settings.targetLanguage)
        sentenceMeaningInput.value = translated
        sentenceMeaningHint.textContent = `Sentence translated to ${targetName}`
      } catch {
        sentenceMeaningHint.textContent = 'Could not translate the sentence. You can type it yourself.'
      } finally {
        translateSentenceButton.disabled = false
        sentenceMeaningInput.placeholder = 'Translation of the whole sentence'
      }
    }

    translateSentenceButton.addEventListener('click', () => {
      fillSentenceTranslation()
    })
    fillSentenceTranslation()

    const fillDecks = (decks, selected) => {
      deckSelect.replaceChildren()
      if (decks.length === 0) {
        const option = document.createElement('option')
        option.value = 'Default'
        option.textContent = 'Default'
        deckSelect.append(option)
        return
      }
      for (const name of decks) {
        const option = document.createElement('option')
        option.value = name
        option.textContent = name
        if (name === selected) {
          option.selected = true
        }
        deckSelect.append(option)
      }
    }

    const fillModels = (models, selected) => {
      modelSelect.replaceChildren()
      if (models.length === 0) {
        const option = document.createElement('option')
        option.value = ''
        option.textContent = 'No note types in Anki'
        modelSelect.append(option)
        return
      }
      for (const name of models) {
        const option = document.createElement('option')
        option.value = name
        option.textContent = name
        if (name === selected) {
          option.selected = true
        }
        modelSelect.append(option)
      }
    }

    Promise.all([
      this.anki('deckNames'),
      this.anki('modelNames')
    ]).then(async ([decks, models]) => {
      const deckNames = Array.isArray(decks) ? decks : []
      let modelNames = Array.isArray(models) ? models : []
      try {
        modelNames = await this.ensurePluginModel(modelNames)
      } catch (error) {
        FreeTube.log('Could not create FreeTube note type', error)
      }
      fillDecks(deckNames, this.preferredDeck(deckNames))
      fillModels(modelNames, preferredModel(
        modelNames,
        this.settings.defaultModel || this.lastModel || PLUGIN_MODEL_NAME
      ))
      status.className = 'ft-anki-status ok'
      status.textContent = modelNames.includes(PLUGIN_MODEL_NAME)
        ? 'Anki connected · FreeTube note type ready'
        : 'Anki connected'
    }).catch((error) => {
      fillDecks(['Default'], 'Default')
      fillModels([], '')
      status.className = 'ft-anki-status error'
      status.textContent = error.message
    })

    addDeckButton.addEventListener('click', async () => {
      const name = newDeckInput.value.trim()
      if (!name) {
        status.className = 'ft-anki-status error'
        status.textContent = 'Enter a deck name first.'
        return
      }

      addDeckButton.disabled = true
      status.className = 'ft-anki-status'
      status.textContent = `Creating “${name}”…`
      try {
        await this.anki('createDeck', { deck: name })
        const decks = await this.anki('deckNames')
        fillDecks(Array.isArray(decks) ? decks : [name], name)
        newDeckInput.value = ''
        this.lastDeck = name
        await this.saveState()
        status.className = 'ft-anki-status ok'
        status.textContent = `Deck “${name}” is ready`
        pluginUi()?.toast?.(`Created Anki deck “${name}”`) || FreeTube.toast(`Created Anki deck “${name}”`)
      } catch (error) {
        status.className = 'ft-anki-status error'
        status.textContent = error.message
      } finally {
        addDeckButton.disabled = false
      }
    })

    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const cardWord = wordInput.value.trim()
      const meaning = meaningInput.value.trim()
      const sentence = sentenceInput.value.trim()
      const sentenceMeaning = sentenceMeaningInput.value.trim()
      const deckName = deckSelect.value.trim() || 'Default'
      const modelName = modelSelect.value.trim()
      if (!cardWord || !meaning) {
        status.className = 'ft-anki-status error'
        status.textContent = 'Word and meaning are required.'
        return
      }
      if (!modelName) {
        status.className = 'ft-anki-status error'
        status.textContent = 'No Anki note type selected. Create a Basic note type in Anki, or pick one here.'
        return
      }

      submit.disabled = true
      status.className = 'ft-anki-status'
      status.textContent = 'Adding card…'
      try {
        const decks = await this.anki('deckNames').catch(() => [])
        if (!Array.isArray(decks) || !decks.includes(deckName)) {
          await this.anki('createDeck', { deck: deckName })
        }

        let clipName = ''
        let posterName = ''
        if (clipCheck.checked) {
          status.textContent = `Recording ${clampClipDuration(durationInput.value)} s clip…`
          this.capturingClip = true
          try {
            const clip = await captureClip(this.videoEl(), clampClipDuration(durationInput.value))
            if (!this.modalOpen) {
              return
            }
            if (clip?.poster?.data) {
              posterName = await this.anki('storeMediaFile', {
                filename: clip.poster.filename,
                data: clip.poster.data
              }) || clip.poster.filename
            }
            if (clip?.data) {
              clipName = await this.anki('storeMediaFile', {
                filename: clip.filename,
                data: clip.data
              }) || clip.filename
            }
          } catch (error) {
            FreeTube.log('Could not capture Anki clip', error)
          } finally {
            this.capturingClip = false
          }
          if (!this.modalOpen) {
            return
          }
          if (!clipName && !posterName) {
            status.className = 'ft-anki-status'
            status.textContent = 'Clip skipped · adding card…'
          } else {
            status.textContent = 'Adding card…'
          }
        }

        let wordHtml = escapeHtml(cardWord)
        let sentenceHtml = sentence ? escapeHtml(sentence) : ''
        if (this.settings.addFurigana && (hasKanji(cardWord) || (sentence && hasKanji(sentence)))) {
          status.textContent = 'Adding furigana…'
          try {
            const jobs = []
            if (hasKanji(cardWord)) {
              jobs.push(toFuriganaHtml(cardWord).then((html) => { wordHtml = html }))
            }
            if (sentence && hasKanji(sentence)) {
              jobs.push(toFuriganaHtml(sentence).then((html) => { sentenceHtml = html }))
            }
            await Promise.all(jobs)
          } catch (error) {
            FreeTube.log('Could not add furigana', error)
          }
        }

        const extra = [
          sentenceHtml ? `<p class="sentence">${sentenceHtml}</p>` : '',
          sentenceMeaning ? `<p class="sentence-meaning">${escapeHtml(sentenceMeaning)}</p>` : '',
          clipMarkup(clipName, posterName)
        ].filter(Boolean).join('')
        const meaningHtml = `<div>${escapeHtml(meaning)}</div>`
        const back = extra ? `${meaningHtml}${extra}` : meaningHtml

        const fieldNames = await this.anki('modelFieldNames', { modelName })
        const fields = mapNoteFields(Array.isArray(fieldNames) ? fieldNames : [], {
          word: wordHtml,
          sentence,
          meaning: meaningHtml,
          extra,
          back
        })

        await this.anki('addNote', {
          note: {
            deckName,
            modelName,
            fields,
            tags: parseTags(this.settings.tags),
            options: {
              allowDuplicate: false,
              duplicateScope: 'deck'
            }
          }
        })

        this.lastDeck = deckName
        this.lastModel = modelName
        this.settings.clipDurationSeconds = clampClipDuration(durationInput.value)
        await this.saveState()
        pluginUi()?.toast?.(`Added “${cardWord}” to ${deckName}`) ||
          FreeTube.toast(`Added “${cardWord}” to ${deckName}`)
        this.closeModal(true)
      } catch (error) {
        status.className = 'ft-anki-status error'
        status.textContent = error.message
        submit.disabled = false
      }
    })
  }

  closeModal(resume) {
    this.modal?.remove()
    this.modal = null
    this.modalOpen = false
    if (resume) {
      this.scheduleResume()
    }
  }
}
