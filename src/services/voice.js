// Voice functions - agle steps me
const axios = require('axios');

const API_VERSION = 'v26.0';

// OPENAI_API_KEY ho to OpenAI, warna Groq (free plan)
function getProvider() {
  if (process.env.OPENAI_API_KEY) {
    return {
      url: 'https://api.openai.com/v1/audio/transcriptions',
      key: process.env.OPENAI_API_KEY,
      model: 'gpt-transcribe',
    };
  }
  if (process.env.GROQ_API_KEY) {
    return {
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      key: process.env.GROQ_API_KEY,
      model: 'whisper-large-v3',
    };
  }
  return null;
}

// Media ID se URL lo, phir audio download karo
async function downloadAudio(mediaId) {
  const headers = { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` };
  const { data: media } = await axios.get(
    `https://graph.facebook.com/${API_VERSION}/${mediaId}`,
    { headers, timeout: 15000 }
  );
  const file = await axios.get(media.url, { headers, responseType: 'arraybuffer', timeout: 30000 });
  return { buffer: file.data, mimeType: media.mime_type.split(';')[0] };
}

async function transcribeAudio(mediaId) {
  const provider = getProvider();
  const { buffer, mimeType } = await downloadAudio(mediaId);

  const extension = { 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' }[mimeType] ?? 'ogg';
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `voice.${extension}`);
  form.append('model', provider.model);

  const { data } = await axios.post(provider.url, form, {
    headers: { Authorization: `Bearer ${provider.key}` },
    timeout: 60000,
  });
  return data.text?.trim() ?? '';
}

module.exports = { transcribeAudio, getProvider };