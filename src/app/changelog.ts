import type { Lang } from './i18n'

export type ChangelogRelease = {
  /** Semver without `v`, must match package.json and release tags. */
  version: string
  highlights: Record<Lang, string[]>
}

/** Newest first. Update on each release. */
export const CHANGELOG: readonly ChangelogRelease[] = [
  {
    version: '0.8.1',
    highlights: {
      ru: [
        'Загрузочный экран показывает стартовую комнату склада и переходит в первый кадр пролога без рывка: луп, модели и шейдеры готовятся до конца загрузки',
        'Склад и Уровень 0 получили текстурные CC BY пропсы: рабочее место, стеллажи, торговый автомат, папка M.E.G., станция ASYNC и кассета',
        'Карты плитки, стали и бетона этапов стали детальнее, а столы, кресла, мониторы и коробки офиса на Уровне 4 переведены на текстурные модели',
        'Модели кресел и картонного гостя сжаты без видимой потери качества, мобильные кадры загрузки стали легче, а установочный precache уменьшился',
        'Картонный гость вернулся на прежнюю модель, процедурные модели и детали этапов поправлены',
      ],
      en: [
        'The loading screen shows the stockroom start view and hands off to the first prologue frame without a jump: the loop, models and shaders are prepared before loading ends',
        'The stockroom and Level 0 now use textured CC BY props: workstation, shelving, vending kiosk, M.E.G. dossier, ASYNC station and VHS tape',
        'Stage tile, steel and concrete maps are sharper, and Level 4 office desks, chairs, monitors and crates use textured models',
        'Chair and cardboard greeter models are compressed with no visible quality loss, mobile loading frames are lighter, and the install precache is smaller',
        'The cardboard greeter is back on its original model, with procedural models and stage details cleaned up',
      ],
    },
  },
  {
    version: '0.8.0',
    highlights: {
      ru: [
        'Новый уровень 4 «Заброшенный офис»: три щитка включают свет, вентиляцию и служебный лифт, а белая дверь открывает возвращение в меню кампании',
        'Склад в начале Уровня 0 переработан: детальное рабочее место с CRT, клавиатурой и креслом, стеллажи, тумба под окном, окно с жалюзи, торговый автомат и папка M.E.G.; оболочка собрана процедурно, а ключевые предметы - из текстурных CC BY моделей',
        'Настройки разбиты на четыре вкладки: «Профиль», «Аудио», «Игра» и «Графика». На десктопе вкладки расположены слева, высота окна не меняется при переключении',
        'В «Профиле» появился сброс прогресса с подтверждением: очищает сохранения, рекорды и коллекцию, сохраняет настройки и возвращает следующий забег к прологу',
        'В «Игре» можно включить метки маршрута на полу из синего скотча; по умолчанию они выключены, а дверь из скотча остаётся частью сюжета',
        'Загрузочный экран сразу запускает анимированный луп из первой комнаты, а для отладки добавлен режим /?dev=1 с прыжками по уровням, телепортами и живыми метриками',
        'Загрузка стала легче: мобильные кадры экрана загрузки, фоновый прогрев PWA-кэша и сжатие моделей и текстур без видимой потери качества',
        'Столы, кресла, мониторы и коробки офиса на Уровне 4 переведены на текстурные CC BY модели, а карты плитки, стали и бетона на этапах стали детальнее',
      ],
      en: [
        'New Level 4 Abandoned Office: three breakers power the lights, ventilation and service lift, and a white door returns you to the campaign menu',
        'The Level 0 stockroom prologue was rebuilt with a detailed CRT workstation, keyboard and chair, shelving, a cabinet under the window, blinds, a vending kiosk and an M.E.G. dossier; the shell stays procedural while key props use textured CC BY models',
        'Settings are split into four tabs: Profile, Audio, Gameplay and Graphics. On desktop the tabs sit on the left and the dialog keeps a stable height when switching',
        'Profile now has Reset progress with confirmation: it clears saves, records and collection, keeps settings and starts the next run from the prologue again',
        'Gameplay includes an optional Floor route marks switch for the blue tape chevrons; they are off by default and the blue tape door stays part of the story',
        'The loading screen starts its animated first-room loop immediately, and /?dev=1 adds a developer panel with level jumps, teleports and live metrics',
        'Loading is lighter: mobile splash frames, deferred PWA cache warming and compressed models and textures with no visible quality loss',
        'Level 4 office desks, chairs, monitors and crates now use textured CC BY pack props, and stage tile, steel and concrete maps are sharper',
      ],
    },
  },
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
  {
    version: '0.5.15',
    highlights: {
      ru: [
        'Подпись «Уровень» в рекордах больше не переносится на две строки',
        'Убрана лишняя доска на полу Уровня 0: остались только мебель и предметы для прохождения',
      ],
      en: [
        'The Level label in Records no longer wraps onto two lines',
        'Removed the stray board on the Level 0 floor; only furniture and gameplay props remain',
      ],
    },
  },
  {
    version: '0.5.14',
    highlights: {
      ru: [
        'На низких экранах сообщения HUD больше не перекрывают прицел и органы управления',
        'При прокрутке меню и результатов видимый фокус остаётся внутри экрана',
        'При недоступном облаке кнопка настроек снова подсвечивается',
      ],
      en: [
        'On short screens, HUD messages no longer overlap the crosshair or touch controls',
        'Scrolling menus and results keep the visible focus inside the screen',
        'The Settings button highlights again when the cloud is unavailable',
      ],
    },
  },
  {
    version: '0.5.13',
    highlights: {
      ru: [
        'В меню можно сразу продолжить забег с контрольной точки. Перед заменой сохранения игра попросит подтверждение',
        'На телефоне у подсказок и субтитров теперь есть место между кнопками управления. В машинном отделении оставшееся время видно отдельно',
        'В рекордах можно посмотреть лучшее время на устройстве и повторить запрос, если таблица не загрузилась',
        'Буква M в нике больше не выключает звук. Если браузер запретит копирование, ссылку на забег можно скопировать вручную',
      ],
      en: [
        'Resume from your checkpoint right from the main menu. The game asks before replacing your save',
        'On phones, hints and captions now fit between the controls. The Engine Room has a separate countdown',
        'In Records, check your best time on this device or retry if the online leaderboard fails to load',
        'Typing M in your nickname no longer mutes the game. If your browser blocks copying, you can copy the run link manually',
      ],
    },
  },
  {
    version: '0.5.12',
    highlights: {
      ru: [
        'Если сеть недоступна, игра перестаёт повторять запросы к облаку после двух попыток и ждёт возвращения сети или кнопки «Синхронизировать»',
      ],
      en: [
        'When the network is unavailable, the game stops retrying cloud requests after two attempts and waits for the network to return or Sync now',
      ],
    },
  },
  {
    version: '0.5.11',
    highlights: {
      ru: [
        'Запуск уровня теперь начинается с первого нажатия: заставка загрузки больше не возвращает в меню',
      ],
      en: [
        'Starting a level now works on the first click: the loading splash no longer returns to the menu',
      ],
    },
  },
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
