function startOfWeek() {
  const date = new Date()
  const day = date.getDay()
  const mondayOffset = (day + 6) % 7
  date.setDate(date.getDate() - mondayOffset)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function startOfMonth() {
  const date = new Date()
  date.setDate(1)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/**
 * @param {number} totalSeconds
 * @returns {string}
 */
function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)

  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }

  return `${minutes}m`
}

/**
 * @param {object} entry
 * @returns {number}
 */
function watchedSeconds(entry) {
  if (entry.isLive) {
    return 0
  }

  const length = Number(entry.lengthSeconds) || 0
  const progress = Number(entry.watchProgress) || 0

  if (length <= 0) {
    return Math.max(0, progress)
  }

  return Math.min(progress, length)
}

/**
 * @param {object} entry
 * @returns {boolean}
 */
function isCompleted(entry) {
  const length = Number(entry.lengthSeconds) || 0
  const progress = Number(entry.watchProgress) || 0

  if (length <= 0) {
    return false
  }

  return progress >= Math.max(length - 2, length * 0.9)
}

/**
 * @param {object[]} history
 * @param {number} [since]
 */
function filterSince(history, since = 0) {
  if (since <= 0) {
    return history
  }

  return history.filter((entry) => Number(entry.timeWatched) >= since)
}

/**
 * @param {object[]} history
 * @param {number} [since]
 */
function summarize(history, since = 0) {
  const entries = filterSince(history, since)
  let seconds = 0
  let completed = 0

  for (const entry of entries) {
    seconds += watchedSeconds(entry)
    if (isCompleted(entry)) {
      completed += 1
    }
  }

  return {
    videos: entries.length,
    completed,
    seconds
  }
}

/**
 * @param {object[]} history
 * @param {number} limit
 */
function topChannels(history, limit) {
  /** @type {Map<string, { name: string, id: string, videos: number, seconds: number }>} */
  const channels = new Map()

  for (const entry of history) {
    const id = entry.authorId || entry.author
    if (!id) {
      continue
    }

    const current = channels.get(id) || {
      name: entry.author || id,
      id: entry.authorId || '',
      videos: 0,
      seconds: 0
    }

    current.videos += 1
    current.seconds += watchedSeconds(entry)
    channels.set(id, current)
  }

  return [...channels.values()]
    .sort((a, b) => b.seconds - a.seconds || b.videos - a.videos)
    .slice(0, limit)
}

/**
 * @param {[number, string[]][]} groups
 * @returns {Record<string, number>}
 */
function wordWeights(groups) {
  /** @type {Record<string, number>} */
  const map = {}
  for (const [weight, words] of groups) {
    for (const word of words) {
      map[word] = Math.max(map[word] || 0, weight)
    }
  }
  return map
}

