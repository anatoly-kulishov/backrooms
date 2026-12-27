import type { ChangelogRelease } from './changelog-model'

export const RECENT_CHANGELOG: readonly ChangelogRelease[] = [
  {
    version: '0.9.20',
    highlights: {
      ru: [
        'В 0.9.20 геймплей не менялся: выпуск добавляет dev-страницу «Подиум моделей» для осмотра GLB-ассетов без запуска уровня. Запуск через npm run podium, в списке есть поиск и мобильный вариант, справа габариты, треугольники, меши, материалы и текстуры, вид с каркасом, границами, сеткой, тенями и вращением, а также подбор transform и параметров материалов с копированием JSON',
      ],
      en: [
        '0.9.20 does not change gameplay: the release adds the dev page "Model podium" for inspecting GLB assets without starting a level. Launch it with npm run podium; the list has search and a mobile variant, while the panel shows dimensions, triangles, meshes, materials and textures, view toggles for wireframe, bounds, grid, shadows and rotation, and transform and material tuning with JSON copy',
      ],
    },
  },
  {
    version: '0.9.19',
    highlights: {
      ru: [
        'Лестница в вентшахте теперь деревянная, как на референсе: две тёмные деревянные направляющие и десять слегка неровных перекладин, без металла, ступенек и стяжек. Модель собрана заново, деревянная текстура процедурная',
        'Анимация и звук шагов переработаны у всех существ: гончая переставляет лапы диагональными парами с покачиванием корпуса, Существо шагает в такт пройденному пути с креном на опорную ногу, ходьба пары в химзащите идёт от реальной дистанции с работой стоп. Шаги гончей и Существа получили новые синтезированные звуки, на металле гончая звенит когтями, у Существа добавились скрип ковра и низкий вес',
        'Гончая в вентшахте теперь поднимается и спускается по лестнице, ловит на полу и на ступенях и не кусает сквозь пол, а верхний туннель стал длиннее: 3,1 м вместо 1,93 м',
        'Главное меню на вертикальном телефоне показывает дверной проём верхней полосой с отдельным вертикальным лупом и компактной раскладкой кнопок, а мобильный луп заглавного экрана стал чётче',
      ],
      en: [
        'The ventilation shaft ladder is now wooden, matching the reference: two dark wooden side rails and ten slightly uneven rungs, with no metal, steps or braces. The model is rebuilt from scratch with a procedural wood texture',
        'Footstep animation and sound are reworked for every creature: the hound moves its legs in diagonal pairs with a body sway, the Being steps in time with the distance travelled and leans onto the support leg, and the hazmat pair walks from real distance driven with foot bones. Hounds and the Being get new synthesized footsteps, the hound clicks its claws on metal, and the Being adds carpet creak and low weight',
        'The vent shaft hound now climbs and descends the ladder, catches the player on the floor and on the rungs without biting through the floor, and the upper tunnel is longer: 3.1 m instead of 1.93 m',
        'The main menu on a portrait phone shows the doorway as a top band with a dedicated portrait loop and a compact button layout, and the mobile title loop looks sharper',
      ],
    },
  },
  {
    version: '0.9.18',
    highlights: {
      ru: [
        'Куча мебели в стартовой комнате пересобрана ближе к фильму: тёплые деревянные комоды с наклонённым ЭЛТ-телевизором, два светлых дивана и стул слева, шкаф с креслом справа и кресло, стул и столик на полу. Первая комната стала вдвое шире, свет и атмосфера Уровня 0 теплее и ближе к референсам, а заставка, лупы загрузки и мобильные версии пересняты под новый зал',
        'Люк вентшахты теперь небольшой проём высоко в обоях без металлической рамы, решётки и таблички, а внутри те же обои, ковёр и потолочная плитка, что в низком коридоре. Лестница уже и стоит по центру под люком, её верх доходит до нижнего края проёма, подъём и спуск плавные, без скачков камеры. Такие же поднятые шахты с люком, лестницей и низким проходом теперь изредка встречаются в сгенерированных залах',
        'Ходоки Faceling и Smiler в сгенерированных залах используют тёмные клоны химзащиты, а сырой Подменыш и процедурный тёмный силуэт из редких появлений удалены; случайные ходоки и Гончая появляются реже и не в соседних клетках. Существо больше не застревает у стартовой кучи, слышит шаги за мебелью в погоне, ловит бегущего игрока касанием и замахивается на стоящего; в «Выживании» давление разгоняет его быстрее прямого спринта, а засады ставятся ближе',
        'В Настройки > Игра добавлены ползунок «Тряска камеры» от 0 до 100% и переключатель «Присед по нажатию», а подписи клавиш следуют активной раскладке. Нажатия использования и прыжка буферизуются на 0.15 секунды, поэтому короткое нажатие перед приземлением не теряется. Съеденная в «Выживании» миндальная вода возвращается через 90 секунд, а давление продолжает усиливать Существо без прежнего потолка',
        'Сохранения кампании получили резервную копию предыдущего файла и не перезаписываются более новой схемой, в звуке появился лимитер, а пост-обработка и теневые карты стали экономнее. Загрузочные stills пересжаты, чтобы precache укладывался в 2 МБ',
      ],
      en: [
        'The entry-room furniture pile is rebuilt closer to the film: warm wooden chests under a tilted CRT television, two pale sofas and a chair on the left, a cabinet with a chair on the right, and an armchair, chair and small table on the floor. The first room is now twice as wide, Level 0 light and atmosphere are warmer and closer to the references, and the loading still, loops and mobile versions were recaptured for the new hall',
        'The ventilation hatch is now a small opening high in the wallpaper with no metal frame, grille or placard, and its interior reuses the same wallpaper, carpet and ceiling tiles as the low crawl corridor. The ladder is narrower and centred under the hatch, its top ends at the sill, and climbing and descending are smooth with no camera jumps. The same raised shafts with a hatch, ladder and low passage now recur occasionally in generated halls',
        'Faceling and Smiler watchers in generated halls use dark-tinted hazmat clones, while the raw Skin-Stealer and the procedural dark silhouette from rare sightings are removed; ambient watchers and Hounds spawn less often and never in neighbouring cells. The Being no longer gets stuck at the entry pile, hears footsteps behind furniture during a chase, catches a running player on contact and winds up a dodgeable strike for a still player; in Survival, pressure pushes it past straight-sprint speed and ambushes place it closer',
        'Settings > Gameplay gained a Camera shake slider from 0 to 100% and a Toggle crouch switch, and key labels follow the active keyboard layout. Use and Jump presses buffer for 0.15 seconds so a short press before landing is not lost. Almond water taken in Survival regrows after 90 seconds, while pressure keeps sharpening the Being past the old plateau',
        'Campaign saves keep a backup of the previous file and are never overwritten by a newer schema, audio gained a limiter, and post-processing and shadow maps do less work. Loading stills are recompressed so the precache stays under 2 MB',
      ],
    },
  },
  {
    version: '0.9.17',
    highlights: {
      ru: [
        'Куча мебели в стартовой комнате пересобрана ближе к фильму: тёплые деревянные комоды сложены друг на друге с наклонённым ЭЛТ-телевизором наверху, слева стоят друг на друге два светлых дивана и стул, справа шкаф с креслом наверху, а на полу перед кучей стоят кресло, стул и столик. Крашеные стул и шкаф перекрашены в тёплое дерево, экран CRT совпадает с новым положением телевизора. Первая комната стала вдвое шире: соседняя фиксированная комната объединена с ней общим залом без стены, а свет и выключатели работают на обе половины. Свет и атмосфера Уровня 0 стали ближе к референсам: теплее и ярче жёлтые стены и потолочные плиты, меньше туман и виньетка, сильнее и дальше светят лампы, а тон плёнки сдвинут в тёплый жёлтый. Заставка, лупы загрузки и мобильные версии пересняты под новую комнату',
        'Ходоки в сгенерированных залах (Faceling и Smiler) теперь используют клоны модели химзащиты с тёмной тонировкой и общей геометрией вместо процедурных силуэтов, а Гончая осталась процедурной. Сырой тёмный Подменыш и процедурный тёмный силуэт из редких появлений удалены, а случайные Faceling, Smiler и Гончая появляются реже и не ставятся в соседних клетках',
        'Существо лучше ходит по маршрутам и не застревает: поиск пути идёт по кратчайшему маршруту, затянувшаяся погоня переходит к прислушиванию вместо бега в стену, а свежий поиск не сбрасывается случайным шумом. У стартовой кучи мебели оно больше не застревает, не дёргается и не даёт водить себя по кругу: Существо уже проходит между кучей и стенами, идёт по более частой сетке, в погоне слышит шаги за мебелью и ловит бегущего игрока касанием, а стоящего или медленного бьёт с замахом, который можно уклониться. Маршрут обходит кучу и ящики, не режется по диагонали через стену, а ящики радио и CRT сдвинуты к южной стене, чтобы остался проход. Дальние проверки зрения и слуха обновляются реже, ближние остаются покадровыми. В «Выживании» давление разгоняет Существо выше скорости прямого спринта, а засада ставит его ближе, поэтому бег по прямой больше не спасает от погони',
        'Поднятый низкий проход вентшахты теперь ведёт через проём в северную комнату и спускается по второй лестнице; обе лестницы рисуются одним инстансным мешем, а зона безопасности гончей учитывает выход. Такие же поднятые шахты с люком, лестницей и низким проходом теперь изредка повторяются в сгенерированных залах: клетки шахты и выхода остаются без мебели и препятствий, стена проёма вырезается под физику, а вход и выход работают так же, как у стартовой шахты',
        'Люк вентшахты оформлен как на референсе: небольшой проём высоко в стене с обоями, без металлической рамы, облицовки, жалюзийной решётки и таблички; над проёмом остаётся стена. Проём стал меньше и светлее: нижний край на 1,58 м, высота 1,15 м, ширина 1,0 м, а внутри те же обои, ковёр и потолочная плитка, что в низком коридоре, слегка приглушённые, чтобы проём читался как ниша. Лестница стала уже и ниже и стоит по центру под проёмом, как на референсе: её верх доходит ровно до нижнего края люка и не перекрывает вход. При подъёме игрок плавно приседает под низкий потолок и переходит в проём без скачков камеры, спуск такой же плавный; подъём по лестнице и шаги в шахте звучат металлом, а выход на площадку поднимает пыль и мягко звучит без тряски камеры. Таймер гончей в верхнем туннеле теперь идёт с момента выхода на площадку, как в нижнем низком проходе, а не с подъёма по лестнице; свист Существа по-прежнему ускоряет вызов',
        'В Настройки > Игра добавлен ползунок «Тряска камеры» от 0 до 100%: он управляет силой тряски при приземлениях и других импульсах, по умолчанию стоит 100%, а при включённом уменьшении движения 0%. Звук и пыль остаются даже при нуле',
        'Авто-качество учитывает число ядер: 4 ядра и меньше дают Minimal на телефонах и в Telegram и Low на десктопе, а при неизвестном объёме памяти выбирается Balanced. Один кадр дольше 50 мс сразу снижает разрешение, на минимальном профиле отключаются тени и convolution-отражения звука, а упрощение мебели идёт в фоне после первого кадра',
        'Дальний CRT больше не создаёт отдельный PointLight, контекст WebGL прогревается после восстановления, в Telegram учитывается плавающая шапка на весь экран, а на touch-устройствах обновлены компактный HUD выживания, шапка камеры и раскладка загрузки и результатов',
      ],
      en: [
        'The entry-room furniture pile is rebuilt closer to the film: warm wooden chests are stacked with a tilted CRT television on top, two light sofas and a chair are piled on the left, a cabinet with a chair stands behind-right, and an armchair, a wooden chair and a small table sit on the floor in front. The painted chair and cabinet are warmed to match the wooden set, and the CRT screen overlay follows the new television position. The first room is now twice as wide: the fixed neighbouring room joins it as one open hall, and the lamps and wall switches cover both halves. Level 0 light and atmosphere now sit closer to the references: warmer and brighter yellow walls and ceiling tiles, lighter fog and vignette, stronger and longer-reaching lamps, and a warmer film tint. The loading still, loops and mobile versions were recaptured for the new room',
        'Hall watchers (Facelings and Smilers) now clone the hazmat model with a dark tint and shared geometry instead of procedural silhouettes, while Hounds stay procedural. The raw dark Skin-Stealer and the procedural dark silhouette from rare sightings are removed, and ambient Facelings, Smilers and Hounds spawn less often and never in neighbouring cells',
        'The Being routes better and recovers from stalls: pathfinding takes the shortest route, a stalled chase switches to listening instead of pushing walls, and a fresh search is not reset by stray noise. At the entry furniture pile it no longer gets stuck, twitches or gets led in circles: the Being now fits between the pile and walls, routes on a finer grid, hears footsteps behind furniture during a chase and catches a running player on contact, while a still or slow player still gets a telegraphed strike that can be dodged. Routes go around the pile and crates instead of cutting through walls diagonally, and the radio and CRT crates moved toward the south wall to keep a passage open. Distant sight and hearing checks update less often while close contact stays per-frame. In Survival, pressure pushes the Being past straight-sprint speed and ambushes place it closer, so running in a straight line no longer escapes a chase',
        'The raised ventilation passage now crosses an opening into the north room and descends by a second ladder; both ladders draw as one instanced mesh, and the hound safe zone covers the exit. The same raised shafts with a hatch, ladder and low passage now recur occasionally in generated halls: shaft and exit cells stay clear of furniture and obstacles, the hatch wall is carved for physics, and both ladders behave like the starting shaft',
        'The wall hatch matches the reference: a smaller opening high in a wallpapered wall, with no metal frame, liner, louvered grille or hazard placard and wallpaper above the opening. The hatch is smaller and lighter: its bottom edge is at 1.58 m, the crawl is 1.15 m high and 1.0 m wide, and the inside reuses the same wallpaper, carpet and ceiling tiles as the low crawl corridor, slightly shaded so the hatch still reads as a recess. The ladder is narrower and shorter and stands centred under the hatch as in the reference: its top ends exactly at the sill and does not cover the opening. Climbing ducks smoothly under the low roof and slides into the opening without camera jumps, and descending is just as smooth; ladder rungs and vent footsteps still sound metallic, and stepping onto the landing raises dust with a soft sound and no camera jolt. The hound timer in the upper tunnel now starts on reaching the landing, like in a lower low passage, instead of during the ladder climb; the Being whistle still summons it faster',
        'Settings > Gameplay gained a Camera shake slider from 0 to 100%: it scales landing jolts and other impact trauma, defaults to 100% and drops to 0% with reduced motion. Sound and dust still play at zero',
        'Auto quality now considers CPU cores: 4 or fewer cores pick Minimal on phones and Telegram and Low on desktop, while unknown memory picks Balanced. A single frame longer than 50 ms drops resolution immediately, the minimal profile disables shadows and audio convolution reflections, and furniture simplification runs in the background after the first frame',
        'Distant CRTs no longer create a separate PointLight, the WebGL context warms up after restore, Telegram accounts for the floating fullscreen header, and touch devices get an updated compact Survival HUD, camcorder header, loading layout and results layout',
      ],
    },
  },
  {
    version: '0.9.16',
    highlights: {
      ru: [
        'В «Выживании» появились запас миндальной воды до 3 бутылок и приманка на G: бутылка уводит Существо на 22 секунды, а полный инвентарь не мешает подобрать следующую. Присед без движения скрывает от Существа и позволяет задержать дыхание на 7 секунд, но шумный вдох выдаёт игрока',
        'Забег меняется со временем: на 60, 180, 360 и 600 секундах тускнеют лампы и густеет туман, а за 2 минуты, 5 минут и 15 посещённых комнат дают бейджи «Выживший», «Ветеран» и «Странник». Верхний блок HUD стал компактным',
        'В залах появились пыль в свете, редкие дальние силуэты и меловые засечки на стенах, а первые забеги подсказывают про низкие проходы, дыхание и миндаль',
        'Добавлены три записи с последствиями: диктофон отвлекает Существо звуком, служебная записка ASYNC привлекает его к игроку, директива M.E.G. делает шаги тише на 20 секунд. Тексты записей и облачные отчёты обновлены',
        'Вентшахта теперь поднятый низкий проход с лестницей и без ступенек, как в референсе. Существо не пытается залезть в шахту, а гончая вызывается там так же, как в низких проходах',
        'Godot-порт синхронизирует прогресс и рекорды с облаком через анонимную сессию, локальную очередь и кнопку Sync now. Восстановление записей, сигналов, радио, CRT и таймера не повторяет старые исходы; исправлены бутылки, приманки, подсчёт комнат, клавиша Drop, подписи записей, Touch Drop, мел, звук распада, маркеры записок, схема lore и автоповторы облака',
      ],
      en: [
        'Survival now stores up to 3 bottles of almond water and adds a G decoy: a thrown bottle pulls the Being away for 22 seconds, and a full inventory does not block picking up the next one. Standing still while crouched hides the player and holds breath for 7 seconds, but a loud gasp gives you away',
        'Runs change over time: at 60, 180, 360 and 600 seconds the lamps dim and fog thickens, while 2 minutes, 5 minutes and 15 visited rooms award Survivor, Veteran and Wanderer badges. The top HUD block is compact again',
        'Halls gained dust in the light, rare distant silhouettes and chalk tally marks on walls, and first runs explain low passages, breath holding and almond water',
        'Three records with outcomes are in: a voice recorder distracts the Being with sound, an ASYNC memo draws it to the player, and an M.E.G. directive keeps footsteps quiet for 20 seconds. Lore texts and cloud reports are updated',
        'The ventilation shaft is now a raised low passage with a ladder and no steps, matching the reference. The Being no longer tries to climb into the shaft, and the hound is summoned there like in low passages',
        'The Godot port syncs progress and records through anonymous cloud sessions, a local queue and Sync now. Restoring records, signals, radio, CRT and the timer no longer repeats outcomes; bottles, decoys, room counting, the Drop key, lore labels, Touch Drop, chalk, dissolve sound, note markers, the lore diagram and cloud retries are fixed',
      ],
    },
  },
  {
    version: '0.9.15',
    highlights: {
      ru: [
        'Убраны подлаги в стартовой локации и при ходьбе по Уровню 0: залы рядом со стартом, мебель, гости, устройства и звук загружаются под экраном загрузки, текстуры и стартовый вид прогреваются в GPU до игры, а новые чанки достраиваются только в свободные кадры. Генерация больше не запускается на ходу',
        'Слабые устройства получили профиль «Минимальная»: 640x360-960x540, меньше источников света, без постобработки, normal-карт, теней и env map, радиус стриминга меньше. На телефонах и устройствах с низкой памятью включаются облегчённые мобильные текстуры и модели',
        'Авто-качество теперь снижается по p95 кадра за 2-3 секунды: High, Balanced, Low и Minimal, а на нижнем профиле дополнительно уменьшает разрешение без перезагрузки. На touch-устройствах старт идёт с Low, на слабых флагах устройства с Minimal',
        'В настройках графики появился переключатель «Показывать FPS»: во время игры он показывает FPS, среднее и максимальное время кадра, профиль, масштаб разрешения и число вызовов отрисовки',
        'Убрана устаревшая настройка «Метки маршрута на полу»: в «Выживании» нет прохождения и основного пути, а синяя дверь из скотча осталась частью сцены',
        'Reduce flashing и prefers-reduced-motion работают и на минимальном профиле: без мерцаний, зерна плёнки и прокрутки VHS',
      ],
      en: [
        'Removed stutters in the starting area and while walking Level 0: halls around the spawn, furniture, greeters, devices and audio now load under the loading screen, textures and the spawn view are uploaded to the GPU before play, and new chunks build only on spare frames. Generation no longer runs mid-walk',
        'Weak devices gained a Minimal profile: 640x360 to 960x540, fewer lights, no post chain, normal maps, shadows or env map, and a smaller streaming radius. Phones and low-memory devices load compact mobile textures and models',
        'Auto quality now steps down on the p95 frame budget within 2-3 seconds across High, Balanced, Low and Minimal, and the lowest profile also lowers resolution without reloading. Touch devices start on Low, and low-memory devices start on Minimal',
        'Graphics settings gained a Show FPS toggle: during play it shows FPS, average and worst frame time, profile, resolution scale and draw calls',
        'Removed the outdated Floor route marks setting: Survival has no walkthrough or main route, while the blue tape door stays part of the scene',
        'Reduce flashing and prefers-reduced-motion work on the minimal profile too: no flashes, film grain or VHS roll',
      ],
    },
  },
  {
    version: '0.9.14',
    highlights: {
      ru: [
        'Восемь именованных комнат (полюса, STOP, кресло, люк, хаб, вентшахта, лавка и ужин) переставляются по авторским ячейкам при смене seed, а столовая в крыле пересобрана: стол с посудой, настоящие стулья из GLB, готовые сидящие фигуры Microsoft Rocketbox (MIT) и холодильник с полками',
        'Голова в холодильнике заменена реалистичной моделью из аватара Rocketbox: шея обрезана и запечена с тёмным срезом, фигуры и голова получили desktop и mobile GLB, кредиты и лицензии в документации',
        'Лестница вентшахты теперь спускает обратно с верхней площадки, синие двери из скотча в сгенерированных залах работают и в «Выживании», а авторская дверь по-прежнему уводит в случайный зал',
        'Камера наблюдения ASYNC больше не висит в воздухе: корпус, объектив и красный светодиод собраны на головке штатива и соединены с его ногами',
        'У игры появился официальный подзаголовок Endless Survival: он показывает публичный режим выживания и отличает игру от других проектов по Backrooms, а в меню под названием выводится строка «Бесконечное выживание»',
        'Атмосфера Уровня 0 стала теснее и ближе к лору: плотнее и ближе туман, раньше темнеют дальние комнаты, уже двери и коридоры, больше тоннелей, низких проходов, балок и перегородок, меньше и холоднее свет, сильнее мерцание ламп; в узких местах усиливаются виньетка, поджатие обзора, низкий гул, давление и сердцебиение',
      ],
      en: [
        'The eight named rooms (poles, STOP, armchair, chute, hub, vent, showroom and dinner) shuffle across authored cells per seed, and the wing dinner room is rebuilt with a laid table, authored ladderback chairs, ready seated Microsoft Rocketbox figures (MIT) and a stocked refrigerator',
        'The severed head in the refrigerator is now a realistic Rocketbox avatar head with a cut neck and baked dark cross-section; the figures and the head ship as desktop and mobile GLBs with credits and licenses',
        'The ventilation shaft ladder descends back from the top landing, generated blue tape doors work in Survival too, and the authored tape door still sends the player to a random hall',
        'The ASYNC observation camera no longer floats in the air: its body, lens and red recording LED sit on the tripod head and connect to the legs',
        'The game gained the official subtitle Endless Survival to name the public survival mode and set it apart from other Backrooms projects; the menu shows the localized subtitle under the title',
        'Level 0 atmosphere is tighter and closer to the lore: closer, denser fog, earlier room darkness, narrower doorways and corridors, more tunnels, low passages, beams and partitions, colder and dimmer light and stronger lamp flicker; tight spaces add a stronger vignette, field of view pull, low drone, pressure and heartbeat',
      ],
    },
  },
  {
    version: '0.9.13',
    highlights: {
      ru: [
        'Кампания теперь состоит только из Уровня 0: грузовой склад Freight Depot убран из игры, Godot-порта, ассетов и трейлера. Синяя дверь из скотча завершает забег, а сохранения и рекорды Уровня 0 остаются на месте',
        'В паузе появилась карта Уровня 0: авторские комнаты, пройденные залы, офисы, метки старта, игрока, синего скотча и белой двери. Карту можно двигать мышью или пальцем, приближать колесом, щипком и кнопками, а клавиша M открывает её из игры; Shift+M выключает и возвращает звук',
        'Слева от карты показан склад из пролога: стеллажи, стол с CRT, служебная дверь и жёлтая комната за ней. Пока идёт пролог, на плане склада видно положение и направление игрока',
        'Поправлены мелочи в интерфейсе и сценах: подписи таймера выровнены по центру, карта подтягивается к игроку при росте границ и не показывается на экране поимки, вывеска магазина закреплена на стене, ценник книжного шкафа подписан как шкаф, объявления о пропаже обёрнуты вокруг столбов, а окно в комнате с полюсами получило глубокую раму и проработанный бесконечный коридор',
        'Вентшахта пересобрана как аккуратный обойный короб до потолка без тёмного проёма и серых металлических стен, проход в ней стал выше и просторнее для приседа; низкие проходы и стены сгенерированных комнат оклеены обоями, ковровые ступени-ризеры, случайные пятна на ковре и настенный детский мурал убраны, красные светодиоды камер закреплены на корпусах, а каждый новый забег в «Выживании» получает новый seed и новую планировку',
        'Мобильное управление стало отзывчивее: бег включается раньше и не дёргается у порога, обзор работает по всему экрану вне зоны стика и кнопок, кнопки наклона получили понятные иконки, а дата камеры больше не прячется под верхними плашками',
      ],
      en: [
        'The campaign now contains only Level 0: the Freight Depot is removed from the game, the Godot port, assets and the trailer. The blue tape door ends the run, while Level 0 saves and records stay intact',
        'Pause gained a Level 0 map: authored rooms, explored halls, offices, and start, player, blue tape and white door markers. Drag to pan, zoom with the wheel, pinch or buttons, or press M during a run to open it; Shift+M mutes or restores sound',
        'The prologue stockroom sits left of the map: shelving, a CRT desk, the service door and the yellow room beyond. During the prologue the map shows your position and view direction in the stockroom',
        'Visual polish across the HUD and scenes: survival timer labels are centered, the map recenters on the player when its bounds grow and is hidden on the caught screen, the shop sign is fixed to the wall, bookcase price tags say BOOKCASE, missing-person flyers wrap around the poles, and the pole-room window gained a deeper frame and a richer endless corridor',
        'The ventilation shaft is rebuilt as a clean wallpapered chase to the ceiling with no dark recess or gray metal walls and a roomier crouch passage, low passages and generated walls are wallpapered, carpet floor risers, random carpet stains and the childlike wall mural are gone, camera recording LEDs sit on the CCTV housings, and every new Survival run rolls a fresh seed and layout',
        'Mobile controls are more responsive: sprint engages earlier without flickering at the threshold, camera look works anywhere outside the stick and button cluster, lean buttons got clearer icons, and the camcorder date clears the top host overlays',
      ],
    },
  },
  {
    version: '0.9.12',
    highlights: {
      ru: [
        'Скриншоты для карточек площадок обновлены: пять кадров 1920x1080 сжаты до 1,4-1,6 МБ с сохранением зерна и грейда, чтобы проходить лимит загрузки 3 МБ. Игровая сборка не менялась',
      ],
      en: [
        'Store screenshots were refreshed: five 1920x1080 frames now weigh 1.4-1.6 MB with the same grain and grade, fitting the 3 MB upload limit. The game build is unchanged',
      ],
    },
  },
  {
    version: '0.9.11',
    highlights: {
      ru: [
        'Появился фоторежим: в паузе можно заморозить забег, скрыть HUD, облететь сцену на WASD, навести камеру мышью, изменить FOV колесом, включить сетку третей на G и сохранить PNG-кадр. Забег и рекорды не меняются',
        'Удерживай X, чтобы обернуться: камера, подсказки взаимодействия, стрелки звука и панорама теперь считаются по направлению взгляда. Клавишу можно переназначить в настройках',
        'В настройках появился переключатель «Скрыть HUD» для обычной игры. В комнате с полюсами окно смотрит в бесконечный повторяющийся коридор, низкие проходы выглядят как тёмные металлические вентиляционные короба, а картинка получила тёплый грейд, виньетку и заметное зерно',
        'VHS-эффект перенесён из CSS в шейдер рендера: зерно, скан-линии, мягкость, сдвиг цвета и помехи ленты работают на всех уровнях качества и попадают в сохранённый кадр. Камера получила наклон на стрейфе, шаг, просадку при приземлении и плавный разворот Look Back',
        'Добавлен наклон из-за угла на Q и E с проверкой стен, взаимодействие перенесено на F, а фоторежим теперь доступен на сенсорных устройствах: камера двигается экранными кнопками, обзор идёт пальцем, сохранение и выход остаются внизу',
        'На телефоне появились кнопки наклона и зум камеры в фоторежиме. В настройках графики добавлен ползунок силы зерна плёнки, а в окне с бесконечным коридором иногда проходит тёмный силуэт',
        'Вкладки настроек идут в порядке «Профиль», «Игра», «Графика», «Звук»: «Профиль» открывается первой, а вкладка звука называется «Звук». В настройках звука добавлен маленький размер субтитров',
        'Таблички в складском прологе, у белой двери и на Freight Depot теперь переключаются на русский вместе с языком: EXIT, SERVICE, вывеска магазина, щиток, плакат по технике безопасности, объявления о пропаже и складские надписи обновляются без перезапуска',
        'В северо-восточной комнате восточного крыла появился подъёмный вентиляционный короб: лестница ведёт на верхнюю площадку с низким потолком, тёмный проём в стене и ступенчатый низкий проход спускаются обратно на пол. Куча мебели в стартовой комнате пересобрана без взаимного проваливания и запечённых текстур, объявления о пропаже на столбах выпрямлены и читаются с дверного проёма',
        'Запись фона в меню, экраны загрузки и мобильные петли получили тот же плёночный грейд, виньетку, зерно и VHS-развёртку, что и сама игра',
      ],
      en: [
        'Photo mode is in: open Pause to freeze the run, hide the HUD, fly the camera with WASD, drag to look, change FOV with the wheel, toggle a rule-of-thirds grid with G and save a PNG frame. Runs and records stay untouched',
        'Hold X to look back: the camera, interaction prompts, sound arrows and audio panning now follow your view direction. Rebind the key in Settings',
        'Settings gained a Hide HUD toggle for normal play. The pole room now has a window into an endlessly repeating corridor, low passages read as dark metal ventilation ducts, and the image has a warmer grade, vignette and visible grain',
        'The VHS look moved from CSS into the render shader: grain, scanlines, softness, colour bleed and tape artifacts run on every quality profile and reach saved frames. The camera gained strafe roll, step bob, landing dip and a smooth Look Back turn',
        'Added corner lean on Q and E with wall checks, moved Use to F, and Photo mode now works on touch devices: on-screen buttons move the camera, a finger drag looks around, and save and exit stay at the bottom',
        'Phones gained touch lean buttons and photo camera zoom. Graphics settings now include a film grain strength slider, and a dark silhouette sometimes crosses the endless corridor window',
        'Settings tabs are ordered Profile, Gameplay, Graphics and Sound: Profile opens first, and the audio tab is now called Sound. Sound settings gained a Small subtitle size',
        'Stockroom prologue signs, the white door and Freight Depot labels now switch to Russian with the language: EXIT, SERVICE, the store sign, breaker label, safety poster, missing-person flyers and warehouse notices update without a restart',
        'The north-east room of the east wing gained a climbable ventilation shaft: a ladder reaches a raised low-ceiling landing, a dark wall recess and a stepped low duct descending back to the floor. The entry furniture pile is rearranged without pieces sinking into each other and its atlas has padded gutters, while missing-person flyers on the poles are flattened and readable from the doorway',
        'Title menu, loading screens and mobile loops now carry the same film grade, vignette, grain and VHS scan as the game',
      ],
    },
  },
  {
    version: '0.9.10',
    highlights: {
      ru: [
        'В «Выживании» больше нет записи голоса: картонные гости просто говорят при подходе, выключатель у STOP меняет только свет, а найденные записки не ссылаются на скрытый журнал',
        'Пауза стала короче: кнопка «Ещё» убрана, «Пропустить» и «Журнал» показываются напрямую, а «Как играть», «Авторы» и «Рекорды» остались в главном меню. Переключение языка в паузе сразу обновляет заголовок, описание и кнопки',
        'Убраны скрытые «Забег дня» и выбор уровней, неиспользуемые строки, экспорты и старые спрайты розетки и выключателя. Тексты Telegram-профиля, магазина и документации приведены к текущему «Выживанию»',
      ],
      en: [
        'Survival no longer records the voice: cardboard greeters simply speak when approached, the STOP switch only changes the light, and found notes no longer mention a hidden journal',
        'Pause is shorter: the More button is gone, Skip intro and Journal appear directly, and Controls, Credits and Records stay in the title menu. Switching language in pause now updates the heading, lead and buttons at once',
        'Removed the hidden Daily run and level picker, unused copy, exports and the old outlet and switch sprites. Telegram profile, store and documentation copy now match current Survival',
      ],
    },
  },
  {
    version: '0.9.9',
    highlights: {
      ru: [
        'В «Настройках > Игра» убран переключатель «Подсказки навигации»: в публичном «Выживании» цель и стрелка скрыты, поэтому настройка ничего не меняла',
        'Объявления о пропаже на столбах получили печатные чёрно-белые фотографии вместо рисованных лиц, с зерном, сгибами и потёртостями',
        'Туннель больше нельзя использовать для бесконечного сброса гончей: у его края таймеры не обнуляются, стоянка и ходьба туда-сюда копят время до вызова, а зона опасности держится 2.5 секунды после выхода',
      ],
      en: [
        'The Navigation hints switch left Settings > Gameplay: public Survival hides the objective and waypoint, so the option changed nothing',
        'Missing-person flyers on the poles now print black-and-white photographs instead of drawn faces, with grain, folds and wear',
        'The low tunnel can no longer reset the hound forever: edge steps do not clear the timers, pacing or staying inside builds call-up time, and the danger zone persists for 2.5 seconds after leaving',
      ],
    },
  },
  {
    version: '0.9.8',
    highlights: {
      ru: [
        'Три сценки Уровня 0 переведены на авторские модели: люк с лестницей, куча старой мебели с мерцающим CRT-телевизором и пара ходоков в жёлтой химзащите с чёрным кейсом. Ходьба пары анимируется по скелету',
        'Куча мебели собрана из восьми моделей Poly Haven в один меш с общей PBR-текстурой, а все пять моделей сценок получили meshopt-сжатие, WebP-текстуры и отдельные лёгкие мобильные копии',
      ],
      en: [
        'Three Level 0 set pieces now use authored models: a ladder leading into a dark wall tunnel, a heap of old furniture with a flickering CRT television, and two yellow hazmat walkers carrying a black case. The pair walks using its skeleton',
        'The furniture heap joins eight Poly Haven props into one mesh with a shared PBR atlas, and all five set-piece models ship with meshopt compression, WebP textures and separate lightweight mobile copies',
      ],
    },
  },
  {
    version: '0.9.7',
    highlights: {
      ru: [
        'Восемь ключевых объектов Уровня 0 и пролога переработаны в Blender: картонный гость, Almond Water, радио, CRT, розетки, выключатели, тумба пролога и кассета VHS. У моделей детализированные корпуса, PBR-материалы, meshopt-сжатие и отдельные мобильные копии',
        'Лор-материалы получили авторский вид: объявление M.E.G., дневник и журнал ASYNC со схемой, фактурная бумага со сгибами, штампами и рукописными пометками, восемь настенных трафаретов с изношенной краской, обновлённый плакат пролога и отдельные атласы для русского и английского языков',
        'Процедурные модели остались резервным вариантом при ошибке загрузки, а игра загружает только атлас выбранного языка',
      ],
      en: [
        'Eight key Level 0 and prologue objects were rebuilt in Blender: the cardboard greeter, Almond Water, radio, CRT, outlets, switches, the prologue cabinet and the VHS tape. The models add detailed shells, PBR materials, meshopt compression and separate mobile copies',
        'Lore materials gained authored art: the M.E.G. notice, diary and ASYNC log with a schematic, textured paper with folds, stamps and handwritten notes, eight wall stencils with worn paint, an updated prologue poster and separate Russian and English atlases',
        'Procedural models remain as fallbacks when loading fails, and the game downloads only the atlas for the selected language',
      ],
    },
  },
  {
    version: '0.9.6',
    highlights: {
      ru: [
        'Публичный вход теперь ведёт в «Выживание» на Уровне 0: после пролога забег начинается в стартовой комнате, а двери переносят в случайные сгенерированные залы. Давление растёт без потолка после первых 90 секунд, Существо и события ускоряются, а передышка после погони сокращается плавно',
        'Гончая получила хриплый рык и рычание, предупреждающие звуки и подписи, обход по навигации и эффект растворения при потере следа. Если Существо гонится за игроком и он залезает в низкий проход, Существо резко свистит и вызывает гончую через 1,5 секунды вместо обычных 7 секунд стоянки',
        'Свет снова работает по комнатам: выключатели стоят внутри своих комнат и гасят только своё помещение, соседние комнаты остаются освещёнными, а дальние залы темнеют, пока игрок не подойдёт ближе. Низкие проходы остались без ламп',
        'В сгенерированных комнатах чаще встречаются кресло, радио и интерактивный телевизор. Картонные гости больше не молчат и слышны с большего расстояния, а мягкие стены отмечены синей лентой в стиле авторской двери',
        'Загрузочный экран показывает реальный первый кадр старта, в главном меню и на загрузке крутятся loop-ролики, а для телефонов подготовлены отдельные лёгкие версии. Меню, HUD и пауза поправлены под узкие экраны',
        'Производительность: убраны пересборки шейдеров из-за динамических источников света сгенерированных телевизоров, шейдер темноты упрощён, растворение гончей готовится заранее, а мобильные loop-ролики занимают 65-90 КБ вместо 470-590 КБ',
      ],
      en: [
        'The public entry now opens Survival on Level 0: after the prologue the run starts in the entry room and doors drop the player into random generated halls. Pressure grows without a ceiling after the first 90 seconds, the Being and events speed up, and the post-chase break shrinks smoothly',
        'The hound gained a guttural growl and snarl, warning sounds and captions, navigation-aware routing and a dissolve effect when it loses the trail. If the Being is chasing the player into a low passage, it lets out a sharp whistle and summons the hound in 1.5 seconds instead of the usual 7 seconds of camping',
        'Room lighting works again: wall switches sit inside their own rooms and darken only that room while neighbours stay lit, and distant halls stay dark until the player approaches. Low passages remain unlit',
        'Generated rooms more often repeat the armchair, radio and interactive TV. Cardboard greeters no longer stay silent and can be heard from farther away, and soft walls carry blue tape like the authored door',
        'The loading screen shows the real first playable frame, the title menu and loading screen play loop videos, and phones get separate lightweight versions. Menu, HUD and pause layouts were tightened for narrow screens',
        'Performance: generated TVs no longer add or remove point lights and trigger level shader recompiles, the darkness shader is cheaper, the hound dissolve shader is prepared at spawn, and mobile loop videos weigh 65-90 KB instead of 470-590 KB',
      ],
    },
  },
  {
    version: '0.9.5',
    highlights: {
      ru: [
        'Добавлен экран «Авторы и лицензии» с атрибуцией сторонних моделей, текстур, звука и библиотек. Файл мебели переименован в sunk_chair',
        'В окне первого запуска появился переключатель «Уменьшить вспышки», а кнопка настроек убрана из сетки меню: настройки открываются шестерёнкой в верхней панели',
        'В сборке для CrazyGames реклама отключена до Full Launch. Одинокая последняя кнопка меню занимает всю ширину, а уровни в списке идут вертикально',
      ],
      en: [
        'Added a Credits and licenses screen for third-party models, textures, audio and libraries. The furniture asset is now named sunk_chair',
        'The first-launch notice now has a Reduce flashing switch, and the Settings button left the menu grid: settings open from the gear in the top bar',
        'CrazyGames builds keep ads off until Full Launch. A lone last menu action spans the full row, and level choices stack vertically',
      ],
    },
  },
  {
    version: '0.9.4',
    highlights: {
      ru: [
        'Стрелка маршрута больше не подписывает дальний ЭЛТ как возврат к ядру. Подпись, расстояние и направление всегда относятся к одной цели, а предупреждение об опасности показывается отдельно',
        'После закрытия петли подсказка ведёт к радио и телевизору в стартовой комнате, а дверь из скотча остаётся финальной целью',
      ],
      en: [
        'The waypoint arrow no longer labels the far CRT as a return to the core. Label, distance and bearing always describe the same target, while the danger warning appears separately',
        'After the loop closes, the waypoint points to the radio and TV in the starting room, then to the blue tape door as the final objective',
      ],
    },
  },
  {
    version: '0.9.3',
    highlights: {
      ru: [
        'На Уровне 0 шесть ступеней глубины. Дальше от исходных комнат свет слабеет, гул меняется, а мебель наклоняется и уходит в пол',
        'В дальних залах мерцающий телевизор скрывает проход на Уровень -0. Пройдите знакомые залы в обратную сторону',
        'На грузовом складе жёлтая разметка ведёт через стеллажи к лифту. Белая дверь у первого поворота даёт второй выход',
        'Из кампании убраны Царство труб, Пулрумс, Машинное отделение и Заброшенный офис. Сохранения и рекорды Уровней 0 и 1 остаются доступны. Старый контрольный пункт у пульта склада переносит в приёмную',
        'В Blender доработаны офисные столы, кресла и телевизоры, складские стеллажи, паллеты и лифт. Картонный гость и бутылка миндальной воды получили новые модели',
      ],
      en: [
        'Level 0 now has six depth stages. Farther from the starting rooms, the lights fade, the hum changes and furniture tilts and sinks into the carpet',
        'A flickering CRT in the far halls hides a passage to Level -0. You retrace familiar rooms in reverse',
        'Yellow floor markings guide you through the Freight Depot to the lift. The white door near the first turn offers another exit',
        'Pipe Dreams, Poolrooms, Engine Room and Abandoned Office have left the campaign. Level 0 and Level 1 saves and records still work. Old depot switch checkpoints resume in the receiving room',
        'Blender updates add detail to office desks, chairs, CRTs, warehouse racks, pallet loads and the freight lift. The cardboard greeter and almond water bottle have new models',
      ],
    },
  },
  {
    version: '0.9.2',
    highlights: {
      ru: [
        'Настройки стали доступнее: отдельные громкости эффектов, голоса и музыки, моно-звук, размер субтитров, выбор поля зрения, инверсия вертикального обзора, переназначение клавиш, отключение покачивания камеры и цвет прицела',
        'Добавлен режим практики: Существо спит, а забег не меняет контрольные точки, рекорды и таблицу лидеров. В HUD виден бейдж практики',
        'Управление мышью стало точнее: запрос сырого ввода без ускорения указателя с откатом на обычный захват и понятной обработкой ошибок pointer lock. Подсказки в меню и «Как играть» следуют новым клавишам',
        'Карты стен, ковра и потолка Уровня 0 переведены на KTX2/Basis с отдельными мобильными вариантами и WebP-фолбэком; это снижает расход видеопамяти на телефонах и слабых GPU',
        'Этапы получили новые приборы, трафареты, пар, вентиляторы, декали и фоновые звуковые слои; на Уровне 0 добавлены авторские надписи M.E.G. и ASYNC, а число процедурных предупреждений выросло до 12',
        'Диагностика стала подробнее: локальные Core Web Vitals (LCP, CLS, INP), счётчики потерь WebGL-контекста и ошибок, а также обновление размера канваса по реальным пикселям экрана',
      ],
      en: [
        'Settings are more accessible: separate effects, voice and music volume, mono audio, subtitle size, field of view, inverted vertical look, key rebinding, an independent camera sway switch and crosshair colors',
        'Practice mode keeps the Being dormant and marks the run as non-record, leaving checkpoints, records and leaderboards untouched. A HUD badge shows when it is active',
        'Mouse look is more precise: pointer lock requests raw unadjusted movement with a standard fallback and explicit error handling. The controls cheat sheet and title help follow the current bindings',
        'Level 0 wall, carpet and ceiling maps now ship as KTX2/Basis textures with smaller mobile variants and a WebP fallback, cutting GPU memory use on phones and low-end GPUs',
        'Campaign stages gained new props, stencils, steam, ventilation, decals and ambient sound beds; Level 0 added authored M.E.G. and ASYNC markings, and procedural wall warnings grew from 3 to 12 variants',
        'Diagnostics are richer: local Core Web Vitals (LCP, CLS, INP), WebGL context-loss and error counters, and canvas sizing that tracks true device pixels',
      ],
    },
  },
  {
    version: '0.9.1',
    highlights: {
      ru: [
        'В главном меню появился режим «Выживание»: бесконечный забег по сгенерированным залам Уровня 0 без сигналов и выхода. Лучшее время хранится отдельно, а со временем Существо и аномалии наступают чаще',
        'Уровень 0 теперь меняется от seed к seed: проёмы, перегородки и колонны в опорных комнатах и восточном крыле зависят от карты, а seed 42 сохраняет прежнюю планировку',
        'Существо подкрадывается: перед появлением слышны стук или скрежет с подписями, рядом с игроком оно может уронить свет, а на близком расстоянии прерывает передышку после погони',
        'Свет и тени переработаны: стены и мебель отбрасывают тени, теневой источник следует за ближайшей лампой, при затмении и первом появлении Существа зал заметно темнеет',
        'В прологе окно закрыто жалюзи, а служебная дверь распахивается, когда игрок подходит к ней',
        'Картонный гость говорит записанные приветствия на 14 языках, в субтитрах показаны оригинал и перевод',
        'Переработана сетка кнопок главного меню и паузы, в паузе появилась кнопка «Начать уровень заново», а ссылка на GitHub переехала в верхнюю панель',
      ],
      en: [
        'The title menu gained Survival: an endless run through generated Level 0 halls with no signals and no exit. Best time is stored separately, and the Being and anomalies close in faster over time',
        'Level 0 now changes from seed to seed: openings, partitions and pillars in the core rooms and east wing follow the map, while seed 42 keeps the reference layout',
        'The Being stalks with audible knocks or scraping and captions before it appears, can make the lights flicker near the player and interrupts the post-chase break at close range',
        'Lighting and shadows were reworked: walls and furniture cast shadows, the shadow source follows the nearest lamp, and blackouts and the first Being sighting dim the room',
        'The prologue window has closed blinds, and the service door swings open as the player approaches',
        'The cardboard greeter speaks recorded greetings in 14 languages, with original and translation lines in captions',
        'The title and pause menu button grid was reworked, Pause gained Restart level, and the GitHub credit moved to the top bar',
      ],
    },
  },
  {
    version: '0.9.0',
    highlights: {
      ru: [
        'Подготовлены платформенные сборки для standalone-сайта, Яндекс Игр, VK и CrazyGames: общий PlatformAdapter, пауза по событиям SDK, язык площадки и сохранение прогресса в её хранилище. На площадках отключены облако Supabase и внешние ссылки',
        'Добавлены сборки с относительными путями для ZIP-хостинга, политика конфиденциальности, заметки для возрастной классификации и инструкция по платформенным сборкам',
        'Окно на складе перерисовано: ночной город с дождём, бликами на стекле и аккуратными жалюзи. Закрыт жёлтый просвет у служебной двери, вентиляционные решётки опущены под потолок, коробки стоят на полках, а офисные кресла развёрнуты к столам',
        'В настройках «Игра» появились подсказки навигации: «Полная», «Только цель» и «Без подсказок». Стрелка ведёт по проходимому маршруту с учётом стен',
        'HUD стал компактнее: цель в одну строку, подсказка под прицелом, общий слот субтитров и полупрозрачные карточки. Кнопка звука на сенсорном экране больше не выглядит выключенной',
        'Меню паузы показывает уровень, цель и время забега, а на коротких экранах помещается без прокрутки. В «Как играть» кнопка «Понятно» перенесена вправо и увеличена, сброс прогресса выделен в отдельный блок опасного действия',
        'Профили Balanced и High стали чётче, включено сглаживание, исправлено запекание мебели и прогрев шейдеров Уровня 0. Картонный гость получил процедурную модель и синтезированный голос, некоммерческая модель caveman cutout удалена',
        'Исправлены статусы ника при облачной синхронизации, загрузка и пустые состояния таблицы рекордов, звук при потере фокуса окна и слишком долгий чёрный переход после падения из склада',
      ],
      en: [
        'Platform builds for the standalone site, Yandex Games, VK and CrazyGames share one PlatformAdapter for SDK lifecycle pauses, platform language and storage saves. Supabase cloud and external links are disabled on platform targets',
        'Relative-path builds for ZIP hosting are available, along with a privacy policy, age-rating content notes and platform build documentation',
        'The stockroom window was redrawn with a rainy night city, glass reflections and cleaner blinds. A yellow sliver by the service door is sealed, ceiling vents hang under the slab, cartons sit inside the racks and office chairs face their desks',
        'Settings > Gameplay now has Navigation hints: Full, Objective only and No hints. The waypoint follows the walkable route around walls',
        'The HUD is tighter: a single-row objective, a hint under the reticle, one subtitle slot and translucent cards. The touch sound button no longer looks muted while sound is on',
        'Pause shows the level, objective and run time and fits short screens without scrolling. The How to play Got it button moved right and grew, and Reset progress became a dedicated danger block',
        'Balanced and High profiles render sharper, MSAA is enabled, furniture baking no longer corrupts geometry and Level 0 warms shaders before play. The cardboard greeter uses a procedural model and synthesized voice, and the non-commercial Caveman Cutout is removed',
        'Cloud nickname statuses, leaderboard loading and empty states, audio focus handling and the long black cut after the prologue fall were fixed',
      ],
    },
  },
  {
    version: '0.8.1',
    highlights: {
      ru: [
        'Загрузочный экран показывает стартовую комнату склада и переходит в первый кадр пролога без рывка: луп, модели и шейдеры готовятся до конца загрузки',
        'Склад и Уровень 0 получили текстурные CC BY пропсы: рабочее место, стеллажи, торговый автомат, папка M.E.G., станция ASYNC и кассета',
        'Карты плитки, стали и бетона этапов стали детальнее, а столы, кресла, мониторы и коробки офиса на Уровне 4 переведены на текстурные модели',
        'Модели кресел и картонного гостя сжаты без видимой потери качества, мобильные кадры загрузки стали легче, а установочный precache уменьшился',
        'Картонный гость вернулся на прежнюю модель, процедурные модели и детали этапов поправлены',
      ],
      en: [
        'The loading screen shows the stockroom start view and hands off to the first prologue frame without a jump: the loop, models and shaders are prepared before loading ends',
        'The stockroom and Level 0 now use textured CC BY props: workstation, shelving, vending kiosk, M.E.G. dossier, ASYNC station and VHS tape',
        'Stage tile, steel and concrete maps are sharper, and Level 4 office desks, chairs, monitors and crates use textured models',
        'Chair and cardboard greeter models are compressed with no visible quality loss, mobile loading frames are lighter, and the install precache is smaller',
        'The cardboard greeter is back on its original model, with procedural models and stage details cleaned up',
      ],
    },
  },
  {
    version: '0.8.0',
    highlights: {
      ru: [
        'Новый уровень 4 «Заброшенный офис»: три щитка включают свет, вентиляцию и служебный лифт, а белая дверь открывает возвращение в меню кампании',
        'Склад в начале Уровня 0 переработан: детальное рабочее место с CRT, клавиатурой и креслом, стеллажи, тумба под окном, окно с жалюзи, торговый автомат и папка M.E.G.; оболочка собрана процедурно, а ключевые предметы - из текстурных CC BY моделей',
        'Настройки разбиты на четыре вкладки: «Профиль», «Аудио», «Игра» и «Графика». На десктопе вкладки расположены слева, высота окна не меняется при переключении',
        'В «Профиле» появился сброс прогресса с подтверждением: очищает сохранения, рекорды и коллекцию, сохраняет настройки и возвращает следующий забег к прологу',
        'В «Игре» можно включить метки маршрута на полу из синего скотча; по умолчанию они выключены, а дверь из скотча остаётся частью сюжета',
        'Загрузочный экран сразу запускает анимированный луп из первой комнаты, а для отладки добавлен режим /?dev=1 с прыжками по уровням, телепортами и живыми метриками',
        'Загрузка стала легче: мобильные кадры экрана загрузки, фоновый прогрев PWA-кэша и сжатие моделей и текстур без видимой потери качества',
        'Столы, кресла, мониторы и коробки офиса на Уровне 4 переведены на текстурные CC BY модели, а карты плитки, стали и бетона на этапах стали детальнее',
      ],
      en: [
        'New Level 4 Abandoned Office: three breakers power the lights, ventilation and service lift, and a white door returns you to the campaign menu',
        'The Level 0 stockroom prologue was rebuilt with a detailed CRT workstation, keyboard and chair, shelving, a cabinet under the window, blinds, a vending kiosk and an M.E.G. dossier; the shell stays procedural while key props use textured CC BY models',
        'Settings are split into four tabs: Profile, Audio, Gameplay and Graphics. On desktop the tabs sit on the left and the dialog keeps a stable height when switching',
        'Profile now has Reset progress with confirmation: it clears saves, records and collection, keeps settings and starts the next run from the prologue again',
        'Gameplay includes an optional Floor route marks switch for the blue tape chevrons; they are off by default and the blue tape door stays part of the story',
        'The loading screen starts its animated first-room loop immediately, and /?dev=1 adds a developer panel with level jumps, teleports and live metrics',
        'Loading is lighter: mobile splash frames, deferred PWA cache warming and compressed models and textures with no visible quality loss',
        'Level 4 office desks, chairs, monitors and crates now use textured CC BY pack props, and stage tile, steel and concrete maps are sharper',
      ],
    },
  },
]
