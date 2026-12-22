#!/usr/bin/env bash
# Rigenera tutte le figure: umani.sh <cartella assets MakeHuman> <cartella di lavoro> [id ...]
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
A=${1:?assets}; W=${2:?lavoro}; shift 2
[[ $# -gt 0 ]] || set -- $(python3 -c "from umani_figure import FIGURE; print(*FIGURE)")
printf '%s\n' "$@" | xargs -P 8 -n 3 sh -c 'blender -b -P umani.py -- "$0" "$1" "$2" ${3:+"$3"} ${4:+"$4"} 2>&1 | grep -E "^FIGURA|Error:|line [0-9]+"' "$A" "$W" || true
python3 umani_atlante.py "$A" "$W" ../public/models/umani
