# Stage 1: Build React Frontend
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Production Server + Static Client
FROM node:22-alpine
WORKDIR /app/server

# Install build tools for better-sqlite3 native bindings if needed
RUN apk add --no-cache python3 make g++

COPY server/package*.json ./
RUN npm ci --only=production

COPY server/ ./
COPY --from=client-builder /app/client/dist /app/client/dist

ENV PORT=3001
ENV NODE_ENV=production

EXPOSE 3001

CMD ["node", "src/server.js"]
