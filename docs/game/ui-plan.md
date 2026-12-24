# План проверки интерфейса до 10/10

> Примеры с `level1` в этом плане относятся к прежним версиям. С 0.9.13 в игре остался только Уровень 0.

Начните с [аудита](ui-audit.md). В 0.5.13 уже есть раннее меню, продолжение с контрольной точки, подтверждение замены, диалоги и отдельные области HUD. В рекордах уже есть локальный результат и повтор запроса. Проверьте эти функции перед правкой. Меняйте только то, для чего получили воспроизводимый сбой.

Порядок работы от P0 к P2. Каждый номер ниже относится к одной проверке. После исправления повторите её на прежних данных. На границе этапа пройдите соседние сценарии ещё раз.

Храните результаты в `test-results/ui/<версия>/checks.md`. Для каждой строки запишите номер, устройство, язык, результат, путь к кадру и причину сбоя. Используйте статусы «пройдено», «сбой» и «не проверено».

## Подготовка

### 01. Проверить исходную версию

В корне репозитория выполните команды по порядку.

```sh
git status --short --branch
git log -1 --oneline
node --version
node -p "require('./package.json').version"
npm run
```

Прочитайте действующие `AGENTS.md`, [README](../../README.md), [инструкцию Telegram](../telegram.md) и [чек-лист релиза](../release/release-checklist.md). Сверьте текущие версии в `package.json`, `package-lock.json`, `index.html` и первой записи `src/app/content/changelog-latest.ts`. При расхождении проверьте незавершённые правки. Сохраните чужие изменения. Не запускайте сброс ветки.

- Меняйте разметку, стили, тексты и обработчики интерфейса. Не меняйте физику, баланс, генерацию, лор, правила кампании и облачный протокол.
- Не переносите импорт мира в меню. Сохраните `CORE_PUBLIC`, мобильные ассеты, PWA и Telegram.
- Добавляйте каждую строку интерфейса на RU и EN в `src/app/content/i18n.ts`. Разным действиям давайте разные названия.
- Не отключайте тесты и диагностику. Не добавляйте `@ts-ignore`, `eslint-disable` или заглушки в игру. Не выполняйте push, публикацию или создание MR.

### 02. Поднять изолированный стенд

После 01 используйте Node.js 22.23 или новее в ветке 22.x. В новой копии без зависимостей выполните `npm ci`. Для исторического сравнения откройте отдельное дерево командой `git worktree add --detach ../backrooms-ui-before c8a9b24`. Повторите установку в нём. Не переносите туда `.env.local`.

Запускайте по одному серверу на свободном порту. Команда ниже включает облачный интерфейс с фиктивными параметрами. Заблокируйте внешние запросы в шаге 03.

```sh
VITE_SUPABASE_URL=https://audit-local.supabase.co VITE_SUPABASE_ANON_KEY=audit-example npm run dev -- --port 5189 --strictPort
```

Сверьте `#version` с шагом 01. Если версия старая, перезапустите свой процесс Vite. При занятом порте смените порт в команде и адресе шага 03. Не завершайте чужой процесс.

### 03. Снять исходные кадры через Playwright MCP

После 02 откройте пустую вкладку через `browser_navigate` с URL `about:blank`. В `browser_run_code_unsafe` передайте код ниже в поле `code`. Он создаёт отдельный контекст для каждого прогона. Помещайте действия из следующих шагов внутрь `try` перед `return`. Задавайте маршруты и `addInitScript` до `goto`.

