# Imagem da API e do trabalhador (mesma imagem, comandos diferentes no docker-compose.yml).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/spreadsheets/package.json packages/spreadsheets/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace @rag-ofertas/spreadsheets --workspace backend --include-workspace-root=false
COPY packages/spreadsheets packages/spreadsheets
COPY backend backend
RUN npm run build -w @rag-ofertas/spreadsheets && npm run build -w backend

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
# Reconhecimento de texto dos PDFs digitalizados (add-document-ingestion): Poppler e Tesseract, português e espanhol.
RUN apk add --no-cache poppler-utils tesseract-ocr tesseract-ocr-data-por tesseract-ocr-data-spa
COPY package.json package-lock.json ./
COPY packages/spreadsheets/package.json packages/spreadsheets/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --workspace @rag-ofertas/spreadsheets --workspace backend --include-workspace-root=false
COPY --from=build /app/packages/spreadsheets/dist packages/spreadsheets/dist
# Mapa declarativo de extração da planilha de custo, lido em tempo de execução.
COPY packages/spreadsheets/maps packages/spreadsheets/maps
COPY --from=build /app/backend/dist backend/dist
COPY backend/migrations backend/migrations
USER node
CMD ["node", "backend/dist/main.js"]
