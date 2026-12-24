# Реестр прав на ассеты

Срез 0.9.14. Документ фиксирует, что реально загружается в рантайме, откуда взято и какие решения по правам ещё открыты. Авторитетный список авторов и лицензий остаётся в [ASSETS.md](assets.md), экран Credits берёт данные из `src/app/content/credits.ts`. При замене или добавлении ассета обновляйте все три места.

## Закрыто

| Позиция | Что сделано |
|---|---|
| Мебель `armchair.glb`, `ladderback_chair.glb`, `sunk_chair.glb` | Файл `movie_chair.glb` переименован в `sunk_chair.glb` в `public/`, `public/mobile/`, `artwork-src/`, коде, тестах и скриптах. Исходные названия и ссылки Sketchfab остаются в `docs/assets.md`, `ATTRIBUTION-sketchfab.txt` и `public/mobile/CREDITS.txt` как требуется лицензией CC BY 4.0. Дизайн вдохновлён мебелью из фильма, решение: оставить как типовую мебель с кредитом |
| Экран Credits | Добавлен в меню (`#show-credits`, `#credits`). Показывает название, автора, лицензию, признак переработки и URL источника текстом, без внешних ссылок. Покрывает все CC BY, CC0 и библиотеки из `docs/assets.md` |
| Обои Yasu | Атрибуция в `public/artwork/level0/licenses/ATTRIBUTION-yasu-wallpaper.txt` и лицензия в `LICENSE-yasu-wallpaper.txt` совпадают с `docs/assets.md`: Wallpaper 04 от @mvyasu, CC BY 4.0 |
| Пакеты Oxygen3D и NightmareBunny | CC BY 4.0, проп-модели склада и пролога, перечислены в Credits и `ATTRIBUTION-pack-props.txt` |
| Картонный гость, миндальная вода, радио, CRT, тумба пролога, розетки и выключатели | Геометрия и текстуры проекта. Под бутылкой стоит ящик `boxes.glb` от Oxygen3D (CC BY 4.0). Скрипты в `blender/` создают исходные GLB для новых моделей. Оптимизатор выпускает настольные и мобильные варианты по инструкции в [ASSETS.md](assets.md#level-0-project-props). |
| Надписи на моделях | Для гостя и бутылки скрипт использует Barlow Condensed и IBM Plex Mono (SIL OFL 1.1). Эти шрифты уже входят в интерфейс. Генератор приборов использует Aileron Regular 1.102 из Pillow 12.3.0 (CC0 1.0). GLB содержат растровые надписи. Авторы и ссылки на лицензии есть в [ASSETS.md](assets.md#fonts) и Credits. |
| Шрифты интерфейса | Сборка включает файлы WOFF2. `dist/THIRD-PARTY-FONTS.txt` содержит полные тексты лицензий и уведомления об авторских правах из обоих пакетов Fontsource. |
| Кассета VHS, настенные трафареты, печатные документы, плакат пролога и объявления о пропаже | Геометрия и печатная графика проекта. Для плаката и документов генераторы используют Barlow Condensed и IBM Plex Mono. В атласе трафаретов буквы нарисованы вручную. Объявления о пропаже используют фотографии Burst по свободной лицензии Burst, авторы и ссылки перечислены в [ASSETS.md](assets.md#level-0-prints). Исходники и мобильные варианты перечислены в [ASSETS.md](assets.md#level-0-prints). |
| Бесконечное окно, силуэт, VHS и трейлер | Окно и силуэт рисуются в рантайме на canvas, без внешних ассетов. Трейлер `docs/media/clips/trailer-16x9.mp4` и звуковая дорожка собраны скриптом `scripts/capture-trailer.mjs` из игры и существующих звуков проекта. Сторонние материалы не добавлены. |
| Фигуры и голова обеденного зала `dinner_{head,suit,knit,dress}.glb` | Три сидящие фигуры собраны из аватаров Microsoft Rocketbox (Male_Adult_03, Male_Adult_02, Female_Adult_02) и анимаций `sit_table`, голова в холодильнике вырезана из Male_Adult_03 с запечённым срезом шеи, всё под лицензией MIT. Переработка: поза запечена в один меш, текстуры уменьшены и переведены в WebP, геометрия сжата meshopt. Кредит есть в `src/app/content/credits.ts`, `docs/assets.md`, `ATTRIBUTION-rocketbox.txt` и `public/mobile/CREDITS.txt` |
| Сценки Уровня 0 (лестница к туннелю, куча мебели с CRT, химзащита с кейсом) | `Backrooms Movie : Hazmat` (Set Planer) и `Async Flight Case` (OmarVFX) - CC BY 4.0, упоминаются в `src/app/content/credits.ts`, `docs/assets.md`, `public/artwork/level0/setpieces/ATTRIBUTION.txt` и `public/mobile/CREDITS.txt`. Poly Haven - CC0 1.0. Неиспользуемые архивные варианты удалены, в `artwork-src/level0/setpieces/source/` остались только исходники выбранных моделей. |

## Открыто

| Позиция | Файлы | Риск | Что нужно |
|---|---|---|---|
| Being `bacteria_lifeform.glb` | `public/artwork/level0/`, `src/level0/world/wing.ts` | Высокий: узнаваемый персонаж Kane Pixels, лицензия Sketchfab не покрывает дизайн | Решение автора: оставить с кредитом или заменить собственной моделью из `blender/` |
| M.E.G. и ASYNC в лоре и `worm_dossier.glb` | `src/level0/render/lore.ts`, `src/app/content/i18n.ts`, `src/shared/run-report.ts`, `public/artwork/level0/props/worm_dossier.glb` | Средний: названия организаций из Backrooms wiki | Решить, оставлять ли лор вики или переименовать организацию |
| `mirrored_stop.glb`, `field_case.glb` | `public/artwork/level0/`, `src/level0/render/models.ts` | Средний: пользовательский `level0_props.zip` без лицензии | Найти источник или заменить процедурными моделями |
| Название The Backrooms | `index.html`, карточки площадок | Средний | Проверка в USPTO, WIPO, EUIPO, ФИПС; запасное название Blue Tape Door тоже проверить |

## Проверка товарного знака

Дата проверки: не проводилась. Заполнить перед публикацией на площадках: база, запрос, класс, найденные совпадения, вывод.
