import type { ChangelogRelease } from './changelog-model'

export const ARCHIVE_PAGE: readonly ChangelogRelease[] = [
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
]
