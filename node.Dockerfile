FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY server server
COPY src/core src/core
EXPOSE 8787
CMD ["npm", "run", "start:api"]
