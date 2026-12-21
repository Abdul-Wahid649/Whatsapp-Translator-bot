# whatsapp-translator-bot

## Setup
```bash
npm install
cp .env.example .env   # agar .env maujood na ho
npm start
```

## Endpoints
- `GET /` - "Bot Running"
- `GET /webhook` - Meta webhook verification
- `POST /webhook` - language save karta hai aur text translate karta hai ("0" = band, "1" = shuru)

`.env` me `WHATSAPP_TOKEN` aur `WHATSAPP_PHONE_ID` bharna zaroori hai.

## Verification test
```bash
curl "http://localhost:3000/webhook?hub.mode=subscribe&hub.verify_token=my_bot_123&hub.challenge=12345"
```
Jawab: `12345`
