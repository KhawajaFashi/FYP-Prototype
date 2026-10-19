FROM node:22-alpine
WORKDIR /app
COPY server.mjs process.service.mjs index.html dashboard.js styles.css ./
USER 1000:1000
CMD ["node", "server.mjs"]
