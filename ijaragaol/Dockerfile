FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_FILE=/data/ijaragaol.db
# ffmpeg: chatdagi ovozli xabarlarni barcha telefonlarda eshitiladigan formatga (m4a) o'tkazadi
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# tsx is a devDependency but runs the TypeScript server, so keep it
RUN npm ci --include=dev && npm cache clean --force
COPY server ./server
COPY --from=build /app/web/dist ./web/dist
COPY web/public ./web/public
VOLUME /data
EXPOSE 3000
CMD ["node", "--experimental-sqlite", "--no-warnings", "--import", "tsx", "server/index.ts"]
