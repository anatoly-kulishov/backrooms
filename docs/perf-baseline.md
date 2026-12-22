# Базовые замеры производительности 0.7.0

Снято в Chromium 159 (Playwright, macOS, ANGLE Metal), viewport 1440x900, профиль `high`, 6.5 секунды после старта, показания F3.

| Сцена | Frame avg | Frame p95 | Draw calls | Треугольники | Стриминг |
| --- | ---: | ---: | ---: | ---: | --- |
| Level 0, стартовая комната | 16.7 ms | 16.7 ms | 189 | 232 973 | build 0.6 ms, loaded 23 chunks / 20 furniture / 361 lamps |
| Level 4, стартовая комната | 16.7 ms | 16.7 ms | 56 | 15 593 | build 0.0 ms, loaded 7 props / 9 lamps |

Это ориентир для регрессий: менять цифры в таблице при осознанном изменении сцены. Кадры для визуальной сверки: `test-results/ui/0.7.0/level0-high.png` и `level4-office.png` (локально, вне Git).

## Замеры 0.9.1

Снято в Chromium 1255 (Playwright, macOS, ANGLE Metal), viewport 1440x900, профиль `high`, режим `?dev=1&explore=1&seed=42`, 2.5 секунды после входа в сцену. Проверка `npm run smoke:levels`: все шесть уровней стартуют и рендерятся без ошибок страницы, этапы доходят до `ready`.

| Сцена | Frame avg | Frame p95 | Draw calls | Треугольники | Примечание |
| --- | ---: | ---: | ---: | ---: | --- |
| Level 0, старт | 16.7 ms | 16.7 ms | 118 | 213 653 | 23 чанка, тени 0.9.1 |
| Freight Depot | 16.7 ms | 16.7 ms | 26 | 7 991 | этап готов, presence + shadows |
| Pipe Dreams | 16.7 ms | 16.7 ms | 24 | 23 791 | этап готов |
| Poolrooms | 16.8 ms | 16.8 ms | 27 | 14 217 | этап готов |
| Engine Room | 16.7 ms | 16.7 ms | 25 | 30 597 | этап готов |
| Level 4 Office | 16.7 ms | 16.7 ms | 28 | 11 379 | этап готов |

До входа в сцену (камера меню, 1440x900) Level 0 показывает 250 draw calls и 286 858 треугольников: это другая точка обзора, сравнивать её с таблицей 0.7.0 напрямую нельзя.

## Изменения 0.9.2

Фрейм-тайминги 0.9.1 остаются ориентиром: в 0.9.2 сцена не меняла бюджеты draw calls, а `npm run smoke:levels` снова подтверждает рендер всех шести уровней без ошибок страницы. Основное изменение - сжатие карт поверхностей Уровня 0 в KTX2/Basis и отказ от распаковки WebP в RGBA8 в видеопамяти.

| Карта | Desktop KTX2 | Mobile KTX2 | Формат |
| --- | ---: | ---: | --- |
| `backrooms-wall-diffuse` | 441 KiB | 69 KiB | ETC1S, sRGB |
| `backrooms-wall-normal` | 956 KiB | 30 KiB | UASTC + RDO + Zstd |
| `backrooms-wall-roughness` | 328 KiB | 55 KiB | ETC1S, R8 |
| `carpet011-color` | 217 KiB | 63 KiB | ETC1S, sRGB |
| `carpet011-normal` | 1 212 KiB | 277 KiB | UASTC + RDO + Zstd |
| `carpet011-roughness` | 132 KiB | 32 KiB | ETC1S, R8 |
| `backrooms-ceiling-tile-diffuse` | 164 KiB | 52 KiB | ETC1S, sRGB |
| `backrooms-ceiling-tile-normal` | 890 KiB | 230 KiB | UASTC + RDO + Zstd |
| `backrooms-ceiling-tile-roughness` | 127 KiB | 35 KiB | ETC1S, R8 |

В `?telemetry=1` теперь попадают Core Web Vitals (`window.__backroomsVitals`), счётчики потери и восстановления WebGL-контекста и ошибки `gl.getError()`. Ошибки WebGL читаются раз в пять секунд на телеметрии, а не каждый кадр. Полная проверка на реальных Android и iOS и замер FPS/VRAM на среднем устройстве остаются ручным релизным шагом.

## Воспроизводимая база 0.9.3

Команда `npm run perf:baseline` снимает задержку до первого управления, интервалы кадров по фиксированным камерам, запросы и байты для Уровня 0 и Freight Depot. Скрипт не меняет выбор ассетов и профиль рендера. Первый прогон 22.12.2026 на desktop Chromium: Уровень 0 - медиана «Играть → управление» 814.5 мс, 18.56 МБ, p95 16.7 мс; Freight Depot - 399.4 мс, 9.66 МБ, p95 16.7 мс. Протокол, таблица по эмуляции телефонов, схема CSV/JSON и ручная часть для физических устройств описаны в `docs/mobile-baseline.md`.
