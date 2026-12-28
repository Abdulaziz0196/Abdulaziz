FROM node:22-alpine
WORKDIR /app/shift09-server
COPY shift09-server/package*.json ./
RUN npm ci --omit=dev
COPY shift09-server/server.mjs ./
COPY docs/shift09 /app/docs/shift09
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