```js
async page => {
  const width = 844, height = 390, touch = true, lang = 'ru'
  const origin = 'http://127.0.0.1:5189'
  const ctx = await page.context().browser().newContext({
    viewport: { width, height }, hasTouch: touch, isMobile: touch,
    locale: lang === 'ru' ? 'ru-RU' : 'en-US', reducedMotion: 'no-preference'
  })
  const p = await ctx.newPage()
  const urls = [], errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.route('**/*', route => {
    const url = new URL(route.request().url())
    urls.push(url.pathname)
    return url.origin === origin ? route.continue() : route.abort()
  })
  const press = selector => touch ? p.tap(selector) : p.click(selector)
  try {
    await p.goto(origin + '/?telemetry=1', { waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#play:enabled')
    await p.evaluate(() => document.fonts.ready)
    const version = (await p.innerText('#version')).trim()
    const shot = state => p.screenshot({
      path: `test-results/ui/${version}/${width}x${height}-${lang}-${state}.png`
    })
    await shot('first')
    if (await p.isVisible('#controls-onboard-ok')) await press('#controls-onboard-ok')
    await shot('menu')
    const early = urls.filter(x => /level0\/main|three|rapier|\.glb|\.ogg|\.mp3|loop\.(mp4|webm)/i.test(x))
    return { version, early, errors }
  } finally { await ctx.close() }
}
```

Проверьте, где сервер MCP сохранил файлы. Если он ограничивает каталог вывода, укажите разрешённый абсолютный путь к `test-results/ui` этой копии. Для сравнения двух состояний одной версии добавьте к имени `-before` и `-after`. Сохраняйте исходный кадр до первого изменения. При пустом кадре дождитесь нужного селектора и двух кадров отрисовки.

| Режим | Размеры в CSS px | Что повторить на RU и EN |
| --- | --- | --- |
| Мышь и клавиатура | 1440×900, 1280×720, 1024×768 | Все окна, запуск, пауза, результаты и ошибки |
| Масштаб | 1440×900 при 125% и 200% в браузере | Доступность текста, фокуса и последней кнопки. Эквивалент 125% в MCP задают 1152×720 и `deviceScaleFactor: 1.25` |
| Сенсорный портрет | 320×640, 390×844, 768×1024 | Меню, окна, загрузка, поворот и возврат |
| Сенсорный альбомный | 568×320, 667×375, 844×390, 1024×768 | Полный маршрут, HUD, удержание стика, касания, результат и прокрутка |

## P0. Запуск и сохранение

| Шаг и условие | Действие | Приёмка и возврат при сбое |
| --- | --- | --- |
| 04. Новый профиль из 03 | Откройте настройки, уровни и рекорды. Закройте каждое окно через Escape. Повторно вычислите `early`. | Меню доступно сразу. Список `early` пуст. При запросе мира проверьте `prepare` в `src/start.ts` и цепочку статических импортов. Отдельно учитывайте фоновый precache шага 23. |
| 05. Успешный 04 | Нажмите `#play` один раз. Снимите `loading` и `hud`. Дождитесь `main[hidden]` с `state: 'attached'`. | Уровень начинает игру без второго нажатия. В `performance.getEntriesByType('mark')` метка `backrooms:start-intent` предшествует `backrooms:mode-import` и `backrooms:first-play-frame`. При сбое проверьте `launch`, `prepare` и `requestStart` в `src/level0/main.ts`. |
| 06. Игра из 05 | Нажмите Escape или `[data-action=pause]`. Снимите `pause`. Нажмите `#play`, снова поставьте паузу и выберите `#leave`. | Возврат в игру сохраняет положение. Меню предлагает продолжение. При сбое проверьте `setMenuMode` в `src/app/ui/menu.ts` и `titleChoice` в `src/app/campaign/run-choice.ts`. |

После 06 повторите 04 и 05 с заблокированным облаком на телефоне. Не считайте стартом появление одной заставки.

### 07. Проверить защиту сохранения

После 06 создайте новый тестовый профиль. В основном меню Vite выполните следующий код. Он меняет только тестовое сохранение.

```js
await p.evaluate(async () => {
  const { rememberCampaignProgress } = await import('/src/app/campaign/campaign.ts')
  rememberCampaignProgress({ levelId: 'level0', seed: 281, version: 1, elapsed: 23, checkpoint: 'stop' })
})
const saved = () => p.evaluate(async () =>
  (await import('/src/app/campaign/campaign.ts')).readCampaignProgress('level0'))
```

Нажмите `#new-run`. Снимите `replace`. Фокус должен стоять на `#replace-cancel`. Нажмите Enter. Повторите с Escape, затем с `#daily-run`.