const LATIN_WORDS = {
  en: wordWeights([
    [4, ['the', "don't", "doesn't", "it's", "i'm", "you're", "we're", "can't", 'official', 'trailer', 'gameplay', 'explained', 'recap']],
    [3, ['what', 'why', 'how', 'this', 'that', 'with', 'from', 'your', 'have', 'was', 'are', 'not', 'and', 'you', 'review', 'episode', 'season', 'tutorial', 'reaction', 'gameplay', 'cinematic', 'teaser', 'unboxing', 'walkthrough']],
    [2, ['for', 'after', 'before', 'about', 'into', 'over', 'under', 'every', 'never', 'still', 'really', 'update', 'guide', 'news', 'live', 'stream', 'music', 'video', 'movie', 'full', 'new', 'best', 'worst', 'first', 'last', 'next', 'part', 'versus', 'ending', 'final', 'secret', 'secrets', 'tips', 'tricks', 'release', 'beta', 'alpha', 'steps', 'chapter', 'broken', 'fixed', 'trying', 'making', 'going', 'watch', 'watching', 'let', 'lets', 'survival', 'radio', 'beats', 'relax', 'study', 'mix', 'compilation', 'hour', 'hours', 'challenge', 'highlights', 'documentary', 'podcast', 'lyrics', 'audio', 'visual', 'album', 'concert']],
    [1, ['of', 'to', 'in', 'on', 'my', 'me', 'we', 'is', 'be', 'vs', 'out', 'up', 'day', 'one', 'all']]
  ]),
  es: wordWeights([
    [4, ['cómo', 'qué', 'más', 'está', 'están', 'año', 'también', 'después', 'porque', 'tráiler']],
    [3, ['que', 'los', 'las', 'una', 'del', 'por', 'para', 'como', 'este', 'esta', 'esto', 'pero', 'sobre', 'entre', 'cuando', 'donde', 'dónde', 'quién', 'nuevo', 'nueva', 'mejor', 'peor', 'juego', 'capítulo', 'temporada', 'partida', 'análisis', 'oficial', 'reseña', 'noticia', 'vamos', 'hacer', 'tiene', 'puede', 'ahora', 'todo', 'todos', 'hoy', 'receta', 'recetas', 'cocina', 'guía', 'directo', 'resumen', 'explicación', 'aprende', 'aprender', 'japonés', 'español', 'tutorial']],
    [2, ['el', 'la', 'en', 'un', 'con', 'al', 'lo', 'su', 'se', 'mi', 'sin', 'muy', 'ya', 'si', 'sí', 'no', 'hay', 'ser', 'son', 'fue', 'era', 'día', 'vida', 'mundo', 'final', 'contra', 'hasta', 'desde', 'otro', 'otra', 'grande', 'primera', 'primer']],
    [1, ['de', 'a', 'y']]
  ]),
  pt: wordWeights([
    [4, ['não', 'você', 'vocês', 'estão', 'também', 'então']],
    [3, ['uma', 'para', 'está', 'mais', 'isso', 'pela', 'pelo', 'quando', 'porque', 'muito', 'agora', 'depois', 'jogo', 'episódio', 'oficial', 'aqui', 'ainda', 'sobre', 'como', 'este', 'esta', 'esse', 'essa', 'que', 'hoje', 'aconteceu', 'tutorial']],
    [2, ['não', 'os', 'as', 'um', 'com', 'em', 'do', 'da', 'no', 'na', 'dos', 'das', 'foi', 'ser', 'são', 'tem', 'vai', 'fazer', 'hoje', 'tudo']],
    [1, ['de', 'e', 'o', 'a']]
  ]),
  fr: wordWeights([
    [4, ['les', 'des', 'une', 'dans', 'est', "c'est", "n'est", 'avec']],
    [3, ['pour', 'pas', 'plus', 'cette', 'tout', 'mais', 'comme', 'aussi', 'après', 'avant', 'quand', 'très', 'fait', 'faites', 'nouvelle', 'nouveau', 'vidéo', 'bande', 'annonce', 'épisode', 'saison', 'jeu']],
    [2, ['le', 'la', 'un', 'et', 'du', 'au', 'aux', 'en', 'ce', 'qui', 'que', 'sur', 'par', 'son', 'ses', 'nous', 'vous', 'ils', 'elle', 'être', 'sont', 'avoir']],
    [1, ['de', 'à', 'a']]
  ]),
  de: wordWeights([
    [4, ['und', 'nicht', 'ich', 'nicht', 'für', 'über', 'zwischen']],
    [3, ['der', 'die', 'das', 'den', 'dem', 'des', 'von', 'ein', 'eine', 'ist', 'auf', 'mit', 'sich', 'auch', 'nach', 'oder', 'werden', 'wurde', 'spiel', 'folge', 'offiziell', 'offizielle', 'warum', 'was', 'wie', 'wenn']],
    [2, ['im', 'am', 'zum', 'zur', 'bei', 'aus', 'nur', 'noch', 'mehr', 'kein', 'keine', 'kann', 'wir', 'ihr', 'sie', 'es', 'zu', 'so']],
    [1, ['in', 'an']]
  ]),
  it: wordWeights([
    [4, ['della', 'dello', 'degli', 'nelle', 'più', 'perché']],
    [3, ['che', 'non', 'una', 'sono', 'come', 'questo', 'questa', 'anche', 'dopo', 'quando', 'molto', 'tutto', 'tutti', 'gioco', 'episodio', 'ufficiale', 'nuovo', 'nuova', 'perché']],
    [2, ['per', 'con', 'del', 'dei', 'nel', 'nella', 'una', 'un', 'è', 'si', 'la', 'il', 'lo', 'gli', 'le', 'di', 'da', 'ma', 'più']],
    [1, ['a', 'e', 'in']]
  ]),
  nl: wordWeights([
    [4, ['het', 'niet', 'een', 'voor', 'zijn']],
    [3, ['van', 'dat', 'met', 'ook', 'naar', 'maar', 'deze', 'dit', 'worden', 'heeft', 'was', 'als', 'bij', 'uit', 'over', 'meer', 'geen']],
    [2, ['de', 'en', 'in', 'op', 'te', 'er', 'ik', 'je', 'we', 'hij']]
  ]),
  pl: wordWeights([
    [4, ['się', 'przez', 'będzie', 'może', 'tylko']],
    [3, ['nie', 'jest', 'tego', 'tego', 'jako', 'oraz', 'który', 'która', 'jak', 'czy', 'już', 'jeszcze', 'bardzo', 'teraz', 'odcinek', 'gra', 'oficjalny', 'zwiastun']],
    [2, ['na', 'do', 'że', 'po', 'za', 'od', 'co', 'tak', 'jak']]
  ]),
  tr: wordWeights([
    [4, ['için', 'değil', 'olarak', 'gibi', 'daha']],
    [3, ['bir', 'bu', 'çok', 'ama', 'sonra', 'kadar', 'nasıl', 'neden', 'yeni', 'resmi', 'fragman', 'bölüm', 'oyun']],
    [2, ['ve', 'ile', 'da', 'de', 'mi', 'ne', 'var', 'yok', 'ben', 'sen']]
  ]),
  sv: wordWeights([
    [4, ['och', 'inte', 'för', 'också', 'detta']],
    [3, ['är', 'att', 'som', 'den', 'det', 'har', 'om', 'från', 'efter', 'eller', 'kan', 'ska', 'avsnitt', 'spel', 'officiell']],
    [2, ['en', 'ett', 'på', 'av', 'med', 'till', 'jag', 'vi', 'du']]
  ]),
  da: wordWeights([
    [4, ['ikke', 'også', 'nogle', 'dette']],
    [3, ['efter', 'eller', 'hvad', 'hvordan', 'denne', 'officielle', 'afsnit', 'spil']],
    [2, ['og', 'det', 'er', 'til', 'på', 'af', 'en', 'et', 'med', 'jeg', 'vi']]
  ]),
  no: wordWeights([
    [4, ['ikke', 'dette', 'også', 'etter']],
    [3, ['bare', 'eller', 'hva', 'hvordan', 'denne', 'offisiell', 'spill']],
    [2, ['og', 'det', 'er', 'til', 'på', 'av', 'en', 'et', 'med', 'jeg', 'vi']]
  ]),
  fi: wordWeights([
    [4, ['että', 'ovat', 'tämä', 'myös', 'mutta']],
    [3, ['kun', 'jos', 'sekä', 'koska', 'miksi', 'miten', 'uusi', 'virallinen', 'jakso', 'peli']],
    [2, ['ja', 'on', 'ei', 'se', 'hän', 'me']]
  ]),
  cs: wordWeights([
    [4, ['jako', 'nebo', 'jsou', 'bylo', 'jeho']],
    [3, ['pro', 'který', 'která', 'také', 'už', 'ještě', 'oficiální', 'díl', 'hra']],
    [2, ['na', 'je', 'se', 'že', 'do', 'za']]
  ]),
  ro: wordWeights([
    [4, ['pentru', 'este', 'sunt', 'acest', 'această']],
    [3, ['unei', 'unui', 'când', 'cum', 'după', 'foarte', 'acum', 'episod', 'joc', 'oficial']],
    [2, ['și', 'din', 'care', 'nu', 'pe', 'la', 'cu', 'o', 'un']]
  ]),
  hu: wordWeights([
    [4, ['hogy', 'egy', 'nem', 'volt', 'meg']],
    [3, ['van', 'ez', 'az', 'mint', 'vagy', 'még', 'már', 'hivatalos', 'epizód', 'játék']],
    [2, ['a', 'az', 'és', 'el', 'ki', 'be']]
  ]),
  vi: wordWeights([
    [4, ['không', 'được', 'người', 'trong']],
    [3, ['một', 'các', 'của', 'và', 'là', 'có', 'này', 'cho', 'với', 'như', 'tập', 'game', 'chính', 'thức']],
    [2, ['tôi', 'bạn', 'anh', 'để', 'về', 'đã', 'sẽ']]
  ]),
  id: wordWeights([
    [4, ['tidak', 'dengan', 'adalah', 'untuk']],
    [3, ['yang', 'dari', 'ini', 'itu', 'akan', 'pada', 'juga', 'karena', 'sudah', 'resmi', 'permainan']],
    [2, ['dan', 'di', 'ke', 'ada', 'saya', 'kamu']]
  ]),
  ms: wordWeights([
    [4, ['tidak', 'dengan', 'ialah', 'adalah']],
    [3, ['yang', 'daripada', 'ini', 'itu', 'akan', 'pada', 'juga', 'kerana', 'rasmi', 'episod']],
    [2, ['dan', 'di', 'ke', 'ada', 'saya']]
  ]),
  tl: wordWeights([
    [4, ['ang', 'mga', 'hindi', 'nang']],
    [3, ['para', 'ito', 'iyon', 'siya', 'kung', 'pero', 'dahil']],
    [2, ['sa', 'ng', 'ko', 'mo', 'ay', 'na']]
  ])
}

