import type { ChangelogRelease } from './changelog-model'

export const RECENT_CHANGELOG: readonly ChangelogRelease[] = [
  {
    version: '0.9.0',
    highlights: {
      ru: [
        'Подготовлены платформенные сборки для standalone-сайта, Яндекс Игр, VK и CrazyGames: общий PlatformAdapter, пауза по событиям SDK, язык площадки и сохранение прогресса в её хранилище. На площадках отключены облако Supabase и внешние ссылки',
        'Добавлены сборки с относительными путями для ZIP-хостинга, политика конфиденциальности, заметки для возрастной классификации и инструкция по платформенным сборкам',
        'Окно на складе перерисовано: ночной город с дождём, бликами на стекле и аккуратными жалюзи. Закрыт жёлтый просвет у служебной двери, вентиляционные решётки опущены под потолок, коробки стоят на полках, а офисные кресла развёрнуты к столам',
        'В настройках «Игра» появились подсказки навигации: «Полная», «Только цель» и «Без подсказок». Стрелка ведёт по проходимому маршруту с учётом стен',
        'HUD стал компактнее: цель в одну строку, подсказка под прицелом, общий слот субтитров и полупрозрачные карточки. Кнопка звука на сенсорном экране больше не выглядит выключенной',
        'Меню паузы показывает уровень, цель и время забега, а на коротких экранах помещается без прокрутки. В «Как играть» кнопка «Понятно» перенесена вправо и увеличена, сброс прогресса выделен в отдельный блок опасного действия',
        'Профили Balanced и High стали чётче, включено сглаживание, исправлено запекание мебели и прогрев шейдеров Уровня 0. Картонный гость получил процедурную модель и синтезированный голос, некоммерческая модель caveman cutout удалена',
        'Исправлены статусы ника при облачной синхронизации, загрузка и пустые состояния таблицы рекордов, звук при потере фокуса окна и слишком долгий чёрный переход после падения из склада',
      ],
      en: [
        'Platform builds for the standalone site, Yandex Games, VK and CrazyGames share one PlatformAdapter for SDK lifecycle pauses, platform language and storage saves. Supabase cloud and external links are disabled on platform targets',
        'Relative-path builds for ZIP hosting are available, along with a privacy policy, age-rating content notes and platform build documentation',
        'The stockroom window was redrawn with a rainy night city, glass reflections and cleaner blinds. A yellow sliver by the service door is sealed, ceiling vents hang under the slab, cartons sit inside the racks and office chairs face their desks',
        'Settings > Gameplay now has Navigation hints: Full, Objective only and No hints. The waypoint follows the walkable route around walls',
        'The HUD is tighter: a single-row objective, a hint under the reticle, one subtitle slot and translucent cards. The touch sound button no longer looks muted while sound is on',
        'Pause shows the level, objective and run time and fits short screens without scrolling. The How to play Got it button moved right and grew, and Reset progress became a dedicated danger block',
        'Balanced and High profiles render sharper, MSAA is enabled, furniture baking no longer corrupts geometry and Level 0 warms shaders before play. The cardboard greeter uses a procedural model and synthesized voice, and the non-commercial Caveman Cutout is removed',
        'Cloud nickname statuses, leaderboard loading and empty states, audio focus handling and the long black cut after the prologue fall were fixed',
      ],
    },
  },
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
]