После каждой отмены проверьте `await saved()`. Карта 281, точка `stop` и время 23 должны сохраниться. При изменении вернитесь к `chooseRun` в `src/start.ts`.

### 08. Различить ссылку и продолжение

В контексте 07 откройте `/?level=level0&seed=987`. Нажмите `#play` и отмените замену. Выберите `#continue-run`. Дождитесь игрового кадра. Дважды повторите паузу, выход в меню и продолжение. Проверьте карту 281 и неубывающее время.

После выхода в меню выберите `#new-run`. Дождитесь перезагрузки с новой картой. Нажмите `#play`, затем `#replace-confirm`. Дождитесь старта и проверьте новую карту.

При расхождении сравните `campaignSelection`, `selectCampaignRun` в `src/app/campaign/campaign.ts` и `chooseRun`. Повторите 07.

### 08а. Получить сохранения после открытия ссылки

После 08 откройте `/?level=level1` в профиле без прогресса. До синхронизации второй уровень закрыт. В коде шага 03 добавьте функцию до `goto`.

```js
const sync = () => p.evaluate(async () => {
  const path = '/src/app/campaign/campaign.ts'
  const entry = performance.getEntriesByType('resource').find(item => new URL(item.name).pathname === path)
  const campaign = await import(entry?.name ?? path)
  campaign.mergeCampaignState({ unlocked: 1, progress: {
    level0: { levelId: 'level0', seed: 312, version: 1, checkpoint: 'spawn', elapsed: 52 },
    level1: { levelId: 'level1', seed: 714, version: 1, checkpoint: 'spawn', elapsed: 65 }
  } })
})
```

1. После появления меню вызовите `await sync()`. Сверьте фон, текущий уровень и предложение продолжить карту 714. Нажмите `#play`. В адресе должны быть `level=level1`, `seed=714` и `resume=1`.

   На паузе сверьте обе карты через `readCampaignProgress`. Время на карте 714 должно быть не меньше 65 секунд. На карте 312 должно остаться 52 секунды.
2. Создайте новый профиль с тем же адресом. До `goto` задержите импорт через `await p.route('**/src/level0/main.ts*', async r => { await p.waitForTimeout(3000); await r.continue() })`. Нажмите `#play`. Дождитесь `#loading-cancel` и вызовите `await sync()`.

   После подготовки проверьте меню с пояснением и обе исходные точки. Игра не должна начать другой забег поверх них.
3. Повторите второй случай по адресу `/`. При том же уровне новое сохранение во время загрузки тоже требует остановки старта. Снимите `late-sync`. При перезаписи проверьте обработчик `backrooms:campaign` и переход из `prepare` к `requestStart` в `src/start.ts`. Повторите 07 и 08.

### 09. Отменить загрузку и восстановиться после ошибки

Используйте три новых профиля из 03. Для первого задержите запрос `**/src/level0/main.ts*` на 4 секунды через `p.route`. Снимите `loading`. Сверьте `#loading-bar[aria-valuenow]` с `#loading-percent`. Нажмите `#loading-cancel`. После ответа сервера меню должно оставаться активным, фокус должен вернуться к `#play`.

Для второго профиля прервите тот же запрос через `route.abort()`. Для третьего добавьте перед `goto` следующее.

```js
await p.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    return type === 'webgl2' ? null : original.call(this, type, ...args)
  }
})
```

Снимите `import-error` и `webgl-error`. Ожидайте пояснение в `#error` рядом с повтором или перезагрузкой. Снимите блокировку и повторите 05 в чистом профиле. Если игра сама стартует после отмены, проверьте `cancelLaunch` и `updateLaunch` в `src/start.ts`. Повторите 07 и 08 перед переходом к P1.

## P1. Доступ к действиям и состояниям

Пути модулей без каталога ниже относятся к `src/app/ui/`. Для каждого окна используйте `await shot('имя')` до и после исправления.

### 10. Измерить доступную область

В шаге 03 после открытия каждого экрана выполните код ниже через `p.evaluate`. Повторите после смены языка и ориентации.

