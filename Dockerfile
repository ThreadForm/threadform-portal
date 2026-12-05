FROM node:22-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG API_GATEWAY_URL=http://api-gateway:8081
ENV API_GATEWAY_URL=${API_GATEWAY_URL}
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

RUN npm run build

EXPOSE 3000
CMD ["npm", "run", "start"]