const LATIN_DIACRITICS = [
  { code: 'es', pattern: /[ñáéíóúü¿¡]/i, weight: 3.5 },
  { code: 'pt', pattern: /[ãõáàâêéíóôúç]/i, weight: 2.5 },
  { code: 'fr', pattern: /[àâæçéèêëîïôœùûüÿ]/i, weight: 2 },
  { code: 'de', pattern: /[äöüß]/i, weight: 3.5 },
  { code: 'it', pattern: /[àèéìíîòóùú]/i, weight: 1.5 },
  { code: 'pl', pattern: /[ąćęłńóśźż]/i, weight: 4 },
  { code: 'tr', pattern: /[çğıöşü]/i, weight: 3.5 },
  { code: 'sv', pattern: /[åäö]/i, weight: 2 },
  { code: 'da', pattern: /[æøå]/i, weight: 3.5 },
  { code: 'no', pattern: /[æøå]/i, weight: 3 },
  { code: 'fi', pattern: /[äöå]/i, weight: 2 },
  { code: 'cs', pattern: /[áčďéěíňóřšťúůýž]/i, weight: 4 },
  { code: 'ro', pattern: /[ăâîșțşţ]/i, weight: 4 },
  { code: 'hu', pattern: /[áéíóöőúüű]/i, weight: 3 },
  { code: 'vi', pattern: /[ăâêôơưđáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/i, weight: 5 }
]

const LATIN_SUFFIXES = [
  { code: 'es', pattern: /(?:ción|sión|mente|idad|amente)$/i, weight: 2.5 },
  { code: 'pt', pattern: /(?:ção|são|mente|dade)$/i, weight: 3 },
  { code: 'fr', pattern: /(?:tion|ment|eurs?|euse|ique)$/i, weight: 1.2 },
  { code: 'it', pattern: /(?:zione|mente)$/i, weight: 2.5 },
  { code: 'de', pattern: /(?:ung|keit|lich|isch|heit)$/i, weight: 2.5 },
  { code: 'en', pattern: /(?:tion|ness|ally|ward|ware)$/i, weight: 1.5 },
  { code: 'tr', pattern: /(?:lar|ler|lık|lik|mak|mek)$/i, weight: 1.8 },
  { code: 'fi', pattern: /(?:ssa|ssä|sta|stä|lla|llä)$/i, weight: 2 }
]

const LATIN_CLOSED = {
  en: new Set(['the', 'and', 'you', 'that', 'with', 'this', 'from', 'for', 'not', 'of', 'to', 'in', 'on', 'is', 'are', 'was', 'have', 'your']),
  es: new Set(['de', 'el', 'la', 'los', 'las', 'un', 'una', 'del', 'por', 'para', 'que', 'en', 'con', 'al', 'y', 'se', 'su', 'lo', 'cómo', 'qué']),
  pt: new Set(['de', 'o', 'os', 'as', 'um', 'uma', 'do', 'da', 'no', 'na', 'para', 'que', 'em', 'com', 'e', 'não', 'você']),
  fr: new Set(['les', 'des', 'une', 'dans', 'est', 'pour', 'pas', 'avec', 'le', 'la', 'un', 'et', 'du', 'au', 'en', 'que', 'qui', 'de']),
  de: new Set(['und', 'nicht', 'der', 'die', 'das', 'den', 'dem', 'von', 'ein', 'eine', 'ist', 'auf', 'mit', 'für', 'ich']),
  it: new Set(['che', 'non', 'della', 'per', 'con', 'del', 'nel', 'una', 'un', 'la', 'il', 'di', 'da', 'e']),
  nl: new Set(['het', 'niet', 'een', 'van', 'dat', 'met', 'de', 'en', 'in', 'op']),
  pl: new Set(['się', 'nie', 'jest', 'przez', 'że', 'na', 'do', 'jak']),
  tr: new Set(['için', 'değil', 'bir', 'bu', 've', 'ile', 'da', 'de']),
  sv: new Set(['och', 'inte', 'för', 'är', 'att', 'som', 'det', 'en', 'på']),
  da: new Set(['ikke', 'og', 'det', 'er', 'til', 'på', 'af', 'en']),
  no: new Set(['ikke', 'og', 'det', 'er', 'til', 'på', 'av', 'en']),
  fi: new Set(['että', 'ovat', 'tämä', 'myös', 'mutta', 'ja', 'on', 'ei']),
  cs: new Set(['jako', 'nebo', 'jsou', 'pro', 'na', 'je', 'se', 'že']),
  ro: new Set(['pentru', 'este', 'sunt', 'și', 'din', 'care', 'nu', 'pe', 'la']),
  hu: new Set(['hogy', 'egy', 'nem', 'volt', 'meg', 'van', 'az', 'és']),
  vi: new Set(['không', 'được', 'của', 'và', 'là', 'có', 'này', 'trong']),
  id: new Set(['tidak', 'dengan', 'adalah', 'untuk', 'yang', 'dari', 'dan', 'di']),
  ms: new Set(['tidak', 'dengan', 'ialah', 'adalah', 'yang', 'dan', 'di']),
  tl: new Set(['ang', 'mga', 'hindi', 'nang', 'sa', 'ng', 'ay', 'na'])
}

const LANGUAGE_LABELS = {
  ar: 'Arabic',
  bn: 'Bengali',
  zh: 'Chinese',
  cs: 'Czech',
  da: 'Danish',
  nl: 'Dutch',
  en: 'English',
  fi: 'Finnish',
  tl: 'Filipino',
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
  fa: 'Persian',
  pl: 'Polish',
  pt: 'Portuguese',
  ro: 'Romanian',
  ru: 'Russian',
  es: 'Spanish',
  sv: 'Swedish',
  ta: 'Tamil',
  te: 'Telugu',
  th: 'Thai',
  tr: 'Turkish',
  uk: 'Ukrainian',
  ur: 'Urdu',
  vi: 'Vietnamese',
  und: 'Unknown'
}

const LANGUAGE_FLAGS = {
  ar: '🇸🇦',
  bn: '🇧🇩',
  zh: '🇨🇳',
  cs: '🇨🇿',
  da: '🇩🇰',
  nl: '🇳🇱',
  en: '🇺🇸',
  fi: '🇫🇮',
  tl: '🇵🇭',
  fr: '🇫🇷',
  de: '🇩🇪',
  el: '🇬🇷',
  he: '🇮🇱',
  hi: '🇮🇳',
  hu: '🇭🇺',
  id: '🇮🇩',
  it: '🇮🇹',
  ja: '🇯🇵',
  ko: '🇰🇷',
  ms: '🇲🇾',
  no: '🇳🇴',
  fa: '🇮🇷',
  pl: '🇵🇱',
  pt: '🇧🇷',
  ro: '🇷🇴',
  ru: '🇷🇺',
  es: '🇪🇸',
  sv: '🇸🇪',
  ta: '🇮🇳',
  te: '🇮🇳',
  th: '🇹🇭',
  tr: '🇹🇷',
  uk: '🇺🇦',
  ur: '🇵🇰',
  vi: '🇻🇳',
  und: '🏳️'
}

const LANGUAGE_OPTIONS = Object.keys(LANGUAGE_LABELS)
  .filter((code) => code !== 'und')
  .sort((a, b) => LANGUAGE_LABELS[a].localeCompare(LANGUAGE_LABELS[b], 'en'))
  .concat('und')

/**
 * @param {string} code
 * @returns {string}
 */
function languageLabel(code) {
  const flag = LANGUAGE_FLAGS[code] || '🏳️'
  if (LANGUAGE_LABELS[code]) {
    return `${flag} ${LANGUAGE_LABELS[code]}`
  }

  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code
    return `${flag} ${name}`
  } catch {
    return `${flag} ${code}`
  }
}

/**
 * @param {HTMLElement} parent
 * @param {string} code
 * @param {string} current
 */
function addLanguageOption(parent, code, current) {
  const option = document.createElement('option')
  option.value = code
  option.textContent = languageLabel(code)
  if (code === current) {
    option.selected = true
  }
  parent.append(option)
}

/**
 * Player and video language selects: Unknown first, then the most watched
 * languages, then the rest of the list.
 * @param {HTMLSelectElement} select
 * @param {string} current
 * @param {string[]} frequent
 */
function fillLanguageSelect(select, current, frequent = []) {
  const used = new Set()
  const add = (parent, code) => {
    if (!code || used.has(code)) {
      return
    }
    used.add(code)
    addLanguageOption(parent, code, current)
  }

  add(select, 'und')

  const top = frequent
    .filter((code) => code && code !== 'und' && LANGUAGE_LABELS[code])
    .slice(0, 4)
  if (top.length > 0) {
    const group = document.createElement('optgroup')
    group.label = 'Most used'
    for (const code of top) {
      add(group, code)
    }
    select.append(group)
  }

  const rest = LANGUAGE_OPTIONS.filter((code) => code !== 'und' && !used.has(code))
  if (current && current !== 'und' && !used.has(current)) {
    rest.unshift(current)
  }

  const other = document.createElement('optgroup')
  other.label = 'All languages'
  for (const code of rest) {
    add(other, code)
  }
  select.append(other)
}

/**
 * @param {object[]} history
 * @param {(entry: object) => string} resolveLanguage
 * @param {number} [limit]
 * @returns {string[]}
 */
