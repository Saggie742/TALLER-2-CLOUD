# Compila React y TypeScript con las dependencias del package-lock.json.
FROM node:24.24.0-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build

# La imagen final sirve los archivos compilados mediante Nginx.
FROM nginx:1.30.9-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]