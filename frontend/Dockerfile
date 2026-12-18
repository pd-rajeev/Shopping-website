FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG SOUNDARYA_API_URL
ENV SOUNDARYA_API_URL=${SOUNDARYA_API_URL} NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-slim
WORKDIR /app
ARG SOUNDARYA_API_URL
ENV SOUNDARYA_API_URL=${SOUNDARYA_API_URL} NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
