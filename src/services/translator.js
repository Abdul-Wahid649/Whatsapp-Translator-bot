const { translate } = require('@vitalets/google-translate-api');

const LANGUAGE_CODES = {
  Urdu: 'ur',
  English: 'en',
  Sindhi: 'sd',
  Arabic: 'ar',
  Hindi: 'hi',
  Pashto: 'ps',
};

// Text ki language ka code return karta hai, jaise 'en' ya 'ur'
async function detectLanguage(text) {
  const { raw } = await translate(text, { to: 'en' });
  return raw.src;
}

// targetLanguage naam ('Urdu') ya code ('ur') dono chalte hain
async function translateText(text, targetLanguage) {
  const to = LANGUAGE_CODES[targetLanguage] ?? targetLanguage;
  const result = await translate(text, { to });
  return result.text;
}

module.exports = { detectLanguage, translateText, LANGUAGE_CODES };
