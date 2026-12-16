# ---------- Etapa 1: build con Vite (node:20-alpine) ----------
FROM node:20-alpine AS build
WORKDIR /app

# Vite inyecta VITE_API_URL en tiempo de build
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Etapa 2: servido por Nginx (SPA) ----------
FROM nginx:1.27-alpine

# Configuración con try_files para SPA (fallback a index.html)
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Artefactos estáticos generados por Vite
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
