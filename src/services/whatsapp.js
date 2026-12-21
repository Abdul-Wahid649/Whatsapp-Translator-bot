const axios = require('axios');

const API_VERSION = 'v26.0';

async function sendTextMessage(to, text) {
  const url = `https://graph.facebook.com/${API_VERSION}/${process.env.WHATSAPP_PHONE_ID}/messages`;

  console.log('Reply bhej raha hun:', url, 'to', to);
  const { data } = await axios.post(
    url,
    { messaging_product: 'whatsapp', to, type: 'text', text: { body: text } },
    {
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
      timeout: 10000,
    }
  );
  console.log('Meta ne reply qabool kiya:', data?.messages?.[0]?.id);
}

// Baad me use karenge
async function sendAudioMessage(to, audioUrl) {}

module.exports = { sendTextMessage, sendAudioMessage };
