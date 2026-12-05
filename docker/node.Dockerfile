# syntax=docker/dockerfile:1
# AI gateway: provider adapters and tool-use loop for the agent chat.
FROM node:25-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev && npm cache clean --force

COPY --chown=node:node server server
COPY --chown=node:node src/core src/core

USER node
EXPOSE 8787

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=4 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["npm", "run", "start:api"]
