FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5173

COPY --chown=node:node server.mjs index.html styles.css favicon.svg ./
COPY --chown=node:node src ./src
COPY --chown=node:node vendor/jszip.min.js ./vendor/jszip.min.js

USER node
EXPOSE 5173
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.mjs"]
