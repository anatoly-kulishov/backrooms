# tests/

Тесты на `node:test`, запуск: `npm test`. Отдельные интеграционные проверки требуют собранного `dist/` и запускаются командами из `package.json` (`test:precache`, `smoke`, `check:platforms`).

- `architecture.test.ts` фиксирует граф зависимостей слоёв `src/` и отсутствие циклов.
- `*-assets.test.ts` проверяют структуру и бюджеты файлов в `public/` и `public/mobile/`.
- `gameplay.test.ts`, `level0-*.test.ts`, `survival.test.ts`, `world.test.ts` проверяют правила и генерацию.
- `app.test.ts` проверяет precache, changelog, локализацию, Telegram-профиль и настройки.
- `helpers/` содержит общие хелперы, `integration/` - проверки собранного service worker.

Правило: тест на найденный баг добавляется до исправления и остаётся в наборе.
