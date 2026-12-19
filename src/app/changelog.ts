import type { Lang } from './i18n'

export type ChangelogRelease = {
  /** Semver without `v`, must match package.json and release tags. */
  version: string
  highlights: Record<Lang, string[]>
}

/** Newest first. Update on each release. */
export const CHANGELOG: readonly ChangelogRelease[] = [
  {
    version: '0.5.5',
    highlights: {
      ru: [
        'Аватар Telegram-бота в стиле favicon: фирменная буква B на тёмном круге',
      ],
      en: [
        'Telegram bot avatar in the favicon style: the brand B on a dark circle',
      ],
    },
  },
  {
    version: '0.5.4',
    highlights: {
      ru: [
        'Чеклист цели с галочками, причина отказа у двери из скотча и подсказка отвернуться от двери',
        'Обучение управлению при первом запуске и подсказки на экране загрузки',
        'Чувствительность взгляда, режим «Меньше мерцания» и звуковые подсказки направления',
        'Динамический джойстик, подсветка кнопки «Использовать» и haptics в Telegram',
        'Совет на экране поражения, тост при снижении графики и лучший рекорд забега',
        'Исправлены переключатели в настройках и добавлено оформление профиля Telegram-бота',
      ],
      en: [
        'Objective checklist with checkmarks, tape door refusal reasons and a turn-away hint',
        'First-run controls guide and tips on the loading screen',
        'Look sensitivity, Reduce flashing mode and directional sound captions',
        'Dynamic joystick, highlighted Use button and Telegram haptics',
        'Defeat advice, graphics downgrade toast and a best-run record',
        'Fixed settings switches and added Telegram bot profile branding',
      ],
    },
  },
  {
    version: '0.5.3',
    highlights: {
      ru: [
        'Добавлено Telegram Mini App: полноэкранный режим, ориентация, safe area, BackButton, пауза при сворачивании',
        'Раннее меню и отложенная загрузка мира: трафик до меню снижен с 17,97 МБ до 93 КБ, до управления - на 71%',
        'Мобильные GLB, текстуры, заставка и звук Opus с резервным MP3; облегчённый банк эффектов',
        'Профили качества Low, Balanced и High с автоматическим снижением; управление мышью без pointer lock и остановка фонового рендера',
        'Общий расчёт видимости ламп для света и звука, исправление установки PWA и расширенная телеметрия',
        'Telegram SDK отдаётся с того же домена, а внешняя ссылка скрыта в Telegram-режиме',
      ],
      en: [
        'Added a Telegram Mini App: fullscreen, orientation, safe areas, BackButton and pause on minimise',
        'Early menu with deferred world loading: traffic to the menu dropped from 17.97 MB to 93 KB, and to controls by 71%',
        'Mobile GLB, textures, splash and Opus audio with MP3 fallback; lighter effects bank',
        'Low, Balanced and High quality profiles with automatic downgrade; mouse look without pointer lock and background rendering stops',
        'Shared lamp visibility for light and sound, PWA install fix and expanded telemetry',
        'Telegram SDK is served from the same origin and the external link is hidden in Telegram mode',
      ],
    },
  },
  {
    version: '0.5.2',
    highlights: {
      ru: [
        'Добавлен финал забега: замкните петлю, включите радио и CRT в стартовой комнате и войдите в дверь из скотча',
        'После подготовки выхода меняются свет, звук и поведение Being; финал завершает забег экраном со статистикой',
        'Экран завершения показывает время, число пройденных комнат и пережитых событий; доступны «Снова» и возврат в меню',
        'Цель не зависит от редких событий: пропущенная встреча не создаёт тупик',
      ],
      en: [
        'Added a run ending: seal the loop, power the radio and CRT in the start room, then enter the taped door',
        'Once the exit is armed, light, sound and Being behavior change; the ending closes the run with a stats screen',
        'The completion screen shows run time, visited rooms and survived events, with Again and Back to menu actions',
        'The goal does not depend on rare encounters, so a missed event never creates a dead end',
      ],
    },
  },
  {
    version: '0.5.1',
    highlights: {
      ru: [
        'Исправлены прыжки, лестницы, приседание и слух Being',
        'Мебель получила LOD, потоковые обновления и телеметрию в F3',
        'Добавлены редкие события: дальние шумы, CRT, отключение света и изменившиеся комнаты',
        'Влажный ковёр, пространственный гул ламп с приглушением за стенами и отдельные шаги Being',
        'Материалы, свет и импортированные модели приведены к единому качеству; CRT получил текстуру и свечение экрана',
        'Выключатели света в комнатах, неисправный прибор, подсказки у прицела и звук щелчка',
        'Процедурные районы получили длинные залы, перепады потолка и стены с зазором у потолка',
        'PWA работает офлайн после первого запуска; обновлён экран загрузки, иконки и локализация звука',
        'Голоса манекенов записаны нейросетевым синтезом через старый динамик вместо роботизированной системной речи',
        'События не блокируют кадр, changed не трогает видимые лампы, CRT управляет свечением экрана, а свет и звук учитывают стены',
      ],
      en: [
        'Fixed jumping, ladders, crouching and Being hearing',
        'Furniture gained LOD, streamed updates and F3 telemetry',
        'Added rare encounters: distant noises, CRT, light blackouts and changed rooms',
        'Wet carpet, spatial lamp hum muffled behind walls and distinct Being footsteps',
        'Materials, lighting and imported models share one quality bar; CRT gained a screen texture and glow',
        'Room light switches, a faulty device, crosshair hints and a click cue',
        'Procedural districts gained long halls, ceiling drops and walls stopping just short of the ceiling',
        'PWA works offline after the first launch; updated loading screen, icons and sound localization',
        'Greeter voices are pre-recorded with neural TTS through an old speaker instead of robotic system speech',
        'Encounters no longer stall frames, changed avoids visible lamps, CRT screen power is per instance, and light and sound respect walls',
      ],
    },
  },
  {
    version: '0.5.0',
    highlights: {
      ru: [
        'Новые районы Level 0: мокрые клетки с лужами, тёмные комнаты, офисные скопления мебели и оттенки зон',
        'Стены получили стрелки, надписи и россыпь розеток; на ковре появились пятна',
        'Кэшированные тени, процедурная анимация Being и пространственные шаги, шёпот и дыхание',
        'Интерактивное радио и телевизор в стартовой комнате: клавиша E или кнопка «Использовать»',
        'Being слышит через стены по маршруту, не застревает и не пролезает в низкие лазы',
        'Картонный манекен стал твёрдым; первая игра удалена полностью',
      ],
      en: [
        'New Level 0 districts: wet cells with puddles, dark rooms, office furniture clusters and district tints',
        'Walls gained arrows, messages and scattered outlets; carpet gained stains',
        'Cached shadows, procedural Being animation and spatial footsteps, whispers and breath',
        'Interactive radio and CRT in the start room: press E or tap Use',
        'Being hears along the route through walls, recovers from stalls and stays out of low ducts',
        'The cardboard greeter is solid; the original Garage game is fully removed',
      ],
    },
  },
  {
    version: '0.4.0',
    highlights: {
      ru: [
        'Код разделён на слои app, level0 и shared',
        'Новые подсказки для игрока и пространственный звук Being: шаги, шёпот, погоня и дыхание',
        'Being ищет игрока по маршруту, учитывает стены и восстанавливается после застревания',
        'Улучшены навигация, освещение и производительность',
      ],
      en: [
        'Code split into app, level0 and shared layers',
        'Better player guidance and Being spatial audio: steps, whispers, chase and breath',
        'Being tracks the player along routes, respects walls and recovers from stalls',
        'Nav, lighting and performance improvements',
      ],
    },
  },
  {
    version: '0.3.0',
    highlights: {
      ru: [
        'Бесконечный процедурный Level 0 с генерацией комнат и коридоров',
        'Физика лестниц, низких проходов и приседания',
        'Граф модулей с seed 42 и предсказуемой планировкой',
      ],
      en: [
        'Infinite procedural Level 0 with generated rooms and corridors',
        'Ladder physics, low crawl passages and crouch',
        'Seed-42 module graph with deterministic layout',
      ],
    },
  },
  {
    version: '0.2.0',
    highlights: {
      ru: [
        'Умнее Being: патруль, поиск и погоня',
        'Мобильный PWA-режим с сенсорным управлением и установкой',
        'Детальные пропсы Level 0 и ролик с креслом',
      ],
      en: [
        'Smarter Being patrol, search and chase',
        'Mobile PWA mode with touch controls and install',
        'Detailed Level 0 props and the chair shot',
      ],
    },
  },
  {
    version: '0.1.0',
    highlights: {
      ru: [
        'Первый срез Level 0: лиминальные комнаты, гул ламп и Being',
        'Русский и английский языки',
      ],
      en: [
        'First Level 0 slice: liminal rooms, fluorescent hum and the Being',
        'English and Russian languages',
      ],
    },
  },
] as const

export type LocalizedChangelogRelease = {
  version: string
  label: string
  highlights: string[]
}

export function localizedChangelog(lang: Lang): LocalizedChangelogRelease[] {
  return CHANGELOG.map((entry) => ({
    version: entry.version,
    label: `v${entry.version}`,
    highlights: entry.highlights[lang] ?? entry.highlights.en,
  }))
}
