#!/bin/bash

CLUSTER_NAME="${CLUSTER_NAME:-orario-cluster}"
START_TIMEOUT=120
EXPECTED_NODES=6

echo ""
echo "==== Avvio controllato del cluster k3d: ${CLUSTER_NAME} ===="
echo ""

# Rimozione del container temporaneo di manutenzione
docker rm -f cluster-maintenance >/dev/null 2>&1 || true

# Verifica se il Load Balancer è già attivo
LB_CONTAINER=$(docker ps \
    --filter "name=k3d-${CLUSTER_NAME}-serverlb" \
    --filter "status=running" -q)

if [ -z "$LB_CONTAINER" ]; then

    echo "Avvio cluster..."
    echo "Timeout massimo: ${START_TIMEOUT} secondi"
    echo ""

    timeout --signal=INT --kill-after=10s \
        "${START_TIMEOUT}s" \
        k3d cluster start "${CLUSTER_NAME}"

    START_RC=$?

    if [ "$START_RC" -eq 124 ]; then
        echo ""
        echo "ATTENZIONE: timeout durante l'avvio k3d."
        echo "Verifichiamo lo stato effettivo del cluster..."

    elif [ "$START_RC" -ne 0 ]; then
        echo ""
        echo "ATTENZIONE: k3d ha restituito il codice ${START_RC}."
        echo "Verifichiamo comunque lo stato del cluster..."
    fi

else
    echo "Load Balancer già attivo."
    echo "Verifichiamo lo stato Kubernetes..."
fi

echo ""
echo "Attesa disponibilità dei nodi Kubernetes..."

# Attesa massima di 60 secondi
READY=false

for i in $(seq 1 12); do

    NODES=$(kubectl get nodes \
        --no-headers \
        --request-timeout=5s 2>/dev/null)

    TOTAL=$(echo "$NODES" | grep -c '^k3d-')
    READY_COUNT=$(echo "$NODES" | awk '$2=="Ready"' | wc -l)

    echo "Controllo $i/12: $READY_COUNT/$TOTAL nodi Ready"

    if [ "$TOTAL" -eq "$EXPECTED_NODES" ] &&
       [ "$READY_COUNT" -eq "$EXPECTED_NODES" ]; then

        READY=true
        break
    fi

    sleep 5
done

if [ "$READY" != "true" ]; then
    echo ""
    echo "ERRORE: cluster Kubernetes non completamente operativo."
    echo "Nessun riavvio forzato eseguito."
    exit 1
fi

echo ""
echo "Cluster Kubernetes operativo."

echo ""
echo "Stato corrente dei nodi:"
kubectl get nodes -o wide

echo ""
echo "Pod applicazione WorkHours:"
kubectl get pods -o wide -n gestione-orario

echo ""
echo "Pod PostgreSQL:"
kubectl get pods -o wide -n postgres

echo ""
echo "==== Avvio completato con successo. ===="
echo ""
