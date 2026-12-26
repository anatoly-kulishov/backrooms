---
name: backrooms-assets
description: >
  Аккуратно улучшает любые визуальные и звуковые ассеты Backrooms: 3D-модели, текстуры,
  сценки, печатные материалы, звуки, иконки, загрузочные кадры и UI-подачу, с пересборкой
  desktop/mobile и проверками. Use for «улучши всё в игре», «улучши модельки», «улучши
  текстуры/звук/интерфейс», Blender, GLB, assets, textures, audio, icons, splash or visual
  polish in this repo.
---

# Backrooms assets

Улучшай любой ассет или подачу в игре, сохраняя текущий стиль, поведение, производительность и
права. Одна итерация - один ограниченный ассет, группа или экран: сначала база и осмотр, потом
минимальная правка, потом проверка. При регрессе правку откатывай.

## Безопасный цикл

1. **Зафиксируй базу.** Посмотри `git status --short` и не трогай чужие незакоммиченные правки.
   Для визуала сохрани кадр «до» или текущие параметры, для звука и UI - текущие значения и
   поведение. Прогони `npm test` и `npx tsc --noEmit` до правок: если база уже красная, скажи
   об этом и не считай её своей поломкой.
2. **Найди источник истины и потребителей.** Найди ассет в таблице ниже, место загрузки в коде,
   лимиты, коллайдеры, тесты и лицензию (`docs/assets.md`, `src/app/content/credits.ts`,
   `public/mobile/CREDITS.txt`, `docs/asset-rights.md`).
3. **Выбери минимальную правку.** Улучшай один ассет или группу. Сохраняй художественный стиль,
   имена файлов, пути, API, формат сейвов и совместимость desktop/mobile/качества. Если правка
   меняет контракт (имя файла, формат, API, сейв), сначала предупреди и предложи безопасный путь.
   Новые зависимости и смена стиля - только по явной просьбе.
4. **Правь исходник.** Blender-скрипт, `artwork-src/`, генератор текста или печати, банк звука,
   CSS/компонент, исходник иконки. `public/` и `dist/` - собранные артефакты: их пересоздают
   команды из таблицы.
5. **Пересобери и проверь.** Точечные тесты -> `npm test` -> `npx tsc --noEmit`. Если менялись
   ассеты, пути или UI - `npm run build`, затем визуальная проверка в игре (`npm run dev` +
   браузер/Playwright). Ассеты смотри вблизи и на LOD, на desktop и mobile-профиле, если модель
   туда идёт. Звук слушай в игре: нет тишины, клиппинга, сбитых cue и рассинхрона с подписями.
   UI проверяй на ru/en, клавиатурой и touch, в светлой/тёмной теме, если она есть.
6. **Сравни «после» с «до».** Силуэт, масштаб, цвета, читаемость, FPS/бюджеты, консоль без новых
   ошибок и warning. Для тяжёлых изменений рендера или моделей дополнительно `npm run perf:gate`
   или `npm run smoke`, если менялись пути/экраны.
7. **Отчитайся коротко.** Что изменено, какие команды прошли, что проверено глазами/ушами, что
   осталось непроверенным. Коммит и push делай только по явной просьбе.

**Критерий готовности:** проверки зелёные, сравнение с базой не хуже, затронутые тесты,
лицензии и кредиты обновлены, diff минимальный и обратимый.

## Если просят «улучши всё»

Не переписывай всё сразу. Сначала проведи быструю инвентаризацию по таблице групп и выбери
1-3 самых заметных и безопасных улучшения: кривой силуэт, шов текстуры, тихий звук, обрезанный
текст, лишние треугольники. Для каждого пройди безопасный цикл отдельно. Сначала обратимые
мелкие правки, крупный редизайн и массовая замена ассетов - после согласования. Не смешивай в
одном diff разные группы ассетов и не рефактори код «заодно».

## Карта ассетов и команд