```js
const layout = await p.evaluate(() => {
  const root = document.querySelector('dialog[open], #loading:not([hidden])') || document.body
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'
  const all = selector => [...root.querySelectorAll(selector)].filter(visible)
  const name = el => el.id || el.dataset.action || el.className || el.tagName
  const clipped = [root, ...all('main, .actions, .dialog-head, .settings-grid, .leaderboard-pick, #level-list, #leaderboard-entries, #run-summary')]
    .filter(el => el.scrollWidth > el.clientWidth + 1).map(name)
  const small = all('button, summary, a[href], select, input:not([type=checkbox]), label:has(input[type=checkbox])')
    .filter(el => {
      const r = el.getBoundingClientRect()
      return r.width < 44 || r.height < 44
    }).map(name)
  const items = all('#objective, #hint, #notice, #caption, #threat-caption, #sound-caption, #aim, #stick, [data-action], #next-level, #play, #run-summary, #loading-progress, .wordmark')
  const overlaps = items.flatMap((a, i) => items.slice(i + 1).flatMap(b => {
    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect()
    return x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top
      ? [[name(a), name(b)]] : []
  }))
  return { clipped, small, overlaps }
})
```

Ожидайте пустые `clipped` и `overlaps`. Для `small` проверьте реальную область нажатия с учётом связанного `label`. На сенсорном экране требуйте минимум 44×44 CSS px.

При ошибке меняйте сетку или отступ в `style.css` либо `hud.css`. Не скрывайте проблему через `overflow: hidden`. Проверьте крайние элементы после прокрутки. Повторите 10.

### 11. Проверить диалоги

Начните с меню шага 04. Откройте каждое окно сначала мышью, затем через Tab и Enter. Проверьте `document.activeElement.closest('dialog')?.id` после полного цикла Tab и Shift+Tab. Нажмите Escape. Фокус должен вернуться к исходной кнопке. Повторите на сенсорном экране с крестиком.

| Кнопка | Окно и кадр | Что проверить |
| --- | --- | --- |
| `#settings-toggle` | `#settings-panel`, `settings` | Фокус на закрытии. Доступны последний параметр и его описание |
| `#show-levels` | `#levels`, `levels` | Текущий уровень отмечен. Закрытые уровни недоступны. После прохождения видны новый уровень и находки |
| `#show-controls` | `#controls-onboard`, `controls` | Клавиши на компьютере, жесты на телефоне. Видно закрытие при прокрутке |
| `#show-settings` в меню | `#settings-panel`, `settings` | Видна в меню и на паузе, скрыта в итогах. После закрытия фокус возвращается на кнопку меню |
| `#version` | `#changelog`, `news` | Версия из 01 первая и единственная с отметкой нового. Старые записи доступны |
| `#show-leaderboard` | `#leaderboard`, `records` | Фокус на выборе уровня. Доступны варианты и повтор |
| `#show-journal` на паузе | `#journal`, `journal` | До первой подсказки есть пояснение. После подсказки есть запись и время |

При выходе фокуса проверьте `showDialog` и `bindDialogs` в `dialogs.ts`. При неверном содержимом проверьте соответствующий модуль `campaign-view.ts`, `onboarding.ts`, `changelog-ui.ts`, `cloud-view.ts` или `run-view.ts`. Повторите 10 и 11.

### 12. Проверить настройки до загрузки и на паузе

После 11 введите `m` в `#player-name`. Проверьте, что `#sound-toggle` сохранил состояние. Смените громкость, громкости эффектов, голоса и музыки, моно-звук, размер субтитров, чувствительность, поле зрения, инверсию обзора, бинды, покачивание камеры, цвет прицела, вступление, практику, маршрутные метки и графику. Перезагрузите страницу. Сверьте значения с выбором; при конфликте биндов проверьте обмен клавишами, а `Esc`, `F3` и `M` не должны назначаться.

