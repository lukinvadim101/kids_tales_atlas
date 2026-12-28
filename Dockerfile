FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tesseract-ocr gosu \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY scripts/setup-scan-ocr.mjs ./scripts/
COPY public/js/scan-page.js ./public/js/
RUN node scripts/setup-scan-ocr.mjs
COPY catalog/ ./catalog/
COPY data/ ./data/
COPY db/ ./db/
COPY server/ ./server/
COPY scripts/ ./scripts/
COPY public/ ./public/
ENV NODE_ENV=production ATLAS_HOSTED=1 ATLAS_ONLINE=1 PORT=10000 OMP_THREAD_LIMIT=1
EXPOSE 10000
CMD ["sh", "scripts/start-container.sh"]
