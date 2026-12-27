# scripts/

Вспомогательные скрипты сборки ассетов и проверок. Все команды запускаются из корня репозитория.

## Сборка ассетов

| Скрипт | Что делает |
| --- | --- |
| `build-level0-surfaces.py` | WebP-карты стен, ковра и потолка из `artwork-src/level0/surfaces/` |
| `build-ktx2.py` | KTX2/Basis из WebP-карт для десктопа и мобильных |
| `optimize-models.py` | meshopt и WebP для моделей, пропсов и сценок в `public/` и `public/mobile/` |
| `build-backrooms-props.py` | извлечение пропсов из пака Sketchfab в `artwork-src/level0/props/` |
| `build-prop-textures.py` | детали выключателей, розеток и пятно ковра в `decals/` |
| `build-missing-poster.py`, `build-safety-poster.py`, `build-lore-print.py` | печатные материалы, атласы и плакат склада на двух языках |
| `build-setpieces.py` | подготовка сценок Level 0 |
| `build-mobile.py`, `build-mobile-models.sh` | мобильные варианты ассетов |
| `build-icons.mjs` | иконки PWA из SVG |
| `decode-ktx2.cjs` | разбор KTX2 для проверок |

## Проверки и съёмка

| Скрипт | Что делает |
| --- | --- |
| `check-platforms.mjs` | сборки площадок и правила модерации |
| `smoke.mjs` | headless-прогон меню и уровней |
| `hud-scenario.mjs`, `touch-scenario.mjs` | сценарии интерфейса и сенсора |
| `capture-splash.mjs`, `capture-store.mjs`, `capture-clips.mjs`, `capture-chair-shot.mjs` | превью, карточки и ролики |
| `capture-trailer.mjs`, `capture-yandex-mobile.mjs` | трейлер и мобильные скриншоты для площадок; запускать после `npm run build` |
| `release.mjs` | бамп версии и сверка первой записи changelog для скиллов релиза |
| `shrink-store-png.py` | сжатие PNG тяжелее 3 МБ в `docs/media/store/` под лимит загрузки площадок; вызывается из `capture-store.mjs` |
| `telegram-profile.mjs` | профиль бота Telegram |

## Связанные папки

- `tools/` - шаблон service worker и dev-инструменты (`mobile-baseline`, генераторы звуковых банков).
- `blender/` - исходные Blender-генераторы.