| Что | Исходник и правка | Пересборка и проверка |
| --- | --- | --- |
| Стримящаяся мебель (`chair`, `sofa`, `table`, `cabinet`, `dresser`, `crt`, `boxes`, `carton`) | `blender/level0_furniture.py`, `blender/furniture.sh` | `npm run furniture -- chair` или `npm run furniture`; затем `npm run mobile:models`. Тесты: `level0-quality.test.ts`, `level0.test.ts` |
| Приборы (`radio`, `crt`, `switch`, `outlet`, `vhs`) | `blender/devices.py`, `blender/device_textures.py` | `python3 scripts/optimize-models.py --devices` |
| Story props (`greeter`, `almond`) | `blender/story_props.py`, `blender/story_print.py` | `python3 scripts/optimize-models.py --story` |
| Сценки (`ladder`, `furniture_pile`, `hazmat`, `hazmat_case`) | `scripts/build-setpieces.py` (`PILE_ITEMS`, атлас, шаги gltf), геометрия в `blender/setpieces.py` | `python3 scripts/build-setpieces.py`, затем `python3 scripts/optimize-models.py --setpieces`. Тест: `set-pieces.test.ts` |
| Пропсы из паков | `scripts/build-backrooms-props.py`, исходники в `artwork-src/level0/props/` | `python3 scripts/build-backrooms-props.py && python3 scripts/optimize-models.py`. Тест: `pack-props.test.ts` |
| Внешние модели (`armchair`, `ladderback_chair`, `sunk_chair`, dinner figures) | исходник в `artwork-src/level0/`, `blender/dinner_figures.py` | `python3 scripts/optimize-models.py` (вся группа) или `--dinner` |
| Поверхности (стены, ковёр, потолок) | `scripts/build-level0-surfaces.py`, исходники в `artwork-src/level0/surfaces/` | скрипт, затем `python3 scripts/build-ktx2.py`. Тест: `surface-assets.test.ts` |
| Декали и печатные материалы | `scripts/build-prop-textures.py`, `build-lore-print.py`, `build-safety-poster.py`, `build-missing-poster.py`, `blender/wall_marks.py` | соответствующий генератор; мобильные копии через `python3 scripts/build-mobile.py`, если генератор сам их не пишет |
| Звуковые эффекты и эмбиент | `tools/sound-bank.mjs`, `src/app/audio/audio.ts`, `audio-bank.ts` | `node tools/sound-bank.mjs` (Node + FFmpeg libopus), затем `python3 scripts/build-mobile.py`. Тест: `mobile-assets.test.ts`, `atmosphere.test.ts` |
| Голос greeter | `tools/voice-bank.mjs`, `src/level0/render/standee.ts` | `npm run voices` (нужны `uvx edge-tts` и FFmpeg), затем `python3 scripts/build-mobile.py`. Подписи: `src/app/audio/sound-captions.ts` |
| Иконки PWA | `public/icons/favicon.svg`, `scripts/build-icons.mjs` | `npm run icons` |
| Загрузочные кадры и лупы | пресеты в `src/level0/main.ts`, `scripts/capture-splash.mjs` | `npm run build && npm run splash`, `npm run splash:loop`; мобильные через `python3 scripts/build-mobile.py` |
| UI, HUD, меню, настройки | `src/app/ui/*`, CSS, `src/app/content/i18n.ts`, `src/app/ui/comfort.ts` | `npm test`, `npm run build`, `npm run smoke`; сценарии `hud-scenario.mjs`, `touch-scenario.mjs` |
| Свет, материалы, шейдеры, туман, рендер | `src/engine/render/*`, `src/level0/render/*` | `npm test`, `npm run build`, `npm run smoke`, `npm run perf:gate`; смотри `tests/level0-budget.test.ts` |

Общий оптимизатор `python3 scripts/optimize-models.py` без флагов пересобирает все группы в
desktop и mobile. Blender ищется в `/Applications/Blender.app/Contents/MacOS/Blender`, другой
путь задаётся через `BLENDER=...`. Для генераторов с Pillow нужен Python 3 с Pillow.

