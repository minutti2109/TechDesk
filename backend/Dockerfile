FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
RUN mkdir -p /app/data
ENV NODE_ENV=production
ENV PORT=4000
ENV DB_PATH=/app/data/techdesk.db
EXPOSE 4000
CMD ["node", "src/server.js"]
