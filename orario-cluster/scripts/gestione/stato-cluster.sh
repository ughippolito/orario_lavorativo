#! /bin/bash
#
echo ""
echo "Stato cluster:"
echo ""
kubectl get nodes -o wide
echo ""
kubectl get pod -o wide -n gestione-orario
echo ""
kubectl get pod -o wide -n postgres
echo ""
