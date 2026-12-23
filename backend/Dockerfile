FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# prisma generate needs some DATABASE_URL; it does not connect
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate --config prisma7.config.ts && npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma7.config.ts ./
COPY --from=build /app/src/generated ./src/generated
RUN mkdir -p uploads && chown -R node:node /app
USER node
EXPOSE 3000
# apply pending migrations, then start
CMD ["sh", "-c", "npx prisma migrate deploy --config prisma7.config.ts && node dist/main.js"]
