import type { ChangelogRelease } from './changelog-model'

export const ARCHIVE_PAGE: readonly ChangelogRelease[] = [
  {
    version: '0.7.0',
    highlights: {
      ru: [
        'Новый уровень 2 «Царство труб»: пар, котлы, два пульта давления и собственный выход через шлюз',
        'На каждом этапе кампании появился выживший с подсказками по механике уровня',
        'В процедурных залах появились Гончая и Подменыш: Гончая идёт по громким шагам и теряет след присевшего игрока, Подменыш повторяет голос из темноты и исчезает, если подойти вплотную',
        'Найденная запись получила разряд батареи, шум ленты в звуке и помехи при погоне, ударе и низком заряде',
        'Старые сохранения сохраняют доступ к Пулрумс после вставки нового уровня в кампанию',
      ],
      en: [
        'New Level 2 Pipe Dreams: steam, boilers, two pressure controls and a gate to clear',
        'Every campaign stage now has a survivor with hints about its mechanics',
        'Generated halls now host the Hound and the Skin-Stealer: the Hound follows loud steps and loses a crouched target, the Skin-Stealer mimics your voice from the dark and vanishes when cornered',
        'Found footage adds battery drain, tape hiss and artifacts during chases, hits and low charge',
        'Existing saves keep Poolrooms unlocked after the new stage is inserted into the campaign',
      ],
    },
  },
  {
    version: '0.6.0',
    highlights: {
      ru: [
        'Новый забег на Уровне 0 начинается со склада в реальном мире: служебная дверь оказывается точкой noclip и проваливает в желтые комнаты',
        'Включен режим найденной записи: VHS-оверлей, таймкод, зерно и лёгкое покачивание камеры. Его можно отключить в настройках',
        'На Уровне 0 появились записи ASYNC, объявление и отметки M.E.G., кассета VHS, миндальная вода и выжившая Мара. Найденные тексты читаются в журнале',
        'Белая дверь в дальнем восточном крыле открывает альтернативный финал с возвращением в реальность. Она открывается после трёх записей ASYNC',
        'Миндальная вода на 30 секунд приглушает шаги. В процедурных залах иногда появляются бледные фигуры и улыбающиеся лица в темноте',
        'Существо больше не игнорирует игрока первые 45 секунд забега: защитное окно осталось только после отрыва от погони и первой поимки',
      ],
      en: [
        'A fresh Level 0 run starts in a real-world stockroom: the service door is the noclip point that drops you into the yellow rooms',
        'Found-footage mode adds a VHS overlay, timecode, grain and gentle handheld camera sway. Turn it off in Settings',
        'Level 0 now holds ASYNC field logs, an M.E.G. notice and signs, a VHS tape, almond water and survivor Mara. Found texts are readable in the journal',
        'The white door in the far east wing opens an alternate ending back to reality after all three ASYNC records are found',
        'Almond water softens footsteps for 30 seconds. Pale watchers and smiling faces now appear now and then in the generated halls',
        'The Being no longer ignores the player for the first 45 seconds of a run: the protection window now applies only after a chase and a first capture',
      ],
    },
  },
  {
    version: '0.5.18',
    highlights: {
      ru: [
        'Вентиляционный короб, проход и лестница убраны из стартовой комнаты',
        'Граффити больше не проходят сквозь стены и углы',
        'Далеко от ядра Существо снова находит игрока: события ускоряются, а HUD предупреждает о погоне',
        'Существо быстрее замечает бегущего рядом игрока, его шаги, дыхание и крик стали громче и страшнее',
      ],
      en: [
        'The ventilation box, crawl duct and ladder are gone from the start room',
        'Graffiti no longer cuts through walls or corners',
        'Far from the core the Being finds the player again: events speed up and the HUD warns about the hunt',
        'The Being notices a nearby runner faster, and its steps, breathing and shriek are louder and scarier',
      ],
    },
  },
  {
    version: '0.5.17',
    highlights: {
      ru: [
        'При наведении текст кнопок подтверждения в окнах снова читается: тёмные буквы на светлой заливке',
      ],
      en: [
        'Confirmation button text stays readable on hover: dark letters on the light fill',
      ],
    },
  },
  {
    version: '0.5.16',
    highlights: {
      ru: [
        'Служебная лестница в стартовой комнате ведёт в настоящий вентиляционный короб с узким проходом и выходом в комнату с креслом',
        'Из процедурных комнат убраны тупиковые лестницы, а случайные лужи и мокрые клетки исчезли из процедурных районов. Мокрое пятно осталось в стартовой комнате',
        'Надписи на стенах процедурных комнат прилегают к стене и больше не просвечивают сквозь неё',
      ],
      en: [
        'The service ladder in the start room now opens into a real ventilation duct with a narrow crawlway and an exit into the armchair room',
        'Removed dead-end stairs from generated rooms, and random puddles and wet cells from generated districts. The damp spot stays only in the start room',
        'Wall markings in generated rooms sit flush on the wall and no longer show through it',
      ],
    },
  },
]