## Контракты, которые легко сломать

- **Оси и пивот 3D:** метры, X - ширина, Y - вверх, Z - фронт (+Z), модель центрирована по
  footprint, база на Y = 0. В `level0_furniture.py` координаты передаются через `xyz()`.
- **Габариты стримящейся мебели:** `FURNITURE_HALF` и `FURNITURE_COLLIDERS` в
  `src/level0/world/procedural.ts`. Тесты требуют совпадения ширины и глубины с
  `FURNITURE_HALF * 2` в пределах 0.12 м, высоту 0.4..1.8 м. Меняешь footprint - обнови обе
  таблицы и тесты.
- **Сценки:** `src/level0/render/set-pieces.ts` задаёт позицию, поворот, масштаб и коллайдеры;
  `tests/set-pieces.test.ts` проверяет bounds и бюджет треугольников (`furniture_pile`: ширина
  2..2.6, глубина 1.5..2.1, 300..15000 треугольников).
- **Материалы мебели:** имена читает `src/level0/render/furniture.ts`. `screen` даёт свечение,
  семейства `wood|leather`, `fabric|velvet`, `cardboard|tape|paper`, `metal|brass` включают
  детализацию поверхности. Новый материал добавляй в `PALETTE` и при необходимости в
  `surfaceFamily`.
- **Бюджеты:** окно 9x9 клеток стримящейся мебели укладывается в 200 тыс. треугольников с учётом
  LOD; LOD строится автоматически (`FURNITURE_LOD_RATIO`). Для мобильных ассетов помни про
  отдельные файлы в `public/mobile/`, KTX2/Basis и лимиты из `docs/assets.md`.
- **Текстуры:** цвет в sRGB, normal и roughness в линейном пространстве; у атласов есть padding
  против мипмап-швов; после изменения WebP пересобери KTX2. Ручная правка `public/` не переживёт
  следующую сборку.
- **Звук:** cue-имена и тайминги лежат в `sounds.json`, `greeter.json`; подписи и настройки
  громкости завязаны на них. Тишина в cues, клиппинг и смена числа cue ломают тесты и UX.
- **Права:** новые или заменённые внешние ассеты фиксируй в `docs/assets.md`,
  `src/app/content/credits.ts`, `public/mobile/CREDITS.txt` и файлах
  `public/artwork/level0/licenses/`. Неподтверждённые лицензии из `docs/asset-rights.md` без
  решения автора не трогай.

## Подводные камни

- `blender/setpieces.sh` сам по себе ждёт JSON-job от `scripts/build-setpieces.py`; для
  пересборки сценок запускай именно `build-setpieces.py`.
- `scripts/optimize-models.py --setpieces` обновляет `public/`, исходники сценок лежат в
  `artwork-src/level0/setpieces/`.
- `tools/sound-bank.mjs --title` перезаписывает `title.ogg` экспериментальным синтезом; без
  явной просьбы оставляй внешний CC0 трек.
- `npm run splash` и `npm run shot:chair` требуют собранного `dist/` или запущенного dev-сервера
  на :5173; сверься с `scripts/capture-*.mjs`.
- Мебель в игре инстансится из `public/artwork/level0/furniture/*.glb`, мобильные копии лежат
  отдельно в `public/mobile/artwork/level0/furniture/` и сами не обновляются.
- Если модель выглядит правильно, но пересекается с другой мебелью из-за расстановки, правь
  `src/level0/world/procedural.ts` или `src/level0/render/generated-extras.ts`, а не геометрию.
- Скиллы-помощники для узких мест: `threejs-gltf-loading`, `threejs-materials-lighting`,
  `game-visuals`, `shader-programming`, `create-game-assets`, `audio-design`, `frontend-ui-engineering`,
  `performance-optimization`.
