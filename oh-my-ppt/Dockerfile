FROM node:22-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm && pnpm install --prod --frozen-lockfile

COPY . .

RUN mkdir -p /app/data/sessions

ENV PORT=3000
ENV HOST=0.0.0.0
ENV DB_PATH=/app/data/ohmyppt.db
ENV STORAGE_PATH=/app/data/sessions

EXPOSE 3000

CMD ["npx", "tsx", "src/server/index.ts"]
