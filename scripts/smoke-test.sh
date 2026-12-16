#!/usr/bin/env bash
# ==============================================================
# smoke-test.sh — Prueba rápida del stack (curl)
#
# 1. Verifica que el backend y la BD estén arriba (/api/health)
# 2. Crea una solicitud (POST /api/solicitudes)
# 3. Consulta la lista paginada (GET /api/solicitudes)
# 4. Consulta el detalle de la solicitud creada (GET /api/solicitudes/:id)
#
# Uso:
#   ./scripts/smoke-test.sh [BASE_URL]
#   BASE_URL por defecto: http://localhost:3000
# ==============================================================

set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
API="${BASE_URL}/api"

echo "==> Smoke test contra ${API}"

# ---------- 1. Healthcheck ----------
echo -n "[1/4] GET /api/health ... "
HEALTH_CODE=$(curl -s -o /tmp/smoke_health.json -w "%{http_code}" "${API}/health")
if [ "${HEALTH_CODE}" != "200" ]; then
  echo "FALLÓ (HTTP ${HEALTH_CODE})"
  cat /tmp/smoke_health.json
  echo
  echo "¿Está levantado el stack? Ejecuta: docker compose up -d --build"
  exit 1
fi
echo "OK"
cat /tmp/smoke_health.json
echo

# ---------- 2. Crear solicitud ----------
echo -n "[2/4] POST /api/solicitudes ... "
TIMESTAMP=$(date +%s)
SOLICITUD_JSON=$(cat <<EOF
{
  "nombre": "Smoke Test",
  "correo": "smoke+${TIMESTAMP}@ejemplo.com",
  "asunto": "Solicitud de prueba ${TIMESTAMP}",
  "mensaje": "Esta solicitud fue creada por el script de prueba rápida (smoke-test)."
}
EOF
)

CREATE_CODE=$(curl -s -o /tmp/smoke_create.json -w "%{http_code}" \
  -X POST "${API}/solicitudes" \
  -H "Content-Type: application/json" \
  -d "${SOLICITUD_JSON}")

if [ "${CREATE_CODE}" != "201" ]; then
  echo "FALLÓ (HTTP ${CREATE_CODE})"
  cat /tmp/smoke_create.json
  echo
  exit 1
fi

# Extrae el id y estado_correo de la respuesta sin requerir jq
SOLICITUD_ID=$(grep -o '"id":[0-9]*' /tmp/smoke_create.json | head -1 | cut -d':' -f2)
ESTADO=$(grep -o '"estado_correo":"[^"]*"' /tmp/smoke_create.json | head -1 | cut -d'"' -f4)

echo "OK (id=${SOLICITUD_ID}, estado_correo=${ESTADO})"
cat /tmp/smoke_create.json
echo

# ---------- 3. Listar solicitudes ----------
echo -n "[3/4] GET /api/solicitudes?page=1&limit=5 ... "
LIST_CODE=$(curl -s -o /tmp/smoke_list.json -w "%{http_code}" \
  "${API}/solicitudes?page=1&limit=5")
if [ "${LIST_CODE}" != "200" ]; then
  echo "FALLÓ (HTTP ${LIST_CODE})"
  cat /tmp/smoke_list.json
  echo
  exit 1
fi
TOTAL=$(grep -o '"total":[0-9]*' /tmp/smoke_list.json | head -1 | cut -d':' -f2)
echo "OK (total=${TOTAL})"
head -c 600 /tmp/smoke_list.json
echo
echo

# ---------- 4. Detalle ----------
echo -n "[4/4] GET /api/solicitudes/${SOLICITUD_ID} ... "
DETAIL_CODE=$(curl -s -o /tmp/smoke_detail.json -w "%{http_code}" \
  "${API}/solicitudes/${SOLICITUD_ID}")
if [ "${DETAIL_CODE}" != "200" ]; then
  echo "FALLÓ (HTTP ${DETAIL_CODE})"
  cat /tmp/smoke_detail.json
  echo
  exit 1
fi
echo "OK"
cat /tmp/smoke_detail.json
echo

echo "==> Smoke test completado con éxito."
