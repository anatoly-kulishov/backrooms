import type { ChangelogRelease } from './changelog-model'

export const ARCHIVE_PAGE: readonly ChangelogRelease[] = [
  {
    version: '0.5.10',
    highlights: {
      ru: [
        'При проблемах с сетью в меню появляется подсказка «Локальный режим», а настройки подсвечиваются: игра и сохранение прогресса продолжают работать',
        'Исправлено зависание загрузки Уровня 0',
        'Убраны розетки на пустых стенах: они остались только рядом с техникой в стартовой комнате',
      ],
      en: [
        'When the network has problems, the menu shows a Local mode notice and Settings are highlighted, while the game and progress saving keep working',
        'Fixed Level 0 loading getting stuck',
        'Removed outlets from empty walls: they now stay only next to the devices in the starting room',
      ],
    },
  },
  {
    version: '0.5.9',
    highlights: {
      ru: [
        'Игра больше не зависит от доступности облака: если онлайн-рекорды не загружаются, запуск и игровой процесс идут как обычно, а прогресс сохраняется локально',
      ],
      en: [
        'The game no longer depends on cloud availability: if online records cannot load, startup and gameplay continue as usual, and progress is saved locally',
      ],
    },
  },
  {
    version: '0.5.8',
    highlights: {
      ru: [
        'Уровень 0 стал чище: убраны случайные предметы на полу, а мокрое пятно на ковре теперь выглядит естественнее',
        'Обновлены детали интерьера: розетки, выключатели, вентиляция и аккуратные паллеты с коробками на складе',
        'Профиль и рекорды: личная статистика, выделение лучших результатов, таблица рекордов из паузы и ежедневный забег с одинаковым лабиринтом для всех игроков',
      ],
      en: [
        'Level 0 is cleaner: random floor clutter is gone, and the damp carpet stain looks more natural',
        'Refreshed interior details: outlets, switches, ventilation and tidy pallet stacks on the warehouse level',
        'Profile and records: personal stats, highlighted top results, records from pause and a daily run with the same layout for every player',
      ],
    },
  },
  {
    version: '0.5.7',
    highlights: {
      ru: [
        'Рекорды и синхронизация прогресса через Supabase: анонимный профиль, облачные чекпоинты, коллекция и таблица лучших результатов по уровням',
        'На Уровне 1 Существо скрыто до запуска ворот, а после подачи питания внезапно появляется в невидимой точке с миганием света и резким звуком',
        'Атмосфера Poolrooms и Engine Room стала темнее: густой туман, приглушённый свет, пульсирующие светильники и красная аварийная подсветка во время таймера',
      ],
      en: [
        'Supabase records and progress sync: anonymous profile, cloud checkpoints, collection and a best-times board for every level',
        'On Level 1 the Being hides until the gate is powered, then appears unexpectedly out of sight with a light flicker and a sharp sound',
        'Poolrooms and Engine Room are darker: thicker fog, dimmer lights, pulsing fixtures and a red emergency pulse while the timer runs',
      ],
    },
  },
  {
    version: '0.5.6',
    highlights: {
      ru: [
        'Лор-проход: финалы уровней связаны переходами, Существо объяснено как следующее за игроком, Poolrooms получил обрывающуюся акустику, а Level 1 и Level 3 - парковочные колонны, указатели, лужи, шкафчики, кабели и сдвигающийся шкаф',
        'Кнопки действий на мобилке теперь с иконками: крупная кнопка с ладонью внизу справа, прыжок и присед над ней',
        'Обновлены подсказки загрузки и обучения: иконки в окне «Как играть» и текст про кнопку с ладонью',
        'Запуск забега показывает полноэкранную заставку с этапами загрузки, прогрессом, советами и кнопкой отмены',
        'Единый формат названий уровней: Уровень 0 · Лобби, Уровень 1 · Грузовой склад, Уровень 37 · Пулрумс, Уровень 3 · Машинное отделение',
        'Если уйти далеко от стартовых комнат, HUD показывает стрелку и расстояние до следующей цели, а Существо начинает искать игрока в процедурных комнатах',
        'Экран завершения забега переработан: отдельная сводка результатов, следующий уровень как главное действие, компактная сетка на мобильных и скромная ссылка на GitHub в футере',
        'Убраны повторяющиеся подписи в меню, подсказках и на экране результатов',
        'Уровень 1 «Грузовой склад» доработан: пошаговая цель и счётчик линий питания, подсказки у пультов с действием и предупреждением о занятых линиях',
        'Визуал склада: грузовой лифт с платформой, разметкой и маяком, аварийная подсветка при выключенном свете, плавное открытие ворот и отдельный постер уровня в меню',
        'На Уровне 1 охота Существа начинается после запуска ворот, чтобы загадка с питанием не срывалась в случайную погоню',
        'Уровни 37 и 3 получили свои постеры в меню, а диалог выбора уровня показывает описание, текущий статус и подсказку для закрытых уровней',
        'Добавлены вступительные подсказки для Пулрумс и Машинного отделения, а подсказка у активного пульта больше не обещает выключение',
        'Загрузка Уровней 1, 37 и 3 показывает постер выбранного уровня, подсказки на десктопе напоминают клавишу E, а таймер Уровня 3 подсвечивается в последние 15 секунд',
      ],
      en: [
        'Lore pass: level endings now lead into each other, the Being is explained as following you through exits, Poolrooms gained cut-off acoustics, and Levels 1 and 3 gained parking pillars, signs, puddles, lockers, cables and a shifting cabinet',
        'Mobile action buttons now use icons: a large hand button at the bottom right with jump and crouch above it',
        'Updated loading and onboarding hints: icons in the How to play dialog and copy that names the hand button',
        'Run start now shows a full-screen splash with load stages, progress, tips and a cancel button',
        'Unified level names: Level 0 · The Lobby, Level 1 · Freight Depot, Level 37 · Poolrooms, Level 3 · Engine Room',
        'Far from the starting rooms the HUD shows an arrow and distance to the next objective, and the Being starts searching the procedural rooms',
        'Redesigned run results: a dedicated summary panel, next level as the primary action, a compact mobile layout and a quieter GitHub credit in the footer',
        'Removed repeated labels across menus, hints and the results screen',
        'Improved Level 1 Freight Depot: step-by-step objective and power line counter, action hints at control panels and a clear warning when both lines are busy',
        'Warehouse visuals: freight lift platform, hazard markings and beacon, emergency glow when lights are off, smooth gate opening and a dedicated level poster in the menu',
        'On Level 1 the Being starts hunting after the gate is powered, so the power puzzle does not turn into an accidental chase',
        'Levels 37 and 3 now have their own menu posters, and the level picker shows a short description, current status and an unlock hint for locked levels',
        'Added opening hints for Poolrooms and Engine Room, and the active control hint no longer promises a switch-off action',
        'Loading screens for Levels 1, 37 and 3 show the selected level poster, desktop prompts include the E key, and the Level 3 timer highlights the final 15 seconds',
      ],
    },
  },
]
