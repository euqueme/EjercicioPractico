#!/usr/bin/env bash
# Verificación rápida end-to-end de los 4 endpoints HTTP principales.
# Requisitos: curl y python3. El stack debe estar levantado con docker compose.
# Uso: ./scripts/verify.sh [BASE_URL]
# BASE_URL por defecto: http://localhost:3000
set -Eeuo pipefail
BASE_URL="${1:-http://localhost:3000}"
API="${BASE_URL%/}/api"
TMP_DIR="$(mktemp -d)"
SOLICITUD_ID=""

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT
fail() {
  printf '\n✗ %s\n' "$1" >&2
  exit 1
}

request() {
  local method="$1" url="$2" output="$3"; shift 3
  curl --silent --show-error --max-time 20 \
    --request "$method" --output "$output" --write-out '%{http_code}' "$url" "$@"
}

expect_status() {
  local actual="$1" expected="$2" label="$3" body_file="$4"
  if [[ "$actual" != "$expected" ]]; then
    printf '\n✗ %s: esperaba HTTP %s, recibí HTTP %s\n' "$label" "$expected" "$actual" >&2
    cat "$body_file" >&2 || true
    printf '\n' >&2
    exit 1
  fi
  printf '✓ %s (HTTP %s)\n' "$label" "$actual"
}

printf 'Verificación E2E contra %s\n\n' "$API"

# 1. GET /api/health (backend puede tardar unos segundos en iniciar)
STATUS="000"
for attempt in {1..20}; do
  STATUS="$(request GET "$API/health" "$TMP_DIR/health.json" 2>/dev/null || true)"
  [[ "$STATUS" == "200" ]] && break
  sleep 1
done
expect_status "$STATUS" 200 'GET /api/health' "$TMP_DIR/health.json"
python3 - "$TMP_DIR/health.json" <<'PY'
import json, sys
with open(sys.argv[1], encoding='utf-8') as f:
    data = json.load(f)
if data.get('status') != 'ok' or data.get('db') != 'connected':
    raise SystemExit(f"Health inesperado: {data}")
print(f"  status={data['status']}, db={data['db']}")
PY
# 2. POST /api/solicitudes
STAMP="$(date +%s)"
PAYLOAD="$(python3 - "$STAMP" <<'PY'
import json, sys
stamp = sys.argv[1]
print(json.dumps({
    'nombre': 'Verificación E2E',
    'correo': f'verificacion+{stamp}@ejemplo.com',
    'asunto': f'Solicitud de prueba {stamp}',
    'mensaje': 'Solicitud generada por scripts/verify.sh para verificar la API end-to-end.'
}))
PY
)"
STATUS="$(request POST "$API/solicitudes" "$TMP_DIR/create.json" \
  --header 'Content-Type: application/json' --data "$PAYLOAD")"
expect_status "$STATUS" 201 'POST /api/solicitudes' "$TMP_DIR/create.json"
SOLICITUD_ID="$(python3 - "$TMP_DIR/create.json" <<'PY'
import json, sys
with open(sys.argv[1], encoding='utf-8') as f:
    data = json.load(f)
if not isinstance(data.get('id'), int):
    raise SystemExit(f"Respuesta sin id numérico: {data}")
if data.get('estado_correo') not in {'PENDIENTE', 'ENVIADO', 'ERROR'}:
    raise SystemExit(f"estado_correo inesperado: {data}")
print(data['id'])
PY
)"
ESTADO="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["estado_correo"])' "$TMP_DIR/create.json")"
printf '  solicitud id=%s, estado_correo=%s\n' "$SOLICITUD_ID" "$ESTADO"

# 3. GET /api/solicitudes?page=1&limit=10
STATUS="$(request GET "$API/solicitudes?page=1&limit=10" "$TMP_DIR/list.json")"
expect_status "$STATUS" 200 'GET /api/solicitudes?page=1&limit=10' "$TMP_DIR/list.json"
python3 - "$TMP_DIR/list.json" "$SOLICITUD_ID" <<'PY'
import json, sys
with open(sys.argv[1], encoding='utf-8') as f:
    data = json.load(f)
solicitud_id = int(sys.argv[2])
if not isinstance(data.get('data'), list) or not isinstance(data.get('total'), int):
    raise SystemExit(f"Respuesta paginada inválida: {data}")
if not any(item.get('id') == solicitud_id for item in data['data']):
    raise SystemExit(f"La solicitud {solicitud_id} no aparece en esta página")
print(f"  total={data['total']}, page={data['page']}, incluye id={solicitud_id}")
PY
# 4. GET /api/solicitudes/:id (incluye bitácora)
STATUS="$(request GET "$API/solicitudes/$SOLICITUD_ID" "$TMP_DIR/detail.json")"
expect_status "$STATUS" 200 "GET /api/solicitudes/$SOLICITUD_ID" "$TMP_DIR/detail.json"
python3 - "$TMP_DIR/detail.json" "$SOLICITUD_ID" <<'PY'
import json, sys
with open(sys.argv[1], encoding='utf-8') as f:
    data = json.load(f)
if data.get('id') != int(sys.argv[2]):
    raise SystemExit(f"Id inesperado en detalle: {data.get('id')}")
if not isinstance(data.get('bitacora'), list):
    raise SystemExit('El detalle no incluye bitacora[]')
if not data['bitacora']:
    raise SystemExit('Se esperaba al menos una entrada de bitácora para el intento de correo')
if data.get('estado_correo') not in {'ENVIADO', 'ERROR', 'PENDIENTE'}:
    raise SystemExit(f"estado_correo inesperado: {data.get('estado_correo')}")
print(f"  estado_correo={data.get('estado_correo')}, entradas bitácora={len(data['bitacora'])}")
PY
printf '\n✓ Verificación completada. Solicitud de prueba: id=%s\n' "$SOLICITUD_ID"
