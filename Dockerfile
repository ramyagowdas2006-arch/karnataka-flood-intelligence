FROM node:22-bookworm

RUN apt-get update && apt-get install -y python3 python3-pip && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY . .

RUN npm install

RUN npm run build

RUN pip3 install --break-system-packages -r backend/requirements.txt

ENV NODE_ENV=production

CMD ["npx", "tsx", "server.ts"]
