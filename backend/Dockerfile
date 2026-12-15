FROM node:24-alpine
WORKDIR /app/backend
COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p /var/lib/farmacia/uploads && chown node:node /var/lib/farmacia/uploads
COPY core.js server.cjs ./
COPY --from=datos_iniciales / /app/database/
USER node
EXPOSE 3000
CMD ["node", "server.cjs"]
