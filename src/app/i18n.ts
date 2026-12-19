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
    hint: 'Walk into the taped door outline to clip. Something waits past it.',
    loading: 'Loading',
    rotateTitle: 'Rotate your device',
    rotateBody: 'Turn your screen sideways to play\nThe Backrooms in landscape mode.',
    rotateBack: 'Back to menu',
    loadError: 'Could not load the game. Check your connection and WebGL 2 support, then reload.',
    lockError: 'Mouse capture failed. Click again or open in a desktop browser.',
    intro: 'The humming never stops. Blue tape marks a door that is not there.',
    loopSeal: 'That passage was never there.',
    noclip: 'You clip through the wall.',
    found: 'YOU WERE FOUND',
    tryAgain: 'Try again',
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
    hint: 'Войдите в контур двери из скотча, чтобы клипнуться. За ней кто-то ждёт.',
    loading: 'Загрузка',
    rotateTitle: 'Поверните устройство',
    rotateBody: 'Переверните экран в альбомную ориентацию,\nчтобы играть в The Backrooms.',
    rotateBack: 'В меню',
    loadError: 'Не удалось загрузить игру. Проверьте сеть и поддержку WebGL 2, затем обновите страницу.',
    lockError: 'Не удалось захватить мышь. Кликните снова или откройте в браузере на компьютере.',
    intro: 'Гул не смолкает. Синий скотч отмечает дверь, которой нет.',
    loopSeal: 'Этого прохода никогда не было.',
    noclip: 'Вы проходите сквозь стену.',
    found: 'ВАС НАШЛИ',
    tryAgain: 'Ещё раз',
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
