FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM python:3.12-slim
RUN pip install --no-cache-dir brotli==1.1.0
WORKDIR /app
COPY server.py ./
COPY --from=build /app/dist ./dist
ENV STATIC_DIR=/app/dist/client
EXPOSE 8081
CMD ["python3", "-u", "server.py"]
