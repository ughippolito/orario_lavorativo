#!/bin/bash
set -e

# --- CONFIGURAZIONE ---
# 1. Usa il percorso assoluto della ROOT del tuo repository
REPO_ROOT="/home/uaippolito/orario_lavorativo"
APP_NAME="workhours-frontend"
LOCAL_IMAGE="workhours-frontend:latest"
REMOTE_IMAGE="ughippo/gestione-orario:latest"

# 2. Percorsi file (relativi alla REPO_ROOT)
DOCKERFILE="$REPO_ROOT/orario-cluster/file/Dockerfile"
CONTEXT="$REPO_ROOT/orario-cluster/file"

echo "📂 Entro nella directory del repository..."
cd "$REPO_ROOT"

# --- LOGICA DOCKER ---
echo "🔧 1. Build dell'immagine Docker locale..."
docker buildx build --no-cache --load -f "$DOCKERFILE" -t $LOCAL_IMAGE "$CONTEXT"

echo "🏷️ 2. Tagging immagine..."
docker tag $LOCAL_IMAGE $REMOTE_IMAGE

echo "☁️ 3. Push su Docker Hub..."
docker push $REMOTE_IMAGE

echo "📂 Mi sposto nella root del repo: $REPO_ROOT"
cd "$REPO_ROOT"

# --- LOGICA GITHUB ---
echo "📖 4. Controllo modifiche Git..."

CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)

# Aggiungiamo i file per vedere se c'è qualcosa di nuovo
git add .

# Committa solo se ci sono effettivamente file modificati
if ! git diff --cached --quiet; then
  git commit -m "Update Image: $(date +'%Y-%m-%d %H:%M:%S')"
else
  echo "ℹ️ Nessuna modifica da committare su Git."
fi

git push origin "$CURRENT_BRANCH"

echo "✅ GitHub aggiornato sul branch $CURRENT_BRANCH!"
echo ""
echo "✨ Operazione completata con successo!"

