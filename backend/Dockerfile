# Imagem da API e do trabalhador (mesma imagem, comandos diferentes no docker-compose.yml).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/planilhas/package.json packages/planilhas/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace @rag-ofertas/planilhas --workspace backend --include-workspace-root=false
COPY packages/planilhas packages/planilhas
COPY backend backend
RUN npm run build -w @rag-ofertas/planilhas && npm run build -w backend

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/planilhas/package.json packages/planilhas/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --workspace @rag-ofertas/planilhas --workspace backend --include-workspace-root=false
COPY --from=build /app/packages/planilhas/dist packages/planilhas/dist
# Mapa declarativo de extração da planilha de custo, lido em tempo de execução.
COPY packages/planilhas/mapas packages/planilhas/mapas
COPY --from=build /app/backend/dist backend/dist
COPY backend/migrations backend/migrations
USER node
CMD ["node", "backend/dist/main.js"]
