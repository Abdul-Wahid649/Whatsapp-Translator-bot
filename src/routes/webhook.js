const express = require('express');
const { getUser, saveUser } = require('../models/User');
const { sendTextMessage, sendAudioMessage } = require('../services/whatsapp');
const { transcribeAudio, getProvider, textToSpeech } = require('../services/voice');
const { detectLanguage, translateText, LANGUAGE_CODES } = require('../services/translator');

const router = express.Router();

const LANGUAGE_LIST = '1. English\n2. Urdu\n3. Sindhi\n4. Arabic';

const WELCOME = `Assalam o Alaikum! Me Translator hun. Aapko kis language me samajhna hai? Bol ke batao ya likh ke bhejo - number ya naam:\n${LANGUAGE_LIST}`;

const CHANGE_PROMPT = `Theek hai. Aapko ab kis language me samajhna hai? Bol ke batao ya likh ke bhejo - number ya naam:\n${LANGUAGE_LIST}`;

// Number se language (voice me bolay hue lafz bhi)
const NUMBER_TO_LANGUAGE = {
  1: 'English',
  2: 'Urdu',
  3: 'Sindhi',
  4: 'Arabic',
};
const SPOKEN_NUMBERS = { one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4, chaar: 4 };

// Voice se aaye text me full stop waghera hota hai, is liye saaf karo
function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CHANGE_COMMANDS = ['2', 'language', 'zaban badlo', 'language badal do'];

// Jawab Voice me chahiye ya Text me
const VOICE_COMMANDS = ['suna do', 'voice me bhejo', 'suna ke bhejo', 'سنا دو', 'سنا کے بھیجو', 'سنا کر بھیجو', 'सुना दो'];
const TEXT_COMMANDS = ['likh ke bhejo', 'text me bhejo', 'لکھ کے بھیجو', 'لکھ کر بھیجو', 'लिख के भेजो'];

// Translate hua jawab bhejo: voice mode me audio, warna (ya masla ho to) text
async function sendReply(user, reply) {
  const text = reply.slice(0, 4096); // WhatsApp ki limit
  if (user.mode === 'voice') {
    try {
      const audio = await textToSpeech(reply, user.myLanguage);
      await sendAudioMessage(user.phone, audio);
      return;
    } catch (err) {
      console.error('Voice banane me masla:', err.response?.data ?? err.message);
      await sendTextMessage(user.phone, `${user.myLanguage} ki awaaz abhi nahi ban saki, text bhej raha hun:`);
    }
  }
  await sendTextMessage(user.phone, text);
}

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
  const clean = normalize(text).replace(/^(number|nambar|no)\s+/, '');
  const number = /^[1-4]$/.test(clean) ? Number(clean) : SPOKEN_NUMBERS[clean];
  if (NUMBER_TO_LANGUAGE[number]) return NUMBER_TO_LANGUAGE[number];

  const words = text.toLowerCase().split(/[^\p{L}\p{M}]+/u);
  const found = Object.keys(LANGUAGES).filter((lang) =>
    LANGUAGES[lang].some((name) => words.includes(name))
  );
  return found.length === 1 ? found[0] : null;
}

// Jis user ki language saved hai
async function handleSavedUser(user, text) {
  const { phone, myLanguage } = user;
  const command = normalize(text);

  if (CHANGE_COMMANDS.includes(command)) {
    // Purani language hata do aur dobara pucho
    user.myLanguage = null;
    user.isActive = true;
    user.changingLanguage = true;
    saveUser(user);
    await sendTextMessage(phone, CHANGE_PROMPT);
    return;
  }

  if (VOICE_COMMANDS.includes(command)) {
    user.mode = 'voice';
    saveUser(user);
    await sendTextMessage(phone, 'Ho gaya! Ab se me aapko Voice me sunaunga.');
    return;
  }

  if (TEXT_COMMANDS.includes(command)) {
    user.mode = 'text';
    saveUser(user);
    await sendTextMessage(phone, 'Ho gaya! Ab se me aapko Text me bhejunga.');
    return;
  }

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
    await sendTextMessage(phone, 'Abhi translate nahi ho saka. Thori dair baad dobara bhejo.');
    return;
  }
  await sendReply(user, reply);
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

// Voice ko text banao, phir bilkul text message ki tarah handle karo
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
    await sendTextMessage(from, user.changingLanguage ? CHANGE_PROMPT : WELCOME);
    return;
  }

  const changed = user.changingLanguage;
  user.myLanguage = language;
  user.changingLanguage = false;
  saveUser(user);
  await sendTextMessage(
    from,
    changed
      ? `Ho gaya! Ab se me aapko ${language} me translate karunga.`
      : `Shukriya! Ab se me aapko ${language} me samjhaunga. Ab koi bhi message bhejo, me translate kar dunga.`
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