После старта смените графику на паузе. Проверьте `#quality-hint` и доступность `#quality-reload`. Включите режим практики и убедитесь, что Существо спит, бейдж виден, а рекорды и контрольные точки не меняются. При сбое проверьте `settings-ui.ts`, `sound-preferences.ts`, `comfort.ts`, `keybindings.ts` и `syncQuality` в `src/start.ts`. Повторите 05.

### 13. Разделить сбой сети, пустую таблицу и загрузку

После 12 заблокируйте облако как в 03. Откройте рекорды. Снимите `records-offline`. Нажмите `#leaderboard-retry`. Проверьте повтор, локальный результат или пояснение о первом прохождении.

Закройте рекорды. Откройте настройки через `#network-badge`.

При выключенном облаке повторите запуск без переменных Supabase в чистой копии. Кнопки повторного подключения там быть не должно.

Для проверки ответов без обращения к серверу добавьте маршрут после общего запрета из 03 и до навигации.

```js
let request = 0
await p.route('https://audit-local.supabase.co/**', async route => {
  const path = new URL(route.request().url()).pathname
  let json = []
  if (path.endsWith('/signup')) {
    json = { access_token: 'test', refresh_token: 'test', expires_in: 3600, user: { id: 'abcd' } }
  }
  if (path.endsWith('/backrooms_leaderboard_entries')) {
    const first = request++ === 0
    await new Promise(resolve => setTimeout(resolve, first ? 1800 : 300))
    if (!first) json = [{ player_id: 'abcd', display_name: 'A'.repeat(24),
      seed: 4294967295, elapsed: 74.33, badges: ['runner', 'observer', 'explorer', 'unseen'] }]
  }
  await route.fulfill({ status: 200, json, headers: { 'Access-Control-Allow-Origin': '*' } })
})
```

Откройте рекорды. Снимите `records-loading` до ответа. После ответа снимите `records-empty`. Откройте окно повторно для `records-entry`. Время должно быть `01:14,33` на RU и `01:14.33` на EN.

В свежем контексте смените уровень до первого ответа. Запоздалый ответ не должен заменить выбранную таблицу. При сбое вернитесь к `load` и `renderEntries` в `cloud-view.ts`. Повторите 10 на ширине 320.

### 14. Проверить поворот и управление

После 05 начните новый забег на 390×844. Снимите `rotate`. Нажмите Tab. Проверьте фокус на `#rotate-back`. Выполните `await p.setViewportSize({ width: 844, height: 390 })`. Дождитесь игры без второго касания.

Поверните устройство обратно во время игры. Ожидайте паузу и явное продолжение после возврата в альбомный режим.

На реальном телефоне проверьте одной рукой доступность паузы, звука, применения предмета, прыжка и приседания по очереди. Отдельно двигайтесь и осматривайтесь двумя пальцами. Уберите оба пальца. Стик должен вернуться в центр. При сбое проверьте `askLandscape`, `bindLandscapeResume` в `menu.ts` и `touchControls` в `touch.ts`. Повторите 06 и 10.

### 15. Нагрузить HUD одновременными сообщениями

После 14 сохраните кадр реальной игры. Для проверки границ откройте отдельный тестовый профиль из 03. Выполните код в меню Vite. После него запустите 10 и снимите `hud-stress`.

```js
await p.evaluate(async () => {
  const app = name => {
    const path = '/src/app/ui/' + name + '.ts'
    const entry = performance.getEntriesByType('resource').find(item => new URL(item.name).pathname === path)
    return import(entry?.name ?? path)
  }
  const { renderRunHUD } = await app('run-view')
  const { t } = await app('i18n')
  const show = (id, text) => {
    const el = document.getElementById(id)
    el.hidden = false
    if (text) el.textContent = text
  }
  document.querySelector('main').hidden = true
  if (matchMedia('(pointer:coarse)').matches) show('touch-controls')
  show('aim')
  renderRunHUD({ levelId: 'level3', phase: 'explore', signals: [], stage: { active: ['pump'], seconds: 8 } })
  show('objective-waypoint')
  show('waypoint-distance', '102 m')
  show('waypoint-label', t('objectiveExit'))
  show('hint', t('stageLevel1FreeGate'))
  show('caption', t('intro'))
  show('notice', t('guideVoice'))
  show('threat-caption', t('soundAlert'))
  show('sound-caption', t('soundRadio'))
})
```

