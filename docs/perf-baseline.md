# Базовые замеры производительности 0.7.0

Снято в Chromium 159 (Playwright, macOS, ANGLE Metal), viewport 1440x900, профиль `high`, 6.5 секунды после старта, показания F3.

| Сцена | Frame avg | Frame p95 | Draw calls | Треугольники | Стриминг |
| --- | ---: | ---: | ---: | ---: | --- |
| Level 0, стартовая комната | 16.7 ms | 16.7 ms | 189 | 232 973 | build 0.6 ms, loaded 23 chunks / 20 furniture / 361 lamps |
| Level 4, стартовая комната | 16.7 ms | 16.7 ms | 56 | 15 593 | build 0.0 ms, loaded 7 props / 9 lamps |

Это ориентир для регрессий: менять цифры в таблице при осознанном изменении сцены. Кадры для визуальной сверки: `test-results/ui/0.7.0/level0-high.png` и `level4-office.png` (локально, вне Git).
