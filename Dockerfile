FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
# config.yaml 不打入镜像，通过 docker volume mount 在运行时注入，避免 API Key 泄露到镜像层
EXPOSE 3000
CMD ["node", "dist/index.js"]
