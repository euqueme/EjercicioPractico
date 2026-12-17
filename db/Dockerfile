# Imagen PostgreSQL oficial con el esquema inicial del proyecto.
# Los scripts en /docker-entrypoint-initdb.d se ejecutan al crear un volumen vacío.
FROM postgres:16-alpine

COPY init/init.sql /docker-entrypoint-initdb.d/01-init.sql
