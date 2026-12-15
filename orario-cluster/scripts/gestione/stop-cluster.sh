#!/bin/bash

CLUSTER_NAME="${CLUSTER_NAME:-orario-cluster}"

# Controlla se ci sono container attivi legati al cluster
RUNNING_CONTAINERS=$(docker ps --filter "name=k3d-${CLUSTER_NAME}-" -q)

if [ -z "$RUNNING_CONTAINERS" ]; then
        echo ""
        echo "Cluster $CLUSTER_NAME già fermo."
        echo ""
else
        echo ""
        echo "==== Arresto controllato del cluster k3d: ${CLUSTER_NAME} ===="
	k3d cluster stop "${CLUSTER_NAME}"
        echo ""
        echo "Stato iniziale:"
        kubectl get nodes -o wide 2>/dev/null || echo "Impossibile contattare il cluster (già irraggiungibile)"
        kubectl get pod -o wide -n gestione-orario 2>/dev/null || true
        echo ""
        echo "Arresto cluster..."
	echo ""
	docker rm -f cluster-maintenance >/dev/null 2>&1 || true
	docker run -d \
  	  --name cluster-maintenance \
  	  --restart unless-stopped \
  	  -p 80:80 \
  	  -p 443:443 \
          -v /home/uaippolito/orario_lavorativo/orario-cluster/file/maintenance-page/html:/usr/share/nginx/html:ro \
          -v /home/uaippolito/orario_lavorativo/orario-cluster/certs:/etc/nginx/certs:ro \
          -v /home/uaippolito/orario_lavorativo/orario-cluster/file/maintenance-page/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro \
             nginx:alpine
        echo ""
        echo "==== 🟢 Arresto completato. ===="
        echo ""
fi
