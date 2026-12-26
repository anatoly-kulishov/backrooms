---
name: majorup
description: >
  Готовит major-релиз Backrooms одним проходом: бампает мажорную версию, обновляет changelog
  на русском и английском, документы, проверяет всё и коммитит только при зелёных тестах.
  Use for «majorup», «выпусти мажор», «подними мажорную версию», release major in this repo.
---

# majorup

Уровень версии: **major** (`0.9.17 -> 1.0.0`).

Флоу тот же, что у `patchup`. Прочитай `.opencode/skills/patchup/SKILL.md` и выполни все
шаги, но версию считай и поднимай с аргументом `major`:

```sh
node scripts/release.mjs major --dry-run
node scripts/release.mjs major
```

Проверки, обновление документов и коммит `Release X.Y.Z: <summary>` без push делаются так же,
как в `patchup`.
