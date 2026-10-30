FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402
RUN apk add --no-cache nmap=7.99-r0
WORKDIR /opt/crucible
COPY nmap-engine.mjs ./nmap-engine.mjs
USER 1000:1000
ENTRYPOINT ["node"]
