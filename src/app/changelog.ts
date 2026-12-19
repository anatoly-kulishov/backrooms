import type { Lang } from './i18n'

export type ChangelogRelease = {
  /** Semver without `v`, must match package.json and release tags. */
  version: string
  highlights: Record<Lang, string[]>
}

/** Newest first. Update on each release. */
export const CHANGELOG: readonly ChangelogRelease[] = [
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
