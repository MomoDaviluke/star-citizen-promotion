#!/usr/bin/env bash
set -euo pipefail
umask 077
chart=deploy/helm/stellar-nexus
namespace="stellar-$STAGE"
for ref in "$API_IMAGE" "$MIGRATE_IMAGE"; do
  [[ "$ref" =~ ^ghcr.io/.+@sha256:[0-9a-f]{64}$ ]]
done
values="$RUNNER_TEMP/values.yaml"
printf '%s\n' "${HELM_VALUES:-}" > "$values"
args=(stellar-nexus "$chart" --namespace "$namespace" -f "$values"
  --set-string "image=$API_IMAGE" --set-string "migrate.image=$MIGRATE_IMAGE")
if [[ -z "${CLUSTER_CONFIG:-}" ]]; then
  echo "::notice::No $STAGE credentials. Manifest dry-run only, no deployment or promotion."
  helm template "${args[@]}" >/dev/null
  echo "deployed=false" >> "$GITHUB_OUTPUT"
  exit 0
fi
[[ -n "${HELM_VALUES:-}" ]]
if [[ "$STAGE" == production ]]; then
  node --input-type=module <<'NODE'
import { passesRelease } from './load-tests/config/thresholds.mjs'
const report = JSON.parse(process.env.SLO_REPORT)
if (report.image !== process.env.API_IMAGE || !passesRelease(report)) throw Error('Missing or failed staging SLO evidence')
NODE
fi
export KUBECONFIG="$RUNNER_TEMP/cluster"
printf '%s' "$CLUSTER_CONFIG" > "$KUBECONFIG"
unset CLUSTER_CONFIG
trap 'rm -f "$KUBECONFIG" "$values"; if [[ -n "${pid:-}" ]]; then kill "$pid" || true; fi' EXIT
previous=$(helm list -n "$namespace" --filter '^stellar-nexus$' -o json | jq -r '.[0].revision // empty')
helm upgrade --install "${args[@]}" --atomic --timeout 5m --history-max 10
kubectl -n "$namespace" port-forward service/stellar-nexus-api 13001:3001 &
pid=$!
smoke() {
  curl -fsS --retry 10 --retry-connrefused --retry-delay 2 --max-time 5 "http://127.0.0.1:13001$1" | jq -e "$2"
}
if smoke /health/ready '.status == "ok"' && smoke /api/v1/stats '.success == true and (.data | type == "object")'; then
  echo "deployed=true" >> "$GITHUB_OUTPUT"
else
  if [[ -n "$previous" ]]; then
    helm rollback stellar-nexus "$previous" -n "$namespace" --wait --timeout 5m
  else
    helm uninstall stellar-nexus -n "$namespace" --wait
  fi
  exit 1
fi
