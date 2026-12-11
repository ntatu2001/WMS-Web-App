# syntax=docker/dockerfile:1

# ---- Build ----
FROM node:22-slim AS build
WORKDIR /app

# Cài dependency trước để tận dụng layer cache
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Vite gắn các biến VITE_* vào mã lúc build, nên đổi URL thì phải build lại image
# (docker build --build-arg VITE_API_BASE_URL=...). URL phải kết thúc bằng "/".
ARG VITE_API_BASE_URL=https://wms-backend-practice.onrender.com/WarehouseAPI/
ARG VITE_SCHEDULING_BASE_URL=https://wms-slap-algorithm.onrender.com/api/
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
# AI Service chưa deploy: bỏ trống thì trợ lý được ẩn
ARG VITE_AI_BASE_URL=
ENV VITE_AI_BASE_URL=$VITE_AI_BASE_URL
ENV VITE_SCHEDULING_BASE_URL=$VITE_SCHEDULING_BASE_URL

RUN npm run build

# ---- Serve ----
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