Сценарий искусственно совмещает длинные строки разных уровней. Сверьте границы кадра и прицел. Измените `seconds` на 16 и 15. Срочность должна меняться только на пороге. При пропаже текста проверьте `renderRunHUD` в `run-view.ts` и размеры `.hud-feedback` в `hud.css`. Повторите 10 на всех альбомных размерах.

### 16. Проверить победу и поражение

После 15 откройте чистый профиль. Используйте этот тестовый кадр для вёрстки. Запустите второй раз с `'over'` вместо `'complete'`.

```js
await p.evaluate(async mode => {
  const app = name => {
    const path = '/src/app/ui/' + name + '.ts'
    const entry = performance.getEntriesByType('resource').find(item => new URL(item.name).pathname === path)
    return import(entry?.name ?? path)
  }
  const { renderRunResult } = await app('run-view')
  const { setMenuMode } = await app('menu')
  const { unlockNextLevel } = await app('campaign')
  unlockNextLevel('level0')
  renderRunResult({ version: 1, levelId: 'level0', difficulty: 'normal',
    outcome: mode === 'complete' ? 'escaped' : 'caught', elapsed: 657, distance: 200,
    rooms: 64, events: 3, chases: 3, escapes: 1, anomalies: 6, captures: 2,
    badges: ['explorer', 'runner', 'observer'], signals: ['voice', 'screen', 'stop'],
    seed: 4294967295, log: [] }, false)
  setMenuMode(mode)
}, 'complete')
```

На кадре `complete` фокус должен быть на `#next-level`. На `over` ожидайте `#play`. Проверьте время, лучший результат, сигналы, награды и прокрутку до `#leave`. При пересечении со сводкой проверьте `.actions` и `#run-summary` в `style.css`. Повторите 10.

