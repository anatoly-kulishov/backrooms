# tools/

Инструменты разработчика и шаблоны, не входящие в рантайм.

| Файл | Назначение |
| --- | --- |
| `sw.js` | шаблон service worker, Vite подставляет precache и версию при сборке |
| `sound-bank.mjs`, `voice-bank.mjs` | генерация звуковых банков и реплик greeter |
| `nav-pilot.mts` | проверка навигации Recast на Freight Depot (`npm run pilot:nav`) |
| `mobile-baseline.mts` | воспроизводимый мобильный замер (`npm run perf:baseline`) |

Генераторы из `scripts/` описаны в `scripts/README.md`.
