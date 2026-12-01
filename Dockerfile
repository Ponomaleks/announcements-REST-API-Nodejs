FROM node:24-alpine

# Patch OS packages (zlib, openssl, musl) and npm's bundled deps
# (brace-expansion, pacote, sigstore, picomatch, ip-address) flagged in the base image
RUN apk upgrade --no-cache \
  && npm install -g npm@latest \
  && npm cache clean --force

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]