FROM node:18-alpine
WORKDIR /app
COPY dealkart-backend/package*.json ./
RUN npm install
COPY dealkart-backend/ ./
EXPOSE 4000
CMD ["npm", "start"]

