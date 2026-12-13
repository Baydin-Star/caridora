FROM node:24-alpine

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY index.html ./
COPY admin.html ./
COPY styles ./styles
COPY scripts ./scripts
COPY public ./public

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=4173

EXPOSE 4173

CMD ["node", "--no-warnings", "server.js"]
