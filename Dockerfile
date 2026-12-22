FROM node:24-slim AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Bake in the storage policy, API proxy destination and public origin for preview images.
ARG S3_PUBLIC_ENDPOINT
ARG API_URL
ARG APP_URL=http://localhost:3200
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN APP_URL="$APP_URL" S3_PUBLIC_ENDPOINT=$S3_PUBLIC_ENDPOINT API_URL=$API_URL pnpm build

FROM node:24-slim
ENV NODE_ENV=production PORT=3200 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static .next/static
COPY --from=build /app/public public
USER node
EXPOSE 3200
CMD ["node", "server.js"]
