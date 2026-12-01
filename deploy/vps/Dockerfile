FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && apt-get clean
WORKDIR /app
COPY package.json ./
COPY client ./client
COPY server ./server
RUN npm run build

FROM build AS api
WORKDIR /app/server
ENV NODE_ENV=production
USER node
CMD ["sh", "-ec", "./node_modules/.bin/prisma migrate deploy && exec node dist/index.js"]

FROM nginx:stable-alpine AS web
COPY --from=build /app/client/dist/ /usr/share/nginx/html/
