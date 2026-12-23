#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GODOT="${GODOT:-$HOME/Applications/Godot_mono.app/Contents/MacOS/Godot}"
cmd="${1:-run}"
shift || true

build() {
    dotnet build "$ROOT/Backrooms.csproj" "$@"
}

case "$cmd" in
    build)
        build "$@"
        ;;
    import)
        "$GODOT" --path "$ROOT" --headless --import "$@"
        ;;
    editor)
        build --nologo -v q
        "$GODOT" --path "$ROOT" --editor "$@"
        ;;
    run)
        build --nologo -v q
        "$GODOT" --path "$ROOT" "$@"
        ;;
    survival)
        build --nologo -v q
        BACKROOMS_SURVIVAL=1 BACKROOMS_SKIP_MENU=1 "$GODOT" --path "$ROOT" "$@"
        ;;
    level1)
        build --nologo -v q
        BACKROOMS_LEVEL=level1 BACKROOMS_SKIP_MENU=1 "$GODOT" --path "$ROOT" "$@"
        ;;
    prologue)
        build --nologo -v q
        BACKROOMS_LEVEL=prologue BACKROOMS_SKIP_MENU=1 "$GODOT" --path "$ROOT" "$@"
        ;;
    shot)
        out="${1:?usage: run.sh shot <png> [BACKROOMS_VIEW]}"
        view="${2:-}"
        build --nologo -v q
        if [ -n "$view" ]; then
            BACKROOMS_VIEW="$view" BACKROOMS_SHOT="$out" "$GODOT" --path "$ROOT"
        else
            BACKROOMS_SHOT="$out" "$GODOT" --path "$ROOT"
        fi
        ;;
    *)
        echo "usage: run.sh [run|editor|import|survival|level1|prologue|shot <png> [x,y,z,yaw,pitch]|build]" >&2
        exit 2
        ;;
esac
