FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402
WORKDIR /app
COPY server.mjs process.service.mjs index.html dashboard.js styles.css ./
USER 1000:1000
CMD ["node", "server.mjs"]
