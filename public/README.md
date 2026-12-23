# public/

Файлы, которые раздаются как есть и попадают в сборку с теми же URL.

```text
public/
  artwork/level0/surfaces/   карты поверхностей WebP и KTX2 (обои, ковёр, потолок)
  artwork/level0/models/     отдельные модели (кресла, STOP, окно, greeter, almond)
  artwork/level0/decals/     наклейки, атласы надписей, детали приборов
  artwork/level0/devices/    приборы и панели (радио, CRT, выключатели, розетки, VHS)
  artwork/level0/furniture/  стримящаяся мебель
  artwork/level0/props/      извлечённые пропсы сцены
  artwork/level0/setpieces/  авторские сценки Level 0
  artwork/level0/licenses/   тексты атрибуции и лицензий
  artwork/level1/models/     модели Freight Depot
  mobile/                    облегчённые варианты для телефонов, повторяют структуру artwork
  basis/                     транскодер Basis для KTX2
  icons/                     иконки PWA
  loading/                   превью и видео загрузки
```

Правила:

- Не переименовывать файлы без обновления `src/app/assets/asset-manifest.ts`, тестов и `docs/assets.md`.
- Мобильный вариант URL всегда равен `/mobile` плюс десктопный URL и перечислен в `src/app/assets/assets.ts`.
- Исходники ассетов лежат в `artwork-src/`, а не здесь. Генераторы описаны в `docs/assets.md`.
- После правки ассетов проверить `npm test` и `npm run build`.
