#!/bin/bash
set -euo pipefail

CLUSTER_NAME="orario-cluster"
K3D_CONFIG="$INSTALL_DIR/orario_lavorativo/orario-cluster/k8s/config_yaml"
K8S_DASH_DIR="$INSTALL_DIR/orario_lavorativo/orario-cluster/k8s/dash_yaml"
K8S_APP_DIR="$INSTALL_DIR/orario_lavorativo/orario-cluster/k8s/appl_yaml"
SCRIPTS_DIR="$INSTALL_DIR/orario_lavorativo/orario-cluster/scripts/servizio"
NAMESPACE="gestione-orario"
FQDN_APP="orario.local"
FQDN_DASH="dashboard.local"

echo ""
echo "🧹 Rimuovo eventuale cluster $CLUSTER_NAME esistente..."
k3d cluster delete "$CLUSTER_NAME" >/dev/null 2>&1 || true
echo "✔  Cluster esistemte rimosso ..."
echo ""
echo "🚀 Creo cluster..."
k3d cluster create --config "$K3D_CONFIG/k3d-orario.yaml"
echo ""
echo "⏳ Attendo API server..."
until kubectl get --raw=/healthz >/dev/null 2>&1; do
  echo "⏳ API server non ancora pronto..."
  sleep 2
done
echo "✔  API server pronto!"
echo ""

echo "⏳ Attendo bootstrap del cluster..."

kubectl wait \
  --for=condition=Available \
  deployment/coredns \
  -n kube-system \
  --timeout=600s

echo "✔ CoreDNS disponibile"

################################################################################
# Attesa completamento Job Helm K3s
################################################################################

echo ""
echo "⏳ Attendo installazione chart K3s..."

until kubectl get job -n kube-system helm-install-traefik >/dev/null 2>&1
do
    sleep 2
done

echo "✔ Installazione Traefik completata"

################################################################################
# Attesa deployment Traefik
################################################################################

echo ""
echo "⏳ Attendo deployment Traefik..."

kubectl rollout status \
  deployment/traefik \
  -n kube-system \
  --timeout=600s

echo "✔ Traefik disponibile"

################################################################################
# Attesa CRD Traefik
################################################################################

echo ""
echo "⏳ Attendo registrazione CRD Traefik..."

until kubectl get crd ingressroutes.traefik.io >/dev/null 2>&1 \
   && kubectl get crd middlewares.traefik.io >/dev/null 2>&1 \
   && kubectl get crd serverstransports.traefik.io >/dev/null 2>&1
do
    sleep 2
done

echo "✔ CRD Traefik disponibili"

################################################################################
# Label e taint
################################################################################

echo ""
echo "🏷  Applico label e taint..."

kubectl taint nodes k3d-orario-cluster-server-0 \
  node-role.kubernetes.io/control-plane=:NoSchedule \
  --overwrite

kubectl taint nodes k3d-orario-cluster-server-1 \
  node-role.kubernetes.io/control-plane=:NoSchedule \
  --overwrite

kubectl taint nodes k3d-orario-cluster-server-2 \
  node-role.kubernetes.io/control-plane=:NoSchedule \
  --overwrite

kubectl label nodes k3d-orario-cluster-agent-0 \
  node-role.kubernetes.io/worker=worker \
  --overwrite

kubectl label nodes k3d-orario-cluster-agent-1 \
  node-role.kubernetes.io/worker=worker \
  --overwrite

kubectl label nodes k3d-orario-cluster-agent-2 \
  node-role.kubernetes.io/worker=worker \
  --overwrite

################################################################################
# Applicazione manifest applicativi
################################################################################

echo ""
echo "📄 Applico manifest applicazione..."

cd "$K8S_APP_DIR"
kubectl apply -f .

################################################################################
# Dashboard
################################################################################

echo ""
echo "⏳ Attendo namespace dashboard..."

until kubectl get ns kubernetes-dashboard >/dev/null 2>&1
do
    sleep 2
done

echo "✔ Namespace dashboard disponibile"

echo ""
$SCRIPTS_DIR/update-token.sh
echo ""
echo "✔  Applicazione avviata!"
echo "https://$FQDN_APP"
echo ""
echo "✔  Dashboard avviata!"
echo "https://$FQDN_DASH"
echo ""
echo "🎉 Cluster creato e configurato!"
echo ""
