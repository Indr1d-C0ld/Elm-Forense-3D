#!/usr/bin/env bash
# =============================================================================
# Elm Forense 3D — build sotto /elm-forense-3d/ e pubblicazione su Balthasar.
#
#   bash deploy/pubblica.sh            # build + rsync + verifica
#   bash deploy/pubblica.sh --prova    # build e rsync a secco (--dry-run)
#
# Prima volta: la cartella e la configurazione di Apache le prepara
#   sudo bash ~/Claude/balthasar-elmforense/installa.sh   (su Balthasar,
#   copia di deploy/installa-balthasar.sh e deploy/apache-elm-forense-3d.conf)
# =============================================================================
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."

HOST=${EF_HOST:-balthasar}
DEST=${EF_DEST:-/var/www/html/elm-forense-3d}
BASE=${EF_BASE:-/elm-forense-3d/}
URL=${EF_URL:-https://timrouter.dns.army/elm-forense-3d/}
DIST=app/dist
DRY=""; [[ ${1:-} == --prova ]] && DRY="--dry-run"

echo "== controllo e build (base $BASE) =="
npm --prefix app run -s typecheck
npm --prefix app test --silent >/dev/null || { echo "   test non superati: npm --prefix app test"; exit 1; }
# prima l'italiano, che svuota dist; poi l'inglese in dist/en
(cd app && npx vite build --base "$BASE" --logLevel warn)
(cd app && LINGUA=en npx vite build --base "${BASE}en/" --logLevel warn)

VERSION=$(node -p "require('./app/package.json').version")
COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo "?")
SPORCO=$([[ -n $(git status --porcelain 2>/dev/null) ]] && echo true || echo false)
cat > "$DIST/version.json" <<JSON
{"name":"Elm Forense 3D","version":"$VERSION","commit":"$COMMIT","dirty":$SPORCO,"built":"$(date -Iseconds)"}
JSON
echo "   versione $VERSION ($COMMIT$([[ $SPORCO == true ]] && echo ', modifiche non committate'))"

echo "== rsync verso $HOST:$DEST =="
rsync -rltz --delete --delay-updates $DRY \
  --chmod=D2775,F0664 \
  --exclude '.DS_Store' \
  "$DIST/" "$HOST:$DEST/"

[[ -n $DRY ]] && exit 0
echo "== verifica =="
code=$(curl -s -o /dev/null -w '%{http_code}' "$URL")
ver=$(curl -s "${URL}version.json" | node -pe 'JSON.parse(require("fs").readFileSync(0)).commit' 2>/dev/null || echo "?")
echo "   $URL → HTTP $code, commit pubblicato $ver"
en=$(curl -s "${URL}en/" | grep -c '<html lang="en"' || true)
echo "   ${URL}en/ → $([[ $en == 1 ]] && echo 'in inglese' || echo 'NON in inglese')"
[[ $code == 200 && $ver == "$COMMIT" && $en == 1 ]]
