# Checklist de capturas requeridas

Capturas necesarias para evidenciar el funcionamiento de la aplicación.
Guardar en `docs/capturas/` con los nombres sugeridos.

> **Cómo tomar cada captura:** con el stack levantado (`docker compose up -d --build`),
> abrir http://localhost:8080 en el navegador y usar la captura de pantalla del sistema
> (o `cmd+shift+4` en macOS).

---

## 1. Frontend — Formulario de nueva solicitud

- [ ] **Validación de errores** (`docs/capturas/frontend-formulario-errores.png`)
  - Abrir http://localhost:8080/nueva
  - Enviar el formulario vacío (y/o con correo inválido)
  - **Debe verse:** los mensajes de error en rojo bajo cada campo
    ("El nombre es obligatorio", "Correo electrónico inválido", …)

- [ ] **Envío exitoso** (`docs/capturas/frontend-formulario-exito.png`)
  - Rellenar: nombre, correo, asunto y mensaje válidos → pulsar "Crear solicitud"
  - **Debe verse:** la alerta verde "¡Solicitud creada con éxito! (ID N) — Estado del
    correo: ENVIADO" (o ERROR si la API de correos no está configurada)

## 2. Frontend — Lista de solicitudes

- [ ] **Tabla con solicitudes** (`docs/capturas/frontend-lista.png`)
  - Abrir http://localhost:8080/
  - **Debe verse:** la tabla con id, nombre, correo, asunto, badge de estado
    (verde ENVIADO / amarillo PENDIENTE / rojo ERROR), fecha y link "Ver detalle"

- [ ] **Paginación** (opcional) (`docs/capturas/frontend-lista-paginacion.png`)
  - Con más de 5 solicitudes, elegir "5" en "Por página" y pulsar "Siguiente"
  - **Debe verse:** el resumen "Página 2 de N — M solicitudes" y los controles

## 3. Frontend — Detalle de solicitud

- [ ] **Detalle y bitácora** (`docs/capturas/frontend-detalle.png`)
  - Pulsar "Ver detalle" en una fila de la lista (URL `/solicitudes/:id`)
  - **Debe verse:** todos los campos de la solicitud + la sección "Bitácora de correos"
    con código HTTP, fecha y respuesta JSON de cada intento

- [ ] **Detalle 404** (`docs/capturas/frontend-detalle-404.png`)
  - Abrir http://localhost:8080/solicitudes/99999
  - **Debe verse:** la alerta roja "Solicitud no encontrada. No existe ninguna
    solicitud con ID 99999."

## 4. Servicios y API

- [ ] **Healthcheck** (`docs/capturas/api-health.png`)
  - `curl -s http://localhost:3000/api/health`
  - **Debe verse:** `{"status":"ok","db":"connected",...}`

- [ ] **Contenedores en ejecución** (`docs/capturas/docker-compose-ps.png`)
  - `docker compose ps`
  - **Debe verse:** `app-frontend` (8080), `app-backend` (3000), `app-db` (5432)
    con estado `healthy`/`running`

## 5. Correo recibido

- [ ] **Correo en la bandeja de entrada** (`docs/capturas/correo-recibido.png`)
  - Con `API_CORREOS_URL` y `API_CORREOS_KEY` reales configurados en `.env`,
    crear una solicitud desde el formulario con el correo destino real
  - **Debe verse:** el correo recibido en la bandeja, con el asunto y el mensaje
    de la solicitud
  - Alternativa sin API real: mostrar en su lugar la bitácora del detalle con el
    intento de envío (código HTTP y respuesta de la API)

---

## Verificación automática

El script `scripts/smoke-test.sh` cubre la parte funcional de la API:

```bash
./scripts/smoke-test.sh
```

Para una verificación de la UI en navegador headless se puede repetir el flujo descrito
en las secciones 1–3 (formulario, lista, detalle, 404) y guardar las capturas resultantes.
