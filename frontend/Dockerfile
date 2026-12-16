FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/spreadsheets/package.json packages/spreadsheets/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace frontend --include-workspace-root=false
COPY frontend frontend
# A conferência do broadsheet.css com o protótipo (npm run build) roda fora do Docker:
# Prototipagem/ não entra no contexto da imagem.
WORKDIR /app/frontend
RUN npx ng build

FROM nginx:1.29-alpine
# Template: na partida o nginx troca ${API_UPSTREAM} e grava /etc/nginx/conf.d/default.conf.
COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
ENV API_UPSTREAM=http://host.docker.internal:3000
COPY --from=build /app/frontend/dist/frontend/browser /usr/share/nginx/html
