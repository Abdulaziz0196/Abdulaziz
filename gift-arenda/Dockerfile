FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY web ./web
ENV PORT=3000 DB_FILE=/data/gift-arenda.db
EXPOSE 3000
CMD ["node", "--no-warnings", "src/server.js"]
