#!/bin/bash

set -e

################################################################################
# CONFIGURAZIONE
################################################################################

POSTGRES_NAMESPACE="postgres"
APP_NAMESPACE="gestione-orario"

PROJECT_ROOT="$HOME/orario_lavorativo"

IMPORT_SCRIPT="$PROJECT_ROOT/orario-cluster/file/import-workhours.js"

DATA_FILE="$PROJECT_ROOT/data/workhours.json"

BACKUP_DIR="$PROJECT_ROOT/data/backups"

POSTGRES_POD="postgres-postgresql-0"

POSTGRES_SERVICE="postgres-postgresql"

POSTGRES_SECRET="postgres-postgresql"

FRONTEND_SECRET="workhours-postgres-secret"

################################################################################
# HEADER
################################################################################

echo
echo "=================================================="
echo "        RECOVERY POSTGRES WORKHOURS"
echo "=================================================="
echo

################################################################################
# HELM
################################################################################

echo "[1/10] Verifica PostgreSQL Helm..."

if ! helm list -n ${POSTGRES_NAMESPACE} | grep -q "^postgres"; then

    echo "PostgreSQL non presente. Installazione..."

    helm install postgres \
        bitnami/postgresql \
        --namespace ${POSTGRES_NAMESPACE} \
        --create-namespace

else

    echo "PostgreSQL già installato."

fi

################################################################################
# WAIT
################################################################################

echo
echo "[2/10] Attendo PostgreSQL..."

kubectl wait \
    --for=condition=ready \
    pod/${POSTGRES_POD} \
    -n ${POSTGRES_NAMESPACE} \
    --timeout=300s

################################################################################
# PASSWORD
################################################################################

echo
echo "[3/10] Recupero password PostgreSQL..."

POSTGRES_PASSWORD=$(
kubectl get secret \
    -n ${POSTGRES_NAMESPACE} \
    ${POSTGRES_SECRET} \
    -o jsonpath='{.data.postgres-password}' \
    | base64 -d
)

echo "Password recuperata."

################################################################################
# SECRET FRONTEND
################################################################################

echo
echo "[4/10] Aggiornamento Secret frontend..."

kubectl delete secret \
    ${FRONTEND_SECRET} \
    -n ${APP_NAMESPACE} \
    --ignore-not-found

kubectl create secret generic \
    ${FRONTEND_SECRET} \
    -n ${APP_NAMESPACE} \
    --from-literal=PGUSER=postgres \
    --from-literal=PGPASSWORD="${POSTGRES_PASSWORD}"

echo "Secret aggiornato."

################################################################################
# CREA TABELLA
################################################################################

echo
echo "[5/10] Creazione tabella..."

kubectl exec \
    -n ${POSTGRES_NAMESPACE} \
    ${POSTGRES_POD} \
    -- env PGPASSWORD="${POSTGRES_PASSWORD}" \
    psql \
    -U postgres \
    -d postgres \
    -c "
CREATE TABLE IF NOT EXISTS workhours (
    work_date DATE PRIMARY KEY,
    entrata VARCHAR(5),
    uscita VARCHAR(5),
    sede VARCHAR(50),
    note TEXT
);
"

################################################################################
# CONTEGGIO RECORD
################################################################################

echo
echo "[6/10] Verifica contenuto database..."

RECORDS=$(
kubectl exec \
    -n ${POSTGRES_NAMESPACE} \
    ${POSTGRES_POD} \
    -- env PGPASSWORD="${POSTGRES_PASSWORD}" \
    psql \
    -U postgres \
    -d postgres \
    -t \
    -c "SELECT COUNT(*) FROM workhours;" \
    | tr -d ' '
)

echo "Record presenti: ${RECORDS}"

################################################################################
# SCELTA FILE
################################################################################

echo
echo "[7/10] Individuo file di ripristino..."

IMPORT_FILE=""

if [ -f "${DATA_FILE}" ]; then

    IMPORT_FILE="${DATA_FILE}"

    echo "Utilizzo file principale:"
    echo "${IMPORT_FILE}"

else

    IMPORT_FILE=$(
        ls -t ${BACKUP_DIR}/workhours-*.json 2>/dev/null | head -1
    )

    if [ -z "${IMPORT_FILE}" ]; then

        echo
        echo "ERRORE: nessun backup disponibile."
        exit 1

    fi

    echo "Utilizzo ultimo backup:"
    echo "${IMPORT_FILE}"

fi

################################################################################
# IMPORT
################################################################################

if [ "${RECORDS}" = "0" ]; then

    echo
    echo "[8/10] Database vuoto. Importazione..."

    killall kubectl 2>/dev/null || true

    kubectl port-forward \
        -n ${POSTGRES_NAMESPACE} \
        svc/${POSTGRES_SERVICE} \
        5432:5432 \
        >/tmp/postgres-portforward.log 2>&1 &

    PF_PID=$!

    sleep 5

    export PGHOST=127.0.0.1
    export PGPORT=5432
    export PGDATABASE=postgres
    export PGUSER=postgres
    export PGPASSWORD="${POSTGRES_PASSWORD}"

    cd "$(dirname "${IMPORT_SCRIPT}")"

    node "${IMPORT_SCRIPT}" "${IMPORT_FILE}"

    kill ${PF_PID} || true

else

    echo
    echo "[8/10] Import non necessario."
    echo "Database già popolato."

fi

################################################################################
# RESTART FRONTEND
################################################################################

echo
echo "[9/10] Riavvio frontend..."

kubectl rollout restart deployment \
    workhours-frontend \
    -n ${APP_NAMESPACE}

kubectl rollout status deployment \
    workhours-frontend \
    -n ${APP_NAMESPACE}

################################################################################
# VERIFICA FINALE
################################################################################

echo
echo "[10/10] Verifica finale..."

kubectl exec \
    -n ${POSTGRES_NAMESPACE} \
    ${POSTGRES_POD} \
    -- env PGPASSWORD="${POSTGRES_PASSWORD}" \
    psql \
    -U postgres \
    -d postgres \
    -c "SELECT COUNT(*) FROM workhours;"

echo
echo "=================================================="
echo " RECOVERY COMPLETATO CON SUCCESSO"
echo "=================================================="
echo
