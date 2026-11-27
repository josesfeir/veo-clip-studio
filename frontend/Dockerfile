# Veo Clip Studio - Frontend Dockerfile
FROM node:20-alpine

WORKDIR /app

# Dependencias
COPY package.json ./
RUN npm install

# Código
COPY . .

EXPOSE 3000

# Next.js en modo desarrollo con hot-reload
CMD ["npm", "run", "dev", "--", "-H", "0.0.0.0"]
