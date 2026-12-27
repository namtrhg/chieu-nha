FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3300
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.js room.js ./
COPY shared ./shared
COPY public ./public
USER node
EXPOSE 3300
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO /dev/null "http://127.0.0.1:$PORT/healthz" || exit 1
# Gọi thẳng node (không qua npm) để nhận được SIGTERM khi host tắt container
CMD ["node", "server.js"]
