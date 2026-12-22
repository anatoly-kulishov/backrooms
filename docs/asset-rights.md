# Реестр прав на ассеты

Срез 0.9.6. Документ фиксирует, что реально загружается в рантайме, откуда взято и какие решения по правам ещё открыты. Авторитетный список авторов и лицензий остаётся в [ASSETS.md](../ASSETS.md), экран Credits берёт данные из `src/app/credits.ts`. При замене или добавлении ассета обновляйте все три места.

## Закрыто

| Позиция | Что сделано |
|---|---|
| Мебель `armchair.glb`, `ladderback_chair.glb`, `sunk_chair.glb` | Файл `movie_chair.glb` переименован в `sunk_chair.glb` в `public/`, `public/mobile/`, `artwork-src/`, коде, тестах и скриптах. Исходные названия и ссылки Sketchfab остаются в `ASSETS.md`, `ATTRIBUTION-sketchfab.txt` и `public/mobile/CREDITS.txt` как требуется лицензией CC BY 4.0. Дизайн вдохновлён мебелью из фильма, решение: оставить как типовую мебель с кредитом |
| Экран Credits | Добавлен в меню и паузу (`#show-credits`, `#credits`). Показывает название, автора, лицензию, признак переработки и URL источника текстом, без внешних ссылок. Покрывает все CC BY, CC0 и библиотеки из `ASSETS.md` |
| Обои Yasu | Атрибуция в `public/artwork/level0/ATTRIBUTION-yasu-wallpaper.txt` и лицензия в `LICENSE-yasu-wallpaper.txt` совпадают с `ASSETS.md`: Wallpaper 04 от @mvyasu, CC BY 4.0 |
| Пакеты Oxygen3D, NightmareBunny, ZwiebelGames | CC BY 4.0, проп-модели склада и пролога, перечислены в Credits и `ATTRIBUTION-pack-props.txt` |

## Открыто

| Позиция | Файлы | Риск | Что нужно |
|---|---|---|---|
| Being `bacteria_lifeform.glb` | `public/artwork/level0/`, `src/level0/wing.ts` | Высокий: узнаваемый персонаж Kane Pixels, лицензия Sketchfab не покрывает дизайн | Решение автора: оставить с кредитом или заменить собственной моделью из `blender/` |
| M.E.G. и ASYNC в лоре и `worm_dossier.glb` | `src/level0/lore.ts`, `src/app/i18n.ts`, `src/shared/run-report.ts`, `public/artwork/level0/props/worm_dossier.glb` | Средний: названия организаций из Backrooms wiki | Решить, оставлять ли лор вики или переименовать организацию |
| `mirrored_stop.glb`, `field_case.glb` | `public/artwork/level0/`, `src/level0/models.ts` | Средний: пользовательский `level0_props.zip` без лицензии | Найти источник или заменить процедурными моделями |
| Название The Backrooms | `index.html`, карточки площадок | Средний | Проверка в USPTO, WIPO, EUIPO, ФИПС; запасное название Blue Tape Door тоже проверить |

## Проверка товарного знака

Дата проверки: не проводилась. Заполнить перед публикацией на площадках: база, запрос, класс, найденные совпадения, вывод.
