FROM node:22-alpine AS builder_image

WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM node:22-alpine
RUN apk add --no-cache docker-cli docker-cli-compose docker-cli-buildx
WORKDIR /app
COPY --from=builder_image /app/node_modules ./node_modules
COPY . .
EXPOSE 5000
ENV HOST=0.0.0.0
CMD ["npm", "run", "dev:backend"]
