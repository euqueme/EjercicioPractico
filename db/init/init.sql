-- =====================================================
-- init.sql - Esquema inicial PostgreSQL 16
-- Se ejecuta automáticamente SOLO en el primer arranque
-- del volumen (docker-entrypoint-initdb.d)
-- =====================================================

-- ---------- Tabla: solicitudes ----------
CREATE TABLE IF NOT EXISTS solicitudes (
    id            SERIAL PRIMARY KEY,
    nombre        VARCHAR(100)  NOT NULL,
    correo        VARCHAR(150)  NOT NULL,
    asunto        VARCHAR(200)  NOT NULL,
    mensaje       TEXT          NOT NULL,
    estado_correo VARCHAR(20)   DEFAULT 'PENDIENTE',
    creado_en     TIMESTAMP     DEFAULT NOW(),

    CONSTRAINT chk_estado_correo
        CHECK (estado_correo IN ('PENDIENTE', 'ENVIADO', 'ERROR'))
);

-- Índice para consultas por estado (procesamiento de envíos pendientes)
CREATE INDEX IF NOT EXISTS idx_solicitudes_estado
    ON solicitudes (estado_correo);

-- Índice para ordenar por fecha de creación
CREATE INDEX IF NOT EXISTS idx_solicitudes_creado_en
    ON solicitudes (creado_en DESC);

-- ---------- Tabla: bitacora_correos ----------
CREATE TABLE IF NOT EXISTS bitacora_correos (
    id           SERIAL PRIMARY KEY,
    solicitud_id INTEGER REFERENCES solicitudes(id) ON DELETE CASCADE,
    respuesta_api JSONB,
    codigo_http  INTEGER,
    fecha_envio  TIMESTAMP DEFAULT NOW()
);

-- Índice para consultar el historial de una solicitud
CREATE INDEX IF NOT EXISTS idx_bitacora_solicitud
    ON bitacora_correos (solicitud_id);

-- Índice GIN para búsquedas dentro del JSONB de respuesta
CREATE INDEX IF NOT EXISTS idx_bitacora_respuesta
    ON bitacora_correos USING GIN (respuesta_api);
