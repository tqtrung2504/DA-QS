# Stage 1: Build frontend
FROM node:18-alpine AS build
WORKDIR /app

# Copy và cài dependency
COPY package*.json ./
RUN npm ci

# Copy toàn bộ source và build
COPY . .
RUN npm run build

# Stage 2: Serve bằng Nginx
FROM nginx:1.27-alpine
WORKDIR /usr/share/nginx/html

# Xóa nội dung mặc định của nginx
RUN rm -rf ./*

# Copy build output từ stage build
COPY --from=build /app/dist ./

# Nginx config cho SPA routing + proxy /api
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]