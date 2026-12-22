const axios = require('axios');

const API_VERSION = 'v26.0';

function authHeaders() {
  return { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` };
}

function messagesUrl() {
  return `https://graph.facebook.com/${API_VERSION}/${process.env.WHATSAPP_PHONE_ID}/messages`;
}

async function sendTextMessage(to, text) {
  console.log('Reply bhej raha hun:', messagesUrl(), 'to', to);
  const { data } = await axios.post(
    messagesUrl(),
    { messaging_product: 'whatsapp', to, type: 'text', text: { body: text } },
    { headers: authHeaders(), timeout: 10000 }
  );
  console.log('Meta ne reply qabool kiya:', data?.messages?.[0]?.id);
}

// MP3 audio (Buffer) pehle WhatsApp par upload hoti hai, phir bheji jati hai
async function sendAudioMessage(to, audioBuffer) {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', 'audio/mpeg');
  form.append('file', new Blob([audioBuffer], { type: 'audio/mpeg' }), 'reply.mp3');

  const upload = await axios.post(
    `https://graph.facebook.com/${API_VERSION}/${process.env.WHATSAPP_PHONE_ID}/media`,
    form,
    { headers: authHeaders(), timeout: 30000 }
  );

  const { data } = await axios.post(
    messagesUrl(),
    { messaging_product: 'whatsapp', to, type: 'audio', audio: { id: upload.data.id } },
    { headers: authHeaders(), timeout: 10000 }
  );
  console.log('Audio reply qabool hui:', data?.messages?.[0]?.id);
}

module.exports = { sendTextMessage, sendAudioMessage };