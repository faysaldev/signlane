FROM node:24-slim AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# The only thing written into the build: where the backend answers.
ARG API_URL=http://api:4200
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN API_URL=$API_URL pnpm build

FROM node:24-slim
ENV NODE_ENV=production PORT=3200 HOSTNAME=0.0.0.0
WORKDIR /app
# Pages are refreshed while it runs, so it must be able to write them.
COPY --from=build --chown=node /app/.next/standalone ./
COPY --from=build /app/.next/static .next/static
COPY --from=build /app/public public
USER node
EXPOSE 3200
CMD ["node", "server.js"]