Для приёмки отдельно пройдите уровни по [README](../README.md#campaign) и дождитесь поражения в игре. Проверьте выход с последнего уровня без несуществующего перехода.

### 17. Проверить копирование и отчёт

На результате 16 нажмите `#share-result`. Сверьте карту и уровень ссылки с результатом. Повторите после `await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))`. Ожидайте выделяемую ссылку в `#share-status input`. Снимите `copy-error`.

На экране результата дождитесь `p.waitForEvent('download')` одновременно с нажатием `#export-report`. Проверьте уровень и карту в JSON. При сбое проверьте `bindRunView` и `onExportReport` в `run-view.ts`. Повторите 08 с полученной ссылкой.

### 18. Проверить доступность без мыши

После 11 повторите клавиатурой 05, 06, 07, 09 и 17. Сохраните `await p.locator('body').ariaSnapshot()` для каждого окна. Проверьте фокус на тёмных и светлых кнопках. Для переключателей проверьте Space, для ползунков и списков стрелки. Фокус должен оставаться видимым при прокрутке.

На macOS включите VoiceOver через Command+F5. В Safari пройдите тот же маршрут. Запишите фактическую речь для названия диалога, выбранного языка, значения громкости, загрузки, ошибки и цели. Проверьте, что таймер не прерывает речь каждую секунду.

На телефоне повторите через VoiceOver или TalkBack. Если озвучка пропускает действие, проверьте подписи и живые области в `index.html`. Если ломается порядок, вернитесь к 11. Снимок дерева доступности не подтверждает работу диктора.

### 19. Проверить движение и мерцание

Повторите 09 с `reducedMotion: 'reduce'` в новом контексте 03. Затем запустите обычный контекст с включённым `#flashes-toggle`. На третьей секунде загрузки проверьте `document.querySelector('video.loading-loop').paused` и `document.getAnimations()`. В обоих случаях заставка должна оставаться статичной. При ограничении движения проверьте отсутствие пульсации руки и движения зерна.

В игре отдельно переключите `#captions-toggle` в паузе и `#sway-toggle` в настройках. Сравните предупреждение об угрозе, подпись звука при выключенной громкости и плавность камеры. Не обещайте полного отсутствия игровых вспышек. При сбое проверьте `renderSplash` в `src/start.ts`, `comfort.ts`, `sound-caption-view.ts` и правила движения в обоих CSS. Повторите 15 и 18.

## P2. Читаемость и целостность

### 20. Измерить контраст и типографику

Используйте кадры 10, 15 и 16. Для каждой надписи сохраните `getComputedStyle(el)` с цветом, кеглем, весом и высотой строки. Проверьте кириллицу через Rendered Fonts в DevTools.

Для фактурного фона временно задайте надписи `-webkit-text-fill-color: transparent` в DevTools. Снимите тот же кадр с подложкой. Верните свойство. Измерьте пипеткой фон под буквами в самых светлых и тёмных точках.

Для каждого канала RGB разделите значение на 255. Пусть результат равен `c`. При `c <= 0.04045` используйте `c / 12.92`. Иначе используйте `((c + 0.055) / 1.055) ** 2.4`. Вычислите яркость `L = 0.2126*R + 0.7152*G + 0.0722*B` для линейных каналов. Запишите наименьшее отношение `(Lсвет + 0.05) / (Lтёмн + 0.05)`.

Требуйте 4,5:1 для обычного текста. Для текста от 24 px или жирного от 18,67 px требуйте 3:1. У значимых иконок, границ и индикатора фокуса проверьте 3:1 к соседнему цвету. При сбое меняйте цвет или непрозрачность подложки в `style.css` и `hud.css`. Повторите 10 и 20. Не округляйте результат до порога.

### 21. Проверить язык и назначение действий

После 20 нажмите `[data-lang=en]`, затем `[data-lang=ru]`. Сверьте `document.documentElement.lang`, `aria-pressed`, названия кнопок и единицы времени. Откройте все окна шага 11 заново. Повторите переключение на паузе и результате.

Перезагрузите страницу. Язык должен сохраниться. Уровень, карта, настройки и прогресс должны остаться прежними.

Сопоставьте надписи со следующими действиями. Продолжение возвращает к сохранению, новая игра меняет карту, повтор оставляет прежнюю карту. Проверьте названия предыдущих уровней по порядку 0, 1, 37, 3. При двусмысленности исправьте обе строки в `i18n.ts` или выбор ключа в `menu.ts` и `campaign-view.ts`. Повторите 08 и 13.

### 22. Сравнить экраны

После 21 поставьте рядом меню, загрузку, паузу, диалоги и оба результата одинакового размера. Сверьте расположение заголовка, акцентный цвет, отступы, фокус и закрытие. Оставьте одно выделенное действие для текущего состояния. В информационном окне достаточно заметного закрытия. Сохраните вид на коридор и свободный центр HUD.

Покажите каждый кадр на пять секунд человеку, который не видел правок. Попросите назвать состояние и первое действие. Запишите ответ без подсказок.

При ошибке меняйте один параметр за раз в `style.css`. Повторите 20 и 22 на обеих локалях. Без такой проверки отметьте оценку иерархии как предварительную.

## Приёмка и выпуск

### 23. Проверить PWA и Telegram

После 22 выполните `VITE_SUPABASE_URL= npm run test:precache`. Затем выполните `npm run preview -- --port 4189 --strictPort`. Откройте адрес preview в чистом профиле с поддержкой service worker. Для проверки офлайна не используйте маршруты MCP из 03.

Дождитесь `navigator.serviceWorker.ready`. Перезагрузите страницу и проверьте `navigator.serviceWorker.controller`. Включите Offline в DevTools. Перезагрузите и повторите 05 и 06.

При сбое найдите отсутствующий URL в Network. Проверьте `vite.config.ts`, `CORE_PUBLIC` и `tests/integration/precache.test.ts`. Не исключайте файл из проверки.

На сервере 02 откройте `/?tg=1&quality=low&telemetry=1`. Проверьте раннее меню по 04. Сверьте время `backrooms:shell-menu-ready` с целью 2200 мс из [TELEGRAM.md](../telegram.md). Сравните загруженные мобильные ресурсы с `assets.ts`. Не смешивайте измерения клиента Telegram и браузера.

На доступном тестовом HTTPS-стенде с той же версией повторите 05, 09, 11 и 14 в Telegram iOS и Android. Снимите `tg-safe-area` в обеих ориентациях. Сравните прямоугольники кнопок с `--telegram-inset-top`, `-right`, `-bottom`, `-left` и реальным вырезом экрана. Проверьте сворачивание и Back. Сначала должно закрываться окно, затем пауза.

При сбое проверьте `layout` в `telegram.ts` и стили безопасных отступов. Без клиента запишите «не проверено». Не публикуйте стенд самостоятельно.

### 24. Прогнать тесты и проверить изменения

После 23 выполните команды из корня проекта. При ненулевом коде выхода остановитесь на первом сбое. Исправьте его причину и повторите проверку с начала.

```sh
node --import tsx --test tests/app.test.ts tests/campaign.test.ts tests/cloud.test.ts
npm test
npm run build
npm run test:precache
git diff --check
git status --short --branch
```

Проверяйте `npm run ts/check` и `npm run lint` только при наличии соответствующих скриптов в шаге 01. Здесь `npm run build` включает `tsc --noEmit`. Запишите число успешных и пропущенных тестов. При новом воспроизводимом сбое добавьте тест по образцу ближайшего файла в `tests/`. Для визуального дефекта приложите кадр и замер.

### 25. Выставить оценки

После 24 сверьте журнал с таблицей. Для 10/10 нужны все перечисленные проверки без открытых дефектов. Непроверенный пункт не засчитывайте. Не повышайте балл за намерение исправить ошибку. Для каждого балла ниже 10 укажите конкретный сбой или недостающее подтверждение.

| Категория | Шаги | Условие 10/10 |
| --- | --- | --- |
| Визуальная целостность | 03, 10, 20, 22 | Все парные кадры согласованы по типографике, цвету и расположению действий. Нет случайных перекрытий и обрезки |
| Иерархия | 05-09, 16, 22 | Для каждого кадра наблюдатель верно определил состояние и действие за пять секунд |
| Типографика | 10, 15, 20, 21 | Все измерения контраста выше порога или равны ему. При 125% и 200% текст и значения полностью доступны |
| Навигация | 05-12, включая 08а, 14, 16-18, 23 | Мышь, клавиатура и касания приводят к одной точке. Отмена сохраняет карту. Фокус и Back возвращают на ожидаемый экран |
| Состояния | 04-09, 12, 13, 15-17, 23 | Подтверждены загрузка, отмена, ошибка, восстановление, пустой ответ, локальный режим, настоящая победа и поражение |
| Мобильный интерфейс | 03, 10, 14-16, 23 | Нет пересечений и целей меньше 44×44. На реальных устройствах проверены обе ориентации, вырезы и управление одной рукой |
| Доступность | 09-12, 15, 18-20 | Весь маршрут доступен с клавиатуры. Системный диктор сообщает состояния. Контраст, подписи и ограничение движения проверены |
| RU и EN | 03, 07-13, 16, 17, 21 | В каждой локали действия однозначны, подписи и речь соответствуют языку, строки и числа помещаются |

### 26. Зафиксировать результат

После 25 обновите [аудит](ui-audit.md) фактическими результатами и ограничениями. Повторный аудит сам по себе не требует новой версии. Для отдельного согласованного выпуска обновите версию один раз в четырёх файлах шага 01. Добавьте в `src/app/content/changelog-latest.ts` только изменения, заметные игрокам, на обоих языках. Перезапустите Vite. Повторите 03, 11 и 24.

Просмотрите `git diff` и новые файлы. При разрешённом коммите добавьте только согласованные изменения. Проверьте `git diff --cached --check` и `git diff --cached --stat`. После коммита повторите `git status --short --branch` и `git log -1 --oneline`. Не включайте в коммит тестовые профили, локальные конфигурации и временные кадры.
