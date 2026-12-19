export type Lang = 'en' | 'ru'

const copy = {
  en: {
    build: 'LEVEL 0',
    changelogOpen: 'Open version history',
    changelogTitle: "What's new",
    changelogLead: 'Recent updates to The Backrooms.',
    changelogNew: 'New',
    close: 'Close',
    settings: 'Settings',
    controls: 'Controls',
    sound: 'Sound',
    soundVolume: 'Sound volume',
    soundMuted: 'Sound muted',
    off: 'Off',
    tagline: 'Level 0. Fluorescent hum. Wrong geometry.',
    touchHelp: 'Drag the stick to move. Push it to the edge to sprint. Swipe to look around. Crouch for low ducts.',
    enter: 'Start game',
    resume: 'Resume',
    paused: 'PAUSED',
    move: 'Move',
    look: 'Look',
    sprint: 'Sprint',
    jump: 'Jump',
    crouch: 'Crouch',
    use: 'Use',
    radioOn: 'The radio catches a station through the static.',
    radioOff: 'The radio clicks off.',
    crtOn: 'The CRT wakes with a dull hum.',
    crtOff: 'The screen collapses to a point.',
    lightOn: 'The lights buzz back on.',
    lightOff: 'The lights click off.',
    useRadio: 'Radio',
    useCrt: 'CRT',
    useSwitch: 'Light switch',
    deviceFault: 'The switch sparks and refuses to catch.',
    roomChanged: 'Something behind you is not where it was.',
    pause: 'Pause',
    hint: 'Find the damp stain and the north room to close the loop. Then power the radio and CRT and enter the blue tape door.',
    objectiveStart: 'Find the damp stain and the north room, then return to the starting room',
    objectiveSeal: 'Turn on the radio and the CRT in the starting room, then enter the blue tape door',
    objectiveExit: 'The tape door is open. Walk into it',
    loading: 'Loading',
    loadingGame: 'Loading Level 0…',
    cancelLoad: 'Cancel',
    reloadGame: 'Reload',
    webglError: 'WebGL 2 could not start. Tap Start game to retry or open in a browser with WebGL 2.',
    webglLost: 'The graphics context was lost. Resume once it recovers.',
    quality: 'Graphics',
    qualityAuto: 'Auto',
    qualityLow: 'Low',
    qualityBalanced: 'Balanced',
    qualityHigh: 'High',
    qualityHint: 'Applies when the game loads.',
    rotateTitle: 'Rotate your device',
    rotateBody: 'Turn your screen sideways to play\nThe Backrooms in landscape mode.',
    rotateBack: 'Back to menu',
    loadError: 'Could not load the game. Check your connection and WebGL 2 support, then reload.',
    lockError: 'Mouse capture failed. Click again or open in a desktop browser.',
    intro: 'The humming never stops. Blue tape marks a door that is not there.',
    loopSeal: 'The loop is closed. The radio and CRT in the start room begin to answer each other.',
    noclip: 'You clip through the wall.',
    exitReady: 'The tape door answers the hum. Something turns toward it.',
    found: 'YOU WERE FOUND',
    tryAgain: 'Try again',
    runAgain: 'Again',
    endingTitle: 'LEVEL 0 AGAIN',
    endingLead: 'The exit opens into the same yellow room. The hum starts over.',
    statTime: 'Run time',
    statRooms: 'Rooms visited',
    statEvents: 'Events survived',
    leave: 'Back to menu',
    lang: 'Language',
    langEn: 'EN',
    langRu: 'RU',
  },
  ru: {
    build: 'УРОВЕНЬ 0',
    changelogOpen: 'Открыть список изменений',
    changelogTitle: 'Что нового',
    changelogLead: 'Последние обновления The Backrooms.',
    changelogNew: 'Новое',
    close: 'Закрыть',
    settings: 'Настройки',
    controls: 'Управление',
    sound: 'Звук',
    soundVolume: 'Громкость',
    soundMuted: 'Звук выключен',
    off: 'Выкл',
    tagline: 'Уровень 0. Гудение ламп. Неверная геометрия.',
    touchHelp: 'Тяните стик, чтобы идти. К краю - бег. Свайп - осмотр. Приседайте в низких проходах.',
    enter: 'Начать игру',
    resume: 'Продолжить',
    paused: 'ПАУЗА',
    move: 'Ход',
    look: 'Взгляд',
    sprint: 'Бег',
    jump: 'Прыжок',
    crouch: 'Присесть',
    use: 'Использовать',
    radioOn: 'Радио ловит станцию сквозь помехи.',
    radioOff: 'Радио щёлкает и замолкает.',
    crtOn: 'Телевизор оживает с глухим гудением.',
    crtOff: 'Экран схлопывается в точку.',
    lightOn: 'Лампы снова гудят.',
    lightOff: 'Свет щёлкает и гаснет.',
    useRadio: 'Радио',
    useCrt: 'Телевизор',
    useSwitch: 'Выключатель',
    deviceFault: 'Выключатель искрит и не срабатывает.',
    roomChanged: 'Позади что-то стоит не там, где было.',
    pause: 'Пауза',
    hint: 'Найдите мокрое пятно и северную комнату, чтобы замкнуть петлю. Затем включите радио и телевизор и войдите в дверь из скотча.',
    objectiveStart: 'Найдите мокрое пятно и северную комнату, затем вернитесь в стартовую комнату',
    objectiveSeal: 'Включите радио и телевизор в стартовой комнате, затем войдите в дверь из скотча',
    objectiveExit: 'Дверь из скотча открыта. Войдите в неё',
    loading: 'Загрузка',
    loadingGame: 'Загружается уровень 0…',
    cancelLoad: 'Отмена',
    reloadGame: 'Обновить',
    webglError: 'Не удалось запустить WebGL 2. Повторите попытку или откройте игру в браузере с WebGL 2.',
    webglLost: 'Графический контекст потерян. Продолжите игру, когда он восстановится.',
    quality: 'Графика',
    qualityAuto: 'Авто',
    qualityLow: 'Низкая',
    qualityBalanced: 'Средняя',
    qualityHigh: 'Высокая',
    qualityHint: 'Применяется при загрузке игры.',
    rotateTitle: 'Поверните устройство',
    rotateBody: 'Переверните экран в альбомную ориентацию,\nчтобы играть в The Backrooms.',
    rotateBack: 'В меню',
    loadError: 'Не удалось загрузить игру. Проверьте сеть и поддержку WebGL 2, затем обновите страницу.',
    lockError: 'Не удалось захватить мышь. Кликните снова или откройте в браузере на компьютере.',
    intro: 'Гул не смолкает. Синий скотч отмечает дверь, которой нет.',
    loopSeal: 'Петля закрыта. Радио и телевизор в стартовой комнате начинают отвечать друг другу.',
    noclip: 'Вы проходите сквозь стену.',
    exitReady: 'Дверь из скотча отзывается на гул. Что-то поворачивает к ней.',
    found: 'ВАС НАШЛИ',
    tryAgain: 'Ещё раз',
    runAgain: 'Снова',
    endingTitle: 'СНОВА УРОВЕНЬ 0',
    endingLead: 'Выход открывается в ту же жёлтую комнату. Гул начинается заново.',
    statTime: 'Время забега',
    statRooms: 'Пройдено комнат',
    statEvents: 'Пережито событий',
    leave: 'В меню',
    lang: 'Язык',
    langEn: 'EN',
    langRu: 'RU',
  },
} as const

