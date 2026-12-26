---
name: minorup
description: >
  Готовит minor-релиз Backrooms одним проходом: бампает миниорную версию, обновляет changelog
  на русском и английском, документы, проверяет всё и коммитит только при зелёных тестах.
  Use for «minorup», «выпусти минор», «подними минорную версию», release minor in this repo.
---

# minorup

Уровень версии: **minor** (`0.9.17 -> 0.10.0`).

Флоу тот же, что у `patchup`. Прочитай `.opencode/skills/patchup/SKILL.md` и выполни все
шаги, но версию считай и поднимай с аргументом `minor`:

```sh
node scripts/release.mjs minor --dry-run
node scripts/release.mjs minor
```

Проверки, обновление документов и коммит `Release X.Y.Z: <summary>` без push делаются так же,
как в `patchup`.
