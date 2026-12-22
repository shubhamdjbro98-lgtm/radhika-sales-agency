FROM node:22-slim
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Ensure data directory exists for SQLite
RUN mkdir -p /app/data

CMD ["node", "server.js"]