function topLanguageCodes(history, resolveLanguage, limit = 4) {
  return languagesByWatchTime(history, resolveLanguage)
    .filter((item) => item.code !== 'und' && LANGUAGE_LABELS[item.code])
    .slice(0, limit)
    .map((item) => item.code)
}

/**
 * @param {string} text
 * @param {RegExp} pattern
 * @returns {number}
 */
function countMatches(text, pattern) {
  const matches = text.match(pattern)
  return matches ? matches.length : 0
}

/**
 * @param {string} text
 * @returns {string}
 */
function normalizeTitle(text) {
  return String(text || '')
    .normalize('NFKC')
    .replaceAll(/https?:\/\/\S+/gi, ' ')
    .replaceAll(/\bwww\.\S+/gi, ' ')
    .replaceAll(/#\w+/g, ' ')
    .replaceAll(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replaceAll(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

/**
 * @param {string} text
 * @returns {string}
 */
function descriptionSample(text) {
  return normalizeTitle(String(text || ''))
    .replaceAll(/\b(?:subscribe|twitter|instagram|facebook|patreon|discord|tiktok|http)\b/gi, ' ')
    .slice(0, 280)
}

/**
 * @param {string} title
 * @returns {string[]}
 */
function titleParts(title) {
  const cleaned = normalizeTitle(title)
  if (!cleaned) {
    return []
  }

  const parts = cleaned
    .split(/\s*[|｜/／·•]\s+|\s+[-–—]\s+/)
    .map((part) => part.trim())
    .filter((part) => countMatches(part, /\p{L}/gu) >= 3)

  return parts.length > 0 ? parts : [cleaned]
}

/**
 * @param {string} text
 */
function scriptCounts(text) {
  return {
    letters: countMatches(text, /\p{L}/gu),
    hiragana: countMatches(text, /[\u3040-\u309F]/g),
    katakana: countMatches(text, /[\u30A0-\u30FF\uFF66-\uFF9D]/g),
    hangul: countMatches(text, /[\uAC00-\uD7AF\u1100-\u11FF]/g),
    han: countMatches(text, /[\u4E00-\u9FFF]/g),
    cyrillic: countMatches(text, /[\u0400-\u04FF]/g),
    arabic: countMatches(text, /[\u0600-\u06FF]/g),
    thai: countMatches(text, /[\u0E00-\u0E7F]/g),
    devanagari: countMatches(text, /[\u0900-\u097F]/g),
    hebrew: countMatches(text, /[\u0590-\u05FF]/g),
    greek: countMatches(text, /[\u0370-\u03FF]/g),
    bengali: countMatches(text, /[\u0980-\u09FF]/g),
    tamil: countMatches(text, /[\u0B80-\u0BFF]/g),
    telugu: countMatches(text, /[\u0C00-\u0C7F]/g)
  }
}

/**
 * @param {string} text
 * @returns {string}
 */
function detectScriptLanguage(text) {
  const source = normalizeTitle(text)
  if (!source) {
    return 'und'
  }

  const counts = scriptCounts(source)
  const letters = Math.max(counts.letters, 1)

  if (counts.hiragana + counts.katakana >= 1 || /[々〆ヵヶ]/.test(source)) {
    return 'ja'
  }
  if (/[「」『』]/.test(source) && counts.han >= 1) {
    return 'ja'
  }
  if (counts.hangul >= 1) {
    return 'ko'
  }
  if (/実況|攻略|初見|進捗|切り抜き|同時視聴|耐久|考察動画/.test(source)) {
    return 'ja'
  }
  if (counts.han >= 1) {
    if (/[的了吗吧这那什么怎么啊呢]/.test(source)) {
      return 'zh'
    }
    if (counts.han >= 2 && counts.han / letters >= 0.35) {
      return 'zh'
    }
  }
  if (/[іїєґІЇЄҐ]/.test(source)) {
    return 'uk'
  }
  if (counts.cyrillic >= 2 && counts.cyrillic / letters >= 0.3) {
    return 'ru'
  }
  if (counts.cyrillic >= 3) {
    return 'ru'
  }
  if (/[ے]/.test(source) || (/[ھٹڈڑ]/.test(source) && counts.arabic >= 2)) {
    return 'ur'
  }
  if (/[پچژگکی]/.test(source) && counts.arabic >= 2) {
    return 'fa'
  }
  if (counts.arabic >= 2) {
    return 'ar'
  }
  if (counts.thai >= 2) {
    return 'th'
  }
  if (counts.devanagari >= 2) {
    return 'hi'
  }
  if (counts.bengali >= 2) {
    return 'bn'
  }
  if (counts.tamil >= 2) {
    return 'ta'
  }
  if (counts.telugu >= 2) {
    return 'te'
  }
  if (counts.hebrew >= 2) {
    return 'he'
  }
  if (counts.greek >= 2) {
    return 'el'
  }

  return 'und'
}

/**
 * @param {string} text
 * @returns {string[]}
 */
function latinTokens(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFC')
    .match(/[a-zà-ÿąćęłńóśźżäöüßãõåøæœğıışăâêôơưđ']+/gi)
    ?.map((token) => token.replaceAll(/^'+|'+$/g, ''))
    .filter((token) => token.length > 0) || []
}

/**
 * @param {string} text
 * @returns {{ code: string, score: number, second: number }}
 */
function scoreLatinLanguages(text) {
  const source = normalizeTitle(text)
  const tokens = latinTokens(source)
  /** @type {Record<string, number>} */
  const scores = {}
  for (const code of Object.keys(LATIN_WORDS)) {
    scores[code] = 0
  }

  for (const token of tokens) {
    for (const [code, words] of Object.entries(LATIN_WORDS)) {
      const weight = words[token]
      if (weight) {
        scores[code] += weight
      }
    }
    for (const rule of LATIN_SUFFIXES) {
      if (token.length >= 5 && rule.pattern.test(token) && !(rule.code !== 'en' && LATIN_WORDS.en[token])) {
        scores[rule.code] += rule.weight
      }
    }
    if (token.includes("'") || /n't$/.test(token)) {
      scores.en += 2.5
    }
  }

  for (const rule of LATIN_DIACRITICS) {
    if (rule.pattern.test(source)) {
      scores[rule.code] += rule.weight
    }
  }

  if (tokens.some((token) => token.length > 5 && /(?:ing|ed)$/.test(token))) {
    scores.en += 1.2
  }

  const scoredLanguages = Object.values(scores).filter((value) => value > 0).length
  if (scoredLanguages > 1) {
    for (const code of Object.keys(scores)) {
      const closed = tokens.filter((token) => LATIN_CLOSED[code]?.has(token)).length
      if (closed > 0) {
        scores[code] += closed * 1.4
      } else if (scores[code] > 0) {
        scores[code] *= 0.7
      }
    }
  }

  const ptDistinct = /[ãõ]|não|você/.test(source) || tokens.some((token) => ['não', 'você', 'vocês', 'então'].includes(token))
  const esDistinct = /[ñ¿¡]/.test(source) || tokens.some((token) => ['cómo', 'qué', 'más', 'está', 'español'].includes(token))
  if (ptDistinct && !esDistinct) {
    scores.pt += 2.5
  } else if (esDistinct && !ptDistinct) {
    scores.es += 2.5
  }

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1])
  const [best, bestScore] = ranked[0] || ['und', 0]
  const second = ranked[1]?.[1] || 0
  return { code: best, score: bestScore, second }
}

/**
 * @param {string} text
 * @param {{ allowWeak?: boolean }} [options]
 * @returns {string}
 */
function detectLatinLanguage(text, options = {}) {
  const source = normalizeTitle(text)
  if (countMatches(source, /[A-Za-zÀ-öø-ÿ]/g) < 2) {
    return 'und'
  }

  const { code, score, second } = scoreLatinLanguages(source)
  const distinctive = score - second
  const allowWeak = Boolean(options.allowWeak)

  if (score >= 3 && distinctive >= 1.2) {
    return code
  }
  if (score >= 2 && distinctive >= 1.6) {
    return code
  }
  if (allowWeak && score >= 1.8 && distinctive >= 1.2 && second < 1.4) {
    return code
  }
  if (allowWeak && code === 'en' && score >= 1.4 && distinctive >= 1.1) {
    return 'en'
  }

  const tokens = latinTokens(source)
  const asciiLetters = countMatches(source, /[A-Za-z]/g)
  const letters = countMatches(source, /\p{L}/gu)
  const englishHits = tokens.reduce((total, token) => total + (LATIN_WORDS.en[token] ? 1 : 0), 0)
  if (allowWeak && letters > 0 && asciiLetters / letters >= 0.85 && englishHits >= 1 && code === 'en' && distinctive >= 0.8) {
    return 'en'
  }

  return 'und'
}

/**
 * Estimate the video's primary language from title, channel and description.
 * FreeTube history does not store YouTube's language field.
 * @param {object} entry
 * @returns {string}
 */
function detectLanguage(entry) {
  const title = normalizeTitle(entry.title)
  const author = normalizeTitle(entry.author)
  const description = descriptionSample(entry.description)

  for (const part of titleParts(title)) {
    const script = detectScriptLanguage(part)
    if (script !== 'und') {
      return script
    }
  }

  const titleScript = detectScriptLanguage(title)
  if (titleScript !== 'und') {
    return titleScript
  }

  for (const part of titleParts(title)) {
    const latin = detectLatinLanguage(part, { allowWeak: true })
    if (latin !== 'und') {
      return latin
    }
  }

  const titleLatin = detectLatinLanguage(title, { allowWeak: true })
  if (titleLatin !== 'und') {
    return titleLatin
  }

  const authorScript = detectScriptLanguage(author)
  if (authorScript !== 'und') {
    return authorScript
  }

  const descriptionScript = detectScriptLanguage(description)
  if (descriptionScript !== 'und') {
    return descriptionScript
  }

  return detectLatinLanguage(description, { allowWeak: false })
}

/**
 * @param {object[]} history
 * @param {(entry: object) => string} resolveLanguage
 */
function languagesByWatchTime(history, resolveLanguage) {
  /** @type {Map<string, { code: string, videos: number, seconds: number }>} */
  const languages = new Map()

  for (const entry of history) {
    const code = resolveLanguage(entry)
    const current = languages.get(code) || { code, videos: 0, seconds: 0 }
    current.videos += 1
    current.seconds += watchedSeconds(entry)
    languages.set(code, current)
  }

  return [...languages.values()].sort((a, b) => {
    if (a.code === 'und' && b.code !== 'und') {
      return 1
    }
    if (b.code === 'und' && a.code !== 'und') {
      return -1
    }
    return b.seconds - a.seconds || b.videos - a.videos
  })
}

const WATCH_LANG_ID = 'ft-plugin-watch-stats-watch-lang'

/**
 * @returns {string | null}
 */
function pluginUi() {
  return FreeTube.getService?.('plugin-ui') || null
}

function getWatchVideoId() {
  const ui = pluginUi()
  const fromPage = ui?.page?.().videoId
  if (fromPage) {
    return fromPage
  }

  const tagged = ui?.dom?.get('player.page')?.getAttribute('data-ftui-video-id')
  if (tagged) {
    return tagged
  }

  const path = window.location.hash.replace(/^#/, '') || '/'
  const match = path.match(/^\/watch\/([^/?]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

function watchTitleEl() {
  return FreeTube.getService?.('plugin-ui')?.dom?.get('player.title') ||
    document.querySelector('.watchVideoInfo .videoTitle')
}

function watchChannelEl() {
  return FreeTube.getService?.('plugin-ui')?.dom?.get('player.channelName') ||
    document.querySelector('.watchVideoInfo .channelName')
}

module.exports = class WatchStats {
  async start() {
    this.open = false
    this.view = 'summary'
    this.period = 'week'
    this.panel = null
    this.languageOverrides = {}
    this.videoQuery = ''
    this.videoLimit = 80
    this.videoLanguageFilter = 'all'
    this.syncUrl = 'http://127.0.0.1:3000'
    this.syncKey = ''
    this.lastSyncAt = ''
    this.syncing = false
    this.syncMessage = ''

    try {
      const saved = await FreeTube.storage.get()
      this.open = Boolean(saved.open)
      this.languageOverrides = saved.languages && typeof saved.languages === 'object' && !Array.isArray(saved.languages)
        ? saved.languages
        : {}
      if (typeof saved.syncUrl === 'string' && saved.syncUrl.trim()) {
        this.syncUrl = saved.syncUrl.trim()
      }
      if (typeof saved.syncKey === 'string') {
        this.syncKey = saved.syncKey.trim()
      }
      if (typeof saved.lastSyncAt === 'string') {
        this.lastSyncAt = saved.lastSyncAt
      }
    } catch {
      this.open = false
    }

    this.statsButton = null
    this.statsPanel = null
    this.panelHost = null
    this.watchLangRow = null
    this.unmountLang = null

    this.attachChrome()

    this.onKeydown = (event) => {
      if (event.key === 'Escape' && this.open) {
        if (this.view === 'details') {
          this.view = 'summary'
          this.renderPanel()
          return
        }
        this.setOpen(false)
      }
    }
    document.addEventListener('keydown', this.onKeydown)

    this.offRoute = FreeTube.on('route-change', () => {
      if (this.open) {
        this.renderPanel()
      }
      this.syncWatchLanguageSelect()
    })

    this.watchObserver = new MutationObserver(() => {
      this.syncWatchLanguageSelect()
    })
    this.watchObserver.observe(document.body, { childList: true, subtree: true })

    this.watchDom()
    this.offPluginStarted = FreeTube.on('plugin-started', (payload) => {
      if (payload?.id === 'plugin-ui') {
        this.watchDom()
        this.attachChrome()
      }
    })

    if (this.open) {
      this.renderPanel()
    }
    this.syncWatchLanguageSelect()
  }

  stop() {
    this.offRoute?.()
    this.offPluginStarted?.()
    this.unwatchDom?.()
    this.watchObserver?.disconnect()
    document.removeEventListener('keydown', this.onKeydown)
    this.removeWatchLanguageSelect()
    this.statsButton?.destroy()
    this.statsPanel?.destroy()
    this.button?.remove()
    this.panelHost?.remove()
    this.button = null
    this.panel = null
    this.panelHost = null
    this.statsButton = null
    this.statsPanel = null
  }

  attachChrome() {
    const ui = pluginUi()
    if (typeof ui?.createFloatingButton !== 'function' || typeof ui?.createPanel !== 'function') {
      if (!this.button) {
        this.button = document.createElement('button')
        this.button.type = 'button'
        this.button.className = 'ft-plugin-watch-stats-button'
        this.button.dataset.ftPlugin = FreeTube.id
        this.button.textContent = 'Stats'
        this.button.setAttribute('aria-label', 'Watch Stats')
        this.button.addEventListener('click', () => this.toggle())
        document.body.appendChild(this.button)
      }
      return
    }

    if (this.statsButton) {
      return
    }

    this.button?.remove()
    this.panel?.remove()
    this.panelHost?.remove()

    this.statsButton = ui.createFloatingButton({
      label: 'Stats',
      className: 'ft-plugin-watch-stats-button',
      ariaLabel: 'Watch Stats',
      onClick: () => this.toggle()
    })
    this.button = this.statsButton.el
    this.button.dataset.ftPlugin = FreeTube.id

    this.statsPanel = ui.createPanel({
      title: 'Watch Stats',
      className: 'ft-plugin-watch-stats-panel',
      headerClassName: 'ft-plugin-watch-stats-header',
      titleClassName: 'ft-plugin-watch-stats-title',
      onClose: () => this.setOpen(false)
    })
    this.panelHost = this.statsPanel.el
    this.panelHost.dataset.ftPlugin = FreeTube.id
    this.panel = this.statsPanel.body
    if (this.open) {
      this.renderPanel()
    } else {
      this.statsPanel.hide()
    }
  }

  watchDom() {
    this.unwatchDom?.()
    this.unwatchDom = FreeTube.getService?.('plugin-ui')?.dom?.onChange?.(() => {
      this.syncWatchLanguageSelect()
    })
    this.syncWatchLanguageSelect()
  }

  toggle() {
    this.setOpen(!this.open)
  }

  /**
   * @param {boolean} open
   */
  async setOpen(open) {
    this.open = open
    this.button.setAttribute('aria-expanded', String(open))

    if (open) {
      this.view = 'summary'
      this.videoQuery = ''
      this.videoLimit = 80
      this.videoLanguageFilter = 'all'
      this.renderPanel()
    } else if (this.statsPanel) {
      this.statsPanel.hide()
    } else {
      this.panel?.remove()
      this.panelHost?.remove()
      this.panel = null
      this.panelHost = null
    }

    await this.saveState()
  }

  async saveState() {
    const current = await FreeTube.storage.get() || {}
    await FreeTube.storage.set({
      ...current,
      open: this.open,
      languages: this.languageOverrides,
      syncUrl: this.syncUrl,
      syncKey: this.syncKey,
      lastSyncAt: this.lastSyncAt
    })
  }

  onSettingsChange(settings) {
    if (!settings || typeof settings !== 'object') {
      return
    }

    if (typeof settings.syncUrl === 'string') {
      this.syncUrl = settings.syncUrl.trim()
    }
    if (typeof settings.syncKey === 'string') {
      this.syncKey = settings.syncKey.trim()
    }
    if (this.open) {
      this.renderPanel()
    }
  }

  /**
   * @returns {Promise<void>}
   */
  async syncToWatchbase() {
    const base = this.syncUrl.replace(/\/+$/, '')
    if (!base) {
      this.syncMessage = 'Set the Watchbase URL in plugin settings.'
      FreeTube.toast(this.syncMessage)
      this.renderPanel()
      return
    }

    if (!this.syncKey) {
      this.syncMessage = 'Set the Watchbase API key in plugin settings.'
      FreeTube.toast(this.syncMessage)
      this.renderPanel()
      return
    }

    const history = FreeTube.data.getHistory()
    const entries = history
      .filter((entry) => entry.videoId)
      .map((entry) => {
        const videoId = String(entry.videoId)
        return {
          videoId,
          title: entry.title || '',
          channelName: entry.author || '',
          channelId: entry.authorId || '',
          language: this.resolveLanguage(entry),
          durationSeconds: Math.max(0, Math.floor(Number(entry.lengthSeconds) || 0)),
          watchedSeconds: Math.floor(watchedSeconds(entry)),
          completed: isCompleted(entry),
          watchedAt: new Date(Number(entry.timeWatched) || Date.now()).toISOString(),
          url: `https://www.youtube.com/watch?v=${videoId}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
        }
      })

    if (entries.length === 0) {
      this.syncMessage = 'No history to sync.'
      this.renderPanel()
      return
    }

    this.syncing = true
    this.syncMessage = `Uploading 0 / ${entries.length}…`
    this.renderPanel()

    try {
      const chunkSize = 100
      let upserted = 0
      for (let index = 0; index < entries.length; index += chunkSize) {
        const chunk = entries.slice(index, index + chunkSize)
        const response = await FreeTube.http.fetch(`${base}/api/v1/ingest`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.syncKey}`
          },
          body: JSON.stringify({
            source: 'freetube',
            entries: chunk
          })
        })

        const payload = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(payload.error || `Watchbase answered ${response.status}`)
        }

        upserted += Number(payload.upserted) || chunk.length
        this.syncMessage = `Uploading ${Math.min(index + chunk.length, entries.length)} / ${entries.length}…`
        this.renderPanel()
      }

      this.lastSyncAt = new Date().toISOString()
      this.syncMessage = `Synced ${upserted} videos.`
      await this.saveState()
      FreeTube.toast(`Watchbase: ${this.syncMessage}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sync failed'
      this.syncMessage = message
      FreeTube.toast(`Watchbase: ${message}`)
      FreeTube.log('Watchbase sync failed', error)
    } finally {
      this.syncing = false
      this.renderPanel()
    }
  }

  /**
   * @param {object} entry
   * @returns {string}
   */
  resolveLanguage(entry) {
    const override = entry.videoId ? this.languageOverrides[entry.videoId] : null
    if (override && LANGUAGE_LABELS[override]) {
      return override
    }

    return detectLanguage(entry)
  }

  /**
   * @param {string} videoId
   */
  getWatchEntry(videoId) {
    const history = FreeTube.data.getHistory()
    const stored = history.find((entry) => entry.videoId === videoId)
    const title = watchTitleEl()?.textContent?.trim() || ''
    const author = watchChannelEl()?.textContent?.trim() || ''

    return {
      videoId,
      title: stored?.title || title,
      author: stored?.author || author,
      description: stored?.description || ''
    }
  }

  syncWatchLanguageSelect() {
    const videoId = getWatchVideoId()
    if (!videoId) {
      this.removeWatchLanguageSelect()
      return
    }

    if (this.watchLangRow?.dataset.videoId === videoId) {
      return
    }

    this.mountWatchLanguageSelect(videoId)
  }

  removeWatchLanguageSelect() {
    this.unmountLang?.()
    this.unmountLang = null
    this.watchLangRow?.remove()
    this.watchLangRow = null
    document.getElementById(WATCH_LANG_ID)?.remove()
  }

  /**
   * @param {string} videoId
   */
  mountWatchLanguageSelect(videoId) {
    this.removeWatchLanguageSelect()

    const row = document.createElement('div')
    row.id = WATCH_LANG_ID
    row.className = 'ft-plugin-watch-stats-watch-lang'
    row.dataset.ftPlugin = FreeTube.id
    row.dataset.videoId = videoId

    const label = document.createElement('label')
    label.className = 'ft-plugin-watch-stats-watch-lang-label'
    label.setAttribute('for', `${WATCH_LANG_ID}-select`)
    label.textContent = 'Video language'

    const wrap = document.createElement('div')
    wrap.className = 'ft-plugin-watch-stats-lang-wrap'

    const select = document.createElement('select')
    select.id = `${WATCH_LANG_ID}-select`
    select.className = 'ft-plugin-watch-stats-lang'
    select.setAttribute('aria-label', 'Video language')

    const current = this.resolveLanguage(this.getWatchEntry(videoId))
    const frequent = topLanguageCodes(
      FreeTube.data.getHistory(),
      (entry) => this.resolveLanguage(entry)
    )
    fillLanguageSelect(select, current, frequent)

    select.addEventListener('change', async () => {
      this.languageOverrides[videoId] = select.value
      await this.saveState()
      if (this.open) {
        this.renderPanel()
      }
    })

    wrap.append(select)
    row.append(label, wrap)
    this.watchLangRow = row

    const ui = pluginUi()
    if (typeof ui?.mount === 'function') {
      this.unmountLang = ui.mount('player.options', row)
      return
    }

    const options = document.querySelector('.watchVideoInfo .videoOptions')
    if (!options) {
      this.removeWatchLanguageSelect()
      return
    }
    options.append(row)
  }

  ensurePanel() {
    if (this.statsPanel) {
      this.panelHost = this.statsPanel.el
      this.panel = this.statsPanel.body
      this.statsPanel.show()
      return
    }

    if (!this.panel) {
      this.panel = document.createElement('section')
      this.panel.dataset.ftPlugin = FreeTube.id
      document.body.appendChild(this.panel)
      this.panelHost = this.panel
    }
  }

  renderPanel() {
    const history = FreeTube.data.getHistory()
    this.ensurePanel()

    const host = this.panelHost || this.panel
    host.className = [
      'ft-plugin-panel',
      'ft-plugin-ui-panel',
      'ft-plugin-watch-stats-panel',
      this.view === 'details' ? 'details' : ''
    ].filter(Boolean).join(' ')
    this.panel.replaceChildren()
    this.statsPanel?.setTitle(this.view === 'details' ? 'Detailed stats' : 'Watch Stats')

    if (!this.statsPanel) {
      const header = document.createElement('div')
      header.className = 'ft-plugin-watch-stats-header'

      const title = document.createElement('h2')
      title.className = 'ft-plugin-watch-stats-title'
      title.textContent = this.view === 'details' ? 'Detailed stats' : 'Watch Stats'

      const close = document.createElement('button')
      close.type = 'button'
      close.className = 'ft-plugin-watch-stats-close'
      close.setAttribute('aria-label', 'Close')
      close.textContent = '×'
      close.addEventListener('click', () => this.setOpen(false))

      header.append(title, close)
      this.panel.append(header)
    }

    if (history.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'ft-plugin-watch-stats-empty'
      empty.textContent = 'No watch history yet. Stats will appear as you watch videos.'
      this.panel.append(empty)
      return
    }

    if (this.view === 'details') {
      this.renderDetails(history)
      return
    }

    this.renderSummary(history)
  }

  /**
   * @param {object[]} history
   */
  renderSummary(history) {
    const week = summarize(history, startOfWeek())
    const month = summarize(history, startOfMonth())
    const all = summarize(history)
    const channels = topChannels(history, 5)

    const grid = document.createElement('div')
    grid.className = 'ft-plugin-watch-stats-grid'
    grid.append(
      this.statCard('This week', formatDuration(week.seconds), `${week.videos} videos`),
      this.statCard('This month', formatDuration(month.seconds), `${month.videos} videos`),
      this.statCard('All time', formatDuration(all.seconds), `${all.videos} videos`),
      this.statCard('Completed', String(all.completed), `${all.videos - all.completed} in progress`)
    )
    this.panel.append(grid)
    this.panel.append(this.section('Top channels', this.channelList(channels)))

    const actions = document.createElement('div')
    actions.className = 'ft-plugin-watch-stats-actions'

    const more = document.createElement('button')
    more.type = 'button'
    more.className = 'ft-plugin-button ft-plugin-watch-stats-more'
    more.textContent = 'More stats'
    more.addEventListener('click', () => {
      this.view = 'details'
      this.period = 'week'
      this.videoQuery = ''
      this.videoLimit = 80
      this.videoLanguageFilter = 'all'
      this.renderPanel()
    })

    const sync = document.createElement('button')
    sync.type = 'button'
    sync.className = 'ft-plugin-button secondary ft-plugin-watch-stats-sync'
    sync.disabled = this.syncing
    sync.textContent = this.syncing ? 'Syncing…' : 'Sync to Watchbase'
    sync.addEventListener('click', () => this.syncToWatchbase())
    actions.append(more, sync)
    this.panel.append(actions)

    if (this.syncMessage || this.lastSyncAt) {
      const status = document.createElement('p')
      status.className = 'ft-plugin-watch-stats-sync-status'
      status.textContent = this.syncMessage || `Last sync ${new Date(this.lastSyncAt).toLocaleString()}`
      this.panel.append(status)
    }
  }

  /**
   * @param {object[]} history
   */
  renderDetails(history) {
    const since = this.period === 'week'
      ? startOfWeek()
      : this.period === 'month'
        ? startOfMonth()
        : 0
    const entries = filterSince(history, since)
    const totals = summarize(entries)
    const languages = languagesByWatchTime(entries, (entry) => this.resolveLanguage(entry))
    const channels = topChannels(entries, 12)
    const videos = [...entries].sort((a, b) => Number(b.timeWatched) - Number(a.timeWatched))
    const average = totals.videos > 0 ? totals.seconds / totals.videos : 0
    const completion = totals.videos > 0 ? Math.round((totals.completed / totals.videos) * 100) : 0

    const back = document.createElement('button')
    back.type = 'button'
    back.className = 'ft-plugin-watch-stats-back'
    back.textContent = '← Back'
    back.addEventListener('click', () => {
      this.view = 'summary'
      this.renderPanel()
    })

    const periods = document.createElement('div')
    periods.className = 'ft-plugin-watch-stats-periods'
    periods.setAttribute('role', 'tablist')
    periods.setAttribute('aria-label', 'Time range')
    for (const [id, label] of [['week', 'This week'], ['month', 'This month'], ['all', 'All time']]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'ft-plugin-watch-stats-period'
      button.setAttribute('aria-pressed', String(this.period === id))
      if (this.period === id) {
        button.classList.add('active')
      }
      button.textContent = label
      button.addEventListener('click', () => {
        this.period = id
        this.renderPanel()
      })
      periods.append(button)
    }

    const toolbar = document.createElement('div')
    toolbar.className = 'ft-plugin-watch-stats-toolbar'
    toolbar.append(back, periods)
    this.panel.append(toolbar)

    const grid = document.createElement('div')
    grid.className = 'ft-plugin-watch-stats-grid ft-plugin-watch-stats-grid-3'
    grid.append(
      this.statCard('Watch time', formatDuration(totals.seconds), `${totals.videos} videos`),
      this.statCard('Completed', `${completion}%`, `${totals.completed} of ${totals.videos}`),
      this.statCard('Average', formatDuration(average), 'per video')
    )
    this.panel.append(grid)

    const languageHelp = document.createElement('p')
    languageHelp.className = 'ft-plugin-watch-stats-help'
    languageHelp.textContent = 'Guessed from each video title. Change a language below if it is wrong.'

    this.panel.append(this.section('By video language', languageHelp, this.languageBars(languages)))
    this.panel.append(this.section('Top channels', this.channelList(channels)))
    this.panel.append(this.section('Videos', this.videoList(videos)))
  }

  /**
   * @param {{ code: string, videos: number, seconds: number }[]} languages
   */
  languageBars(languages) {
    const list = document.createElement('div')
    list.className = 'ft-plugin-watch-stats-bars'

    if (languages.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'ft-plugin-watch-stats-empty'
      empty.textContent = 'No language data yet.'
      list.append(empty)
      return list
    }

    const maxSeconds = Math.max(...languages.map((language) => language.seconds), 1)

    for (const language of languages) {
      const row = document.createElement('div')
      row.className = 'ft-plugin-watch-stats-bar'

      const name = document.createElement('span')
      name.className = 'ft-plugin-watch-stats-bar-name'
      name.textContent = languageLabel(language.code)

      const track = document.createElement('div')
      track.className = 'ft-plugin-watch-stats-bar-track'
      const fill = document.createElement('div')
      fill.className = 'ft-plugin-watch-stats-bar-fill'
      fill.style.inlineSize = `${Math.max(4, (language.seconds / maxSeconds) * 100)}%`
      track.append(fill)

      const meta = document.createElement('span')
      meta.className = 'ft-plugin-watch-stats-bar-meta'
      meta.textContent = `${language.videos} · ${formatDuration(language.seconds)}`

      row.append(name, track, meta)
      list.append(row)
    }

    return list
  }

  /**
   * @param {{ name: string, id: string, videos: number, seconds: number }[]} channels
   */
  channelList(channels) {
    const list = document.createElement('ul')
    list.className = 'ft-plugin-watch-stats-list'

    if (channels.length === 0) {
      const empty = document.createElement('li')
      empty.className = 'ft-plugin-watch-stats-empty'
      empty.textContent = 'No channel data in history.'
      list.append(empty)
      return list
    }

    for (const channel of channels) {
      const item = document.createElement('li')
      item.className = 'ft-plugin-watch-stats-item'

      const name = document.createElement('button')
      name.type = 'button'
      name.className = 'ft-plugin-watch-stats-item-name'
      name.textContent = channel.name
      if (channel.id) {
        name.addEventListener('click', () => {
          window.location.hash = `#/channel/${channel.id}`
        })
      }

      const meta = document.createElement('span')
      meta.className = 'ft-plugin-watch-stats-item-meta'
      meta.textContent = `${formatDuration(channel.seconds)} · ${channel.videos} ${channel.videos === 1 ? 'video' : 'videos'}`

      item.append(name, meta)
      list.append(item)
    }

    return list
  }

  /**
   * @param {object[]} videos
   */
  videoList(videos) {
    const frequent = topLanguageCodes(
      FreeTube.data.getHistory(),
      (entry) => this.resolveLanguage(entry)
    )
    const wrapper = document.createElement('div')
    wrapper.className = 'ft-plugin-watch-stats-videos'

    const filters = document.createElement('div')
    filters.className = 'ft-plugin-watch-stats-video-filters'

    const search = document.createElement('input')
    search.type = 'search'
    search.className = 'ft-input ft-plugin-ui-input ft-plugin-watch-stats-search'
    search.placeholder = 'Filter videos'
    search.setAttribute('autocomplete', 'off')
    search.value = this.videoQuery
    search.addEventListener('input', () => {
      this.videoQuery = search.value
      this.videoLimit = 80
      this.renderPanel()
      const nextSearch = (this.panelHost || this.panel).querySelector('.ft-plugin-watch-stats-search')
      if (nextSearch) {
        nextSearch.focus()
        nextSearch.setSelectionRange(this.videoQuery.length, this.videoQuery.length)
      }
    })

    const langFilter = document.createElement('select')
    langFilter.className = 'ft-plugin-select ft-plugin-watch-stats-lang-filter'
    langFilter.setAttribute('aria-label', 'Filter by language')

    const allOption = document.createElement('option')
    allOption.value = 'all'
    allOption.textContent = 'All languages'
    if (this.videoLanguageFilter === 'all') {
      allOption.selected = true
    }
    langFilter.append(allOption)

    for (const code of LANGUAGE_OPTIONS) {
      const count = videos.filter((video) => this.resolveLanguage(video) === code).length
      if (code !== 'und' && count === 0) {
        continue
      }

      const option = document.createElement('option')
      option.value = code
      option.textContent = `${languageLabel(code)} (${count})`
      if (this.videoLanguageFilter === code) {
        option.selected = true
      }
      langFilter.append(option)
    }

    langFilter.addEventListener('change', () => {
      this.videoLanguageFilter = langFilter.value
      this.videoLimit = 80
      const scroll = (this.panelHost || this.panel).scrollTop
      this.renderPanel()
      ;(this.panelHost || this.panel).scrollTop = scroll
    })

    filters.append(search, langFilter)
    wrapper.append(filters)

    const query = this.videoQuery.trim().toLowerCase()
    const filtered = videos.filter((video) => {
      if (this.videoLanguageFilter !== 'all' && this.resolveLanguage(video) !== this.videoLanguageFilter) {
        return false
      }

      if (!query) {
        return true
      }

      return `${video.title || ''} ${video.author || ''}`.toLowerCase().includes(query)
    })
    const visible = filtered.slice(0, this.videoLimit)

    const list = document.createElement('ul')
    list.className = 'ft-plugin-watch-stats-list'

    if (filtered.length === 0) {
      const empty = document.createElement('li')
      empty.className = 'ft-plugin-watch-stats-empty'
      empty.textContent = this.videoLanguageFilter === 'all' && !this.videoQuery.trim()
        ? 'No videos in this period.'
        : 'No videos match this filter.'
      list.append(empty)
      wrapper.append(list)
      return wrapper
    }

    for (const video of visible) {
      const item = document.createElement('li')
      item.className = 'ft-plugin-watch-stats-item video'

      const main = document.createElement('div')
      main.className = 'ft-plugin-watch-stats-video-main'

      const name = document.createElement('button')
      name.type = 'button'
      name.className = 'ft-plugin-watch-stats-video-title'
      name.textContent = video.title || video.videoId
      if (video.videoId) {
        name.addEventListener('click', () => {
          window.location.hash = `#/watch/${video.videoId}`
        })
      }
      main.append(name)

      if (video.author) {
        const author = document.createElement('span')
        author.className = 'ft-plugin-watch-stats-video-author'
        author.textContent = video.author
        main.append(author)
      }

      const select = document.createElement('select')
      select.className = 'ft-plugin-select ft-plugin-watch-stats-lang'
      select.setAttribute('aria-label', 'Video language')
      const current = this.resolveLanguage(video)
      fillLanguageSelect(select, current, frequent)

      select.addEventListener('change', async () => {
        if (!video.videoId) {
          return
        }

        const scroll = (this.panelHost || this.panel).scrollTop
        this.languageOverrides[video.videoId] = select.value
        await this.saveState()
        this.renderPanel()
        ;(this.panelHost || this.panel).scrollTop = scroll
      })

      const aside = document.createElement('div')
      aside.className = 'ft-plugin-watch-stats-video-aside'
      const meta = document.createElement('span')
      meta.className = 'ft-plugin-watch-stats-video-time'
      meta.textContent = formatDuration(watchedSeconds(video))
      aside.append(meta, select)

      item.append(main, aside)
      list.append(item)
    }

    wrapper.append(list)

    if (filtered.length > visible.length) {
      const more = document.createElement('button')
      more.type = 'button'
      more.className = 'ft-plugin-button secondary ft-plugin-watch-stats-more-videos'
      more.textContent = `Show more (${visible.length} of ${filtered.length})`
      more.addEventListener('click', () => {
        const scroll = (this.panelHost || this.panel).scrollTop
        this.videoLimit += 80
        this.renderPanel()
        ;(this.panelHost || this.panel).scrollTop = scroll
      })
      wrapper.append(more)
    }

    return wrapper
  }

  /**
   * @param {string} title
   * @param {...Node} children
   */
  section(title, ...children) {
    const wrap = document.createElement('section')
    wrap.className = 'ft-plugin-watch-stats-section'
    if (title) {
      const heading = document.createElement('h3')
      heading.className = 'ft-plugin-watch-stats-subtitle'
      heading.textContent = title
      wrap.append(heading)
    }
    wrap.append(...children)
    return wrap
  }

  /**
   * @param {string} label
   * @param {string} value
   * @param {string} hint
   */
  statCard(label, value, hint) {
    const card = document.createElement('div')
    card.className = 'ft-plugin-watch-stats-card'

    const labelEl = document.createElement('span')
    labelEl.className = 'ft-plugin-watch-stats-label'
    labelEl.textContent = label

    const valueEl = document.createElement('div')
    valueEl.className = 'ft-plugin-watch-stats-value'
    valueEl.textContent = value

    const hintEl = document.createElement('span')
    hintEl.className = 'ft-plugin-watch-stats-hint'
    hintEl.textContent = hint

    card.append(labelEl, valueEl, hintEl)
    return card
  }
}
