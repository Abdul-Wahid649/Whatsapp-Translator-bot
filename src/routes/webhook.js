const express = require('express');
const { getUser, saveUser } = require('../models/User');
const { sendTextMessage } = require('../services/whatsapp');
const { detectLanguage, translateText, LANGUAGE_CODES } = require('../services/translator');
const { transcribeAudio, getProvider } = require('../services/voice');

const router = express.Router();

const WELCOME =
  'Assalam o Alaikum! Me Translator hun. Aapko kis language me samajhna hai? Bol ke batao ya likh ke bhejo - Urdu, English, Sindhi, Arabic';

// Har language ke mumkin naam (English, Roman aur apni script)
const LANGUAGES = {
  Urdu: ['urdu', 'اردو'],
  English: ['english', 'angrezi', 'انگریزی', 'انگلش'],
  Sindhi: ['sindhi', 'سنڌي', 'سندھی'],
  Arabic: ['arabic', 'arbi', 'عربي', 'عربی', 'العربية'],
  Hindi: ['hindi', 'हिंदी', 'हिन्दी', 'ہندی'],
  Pashto: ['pashto', 'pushto', 'پښتو', 'پشتو'],
};

// Sirf poora lafz match hota hai. Zero ya ek se zyada language ho to null.
function findLanguageName(text) {
  const words = text.toLowerCase().split(/[^\p{L}\p{M}]+/u);
  const found = Object.keys(LANGUAGES).filter((lang) =>
    LANGUAGES[lang].some((name) => words.includes(name))
  );
  return found.length === 1 ? found[0] : null;
}

// Jis user ki language saved hai
async function handleSavedUser(user, text) {
  const { phone, myLanguage } = user;
  const command = text.trim().toLowerCase();

  if (command === 'band kar do' || command === '0') {
    user.isActive = false;
    saveUser(user);
    await sendTextMessage(
      phone,
      "Theek hai, translate band kar diya hai. Shuru karne ke liye 'shuru karo' likho."
    );
    return;
  }

  if (command === 'shuru karo' || command === '1') {
    user.isActive = true;
    saveUser(user);
    await sendTextMessage(phone, 'Translate dobara shuru ho gaya hai.');
    return;
  }

  if (!user.isActive) {
    await sendTextMessage(phone, 'Translate band hai.');
    return;
  }

  let reply;
  try {
    const source = await detectLanguage(text);
    reply =
      source === LANGUAGE_CODES[myLanguage] ? text : await translateText(text, myLanguage);
  } catch (err) {
    console.error('Translate error:', err.message);
    reply = 'Abhi translate nahi ho saka. Thori dair baad dobara bhejo.';
  }
  await sendTextMessage(phone, reply.slice(0, 4096)); // WhatsApp ki limit
}

async function handleMessage(message) {
  const { from, type } = message;
  if (type !== 'text' && type !== 'audio') return;

  // User na ho to bana do
  const user = getUser(from) ?? saveUser({ phone: from });

  if (type === 'text') {
    console.log('Text message:', message.text.body);
    await handleText(user, message.text.body);
    return;
  }

  await handleVoice(user, message.audio.id);
}

// Voice ko text banao, phir text message ki tarah handle karo
async function handleVoice(user, mediaId) {
  const { phone } = user;
  console.log('Voice aa gayi hai');

  if (!user.isActive) {
    await sendTextMessage(phone, 'Translate band hai.');
    return;
  }
  if (!getProvider()) {
    console.error('OPENAI_API_KEY ya GROQ_API_KEY set nahi hai');
    await sendTextMessage(phone, 'Voice abhi available nahi. Likh kar bhejo.');
    return;
  }

  await sendTextMessage(phone, 'Voice sun raha hun...');

  let text;
  try {
    text = await transcribeAudio(mediaId);
  } catch (err) {
    console.error('Voice error:', err.response?.status, err.message);
  }
  if (!text) {
    await sendTextMessage(phone, 'Voice samajh nahi aayi. Dobara bhejo ya likh kar bhejo.');
    return;
  }

  console.log('Voice ka text:', text);
  await handleText(user, text);
}

// Welcome, language save aur translate (text aur voice dono ke liye)
async function handleText(user, text) {
  const from = user.phone;

  if (user.myLanguage) {
    await handleSavedUser(user, text);
    return;
  }

  const language = findLanguageName(text);
  if (!language) {
    await sendTextMessage(from, WELCOME);
    return;
  }

  user.myLanguage = language;
  saveUser(user);
  await sendTextMessage(
    from,
    `Shukriya! Ab se me aapko ${language} me samjhaunga. Ab koi bhi message bhejo, me translate kar dunga.`
  );
}

// GET /webhook - Meta ki webhook verification
router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const verifyToken = process.env.VERIFY_TOKEN;

  if (mode === 'subscribe' && verifyToken && token === verifyToken) {
    console.log('Webhook verified');
    return res.status(200).type('text/plain').send(challenge);
  }

  return res.sendStatus(403);
});

// POST /webhook - incoming messages
router.post('/', async (req, res) => {
  // Meta ko foran 200 do, warna wo dobara bhejta hai
  res.sendStatus(200);
  console.log('POST body:', JSON.stringify(req.body));

  const messages = (req.body?.entry ?? [])
    .flatMap((entry) => entry.changes ?? [])
    .flatMap((change) => change.value?.messages ?? []);

  for (const message of messages) {
    try {
      await handleMessage(message);
    } catch (err) {
      console.error(
        'Message error:',
        err.response?.status,
        JSON.stringify(err.response?.data ?? err.message)
      );
    }
  }
});

module.exports = router;