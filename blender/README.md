# blender/

Blender-генераторы исходных моделей. Запускаются headless через локальный `Blender.app`.

| Скрипт | Назначение | Команда |
| --- | --- | --- |
| `level0_furniture.py` + `furniture.sh` | стримящаяся мебель Level 0 | `npm run furniture` |
| `stage_props.py` + `stages.sh` | пропсы Freight Depot | `npm run stages` |
| `setpieces.py` + `setpieces.sh` | сборка сценок из исходников Poly Haven и Sketchfab | `sh blender/setpieces.sh` |
| `devices.py`, `device_textures.py` | приборы (радио, CRT, выключатели, розетки, VHS) | вручную, затем `python3 scripts/optimize-models.py --devices` |
| `story_props.py`, `story_print.py` | greeter, almond water и печатные материалы | вручную, затем `python3 scripts/optimize-models.py --story` |
| `wall_marks.py` | атлас настенных трафаретов | вручную |

Результат пишется в `artwork-src/level0/`. После генерации запустите нужный скрипт из `scripts/`, чтобы обновить `public/` и мобильные варианты.