export type CopyKey = keyof typeof copy.en

const STORAGE = 'backrooms.lang'

let lang: Lang = readLang()

function readLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE)
    if (saved === 'en' || saved === 'ru') return saved
  } catch {
    /* private browsing */
  }
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en'
}

export function getLang() {
  return lang
}

export function t(key: CopyKey) {
  return copy[lang][key]
}

export function setLang(next: Lang) {
  if (next === lang) return
  lang = next
  try {
    localStorage.setItem(STORAGE, next)
  } catch {
    /* optional */
  }
  applyDom()
  document.documentElement.lang = next
  document.dispatchEvent(new CustomEvent('backrooms:lang', { detail: next }))
}

/** Fill every [data-i18n] / [data-i18n-aria] node from the active table. */
export function applyDom() {
  document.documentElement.lang = lang
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = el.dataset.i18n as CopyKey | undefined
    if (!key || !(key in copy.en)) continue
    const text = t(key)
    if (el.dataset.i18nHtml === 'br') el.innerHTML = text.replace(/\n/g, '<br/>')
    else el.textContent = text
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-aria]')) {
    const key = el.dataset.i18nAria as CopyKey | undefined
    if (key && key in copy.en) el.setAttribute('aria-label', t(key))
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-lang]')) {
    btn.setAttribute('aria-pressed', btn.dataset.lang === lang ? 'true' : 'false')
  }
}

export function bindLanguageControls() {
  applyDom()
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-lang]')) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.lang
      if (next === 'en' || next === 'ru') setLang(next)
    })
  }
}
