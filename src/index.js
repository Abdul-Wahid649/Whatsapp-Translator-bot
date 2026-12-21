const path = require('path');
// .env hamesha project folder se load ho, chahe command kahin se bhi chale
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const bodyParser = require('body-parser');
const webhookRoutes = require('./routes/webhook');

const app = express();
const PORT = process.env.PORT; // Render khud deta hai, local me .env se

app.use(bodyParser.json());

app.get('/', (req, res) => res.send('Bot Running'));

// Har webhook request aur uska status console me dikhao
app.use('/webhook', (req, res, next) => {
  res.on('finish', () => console.log(`${req.method} /webhook -> ${res.statusCode}`));
  next();
});
app.use('/webhook', webhookRoutes);

app.listen(PORT, () => {
  console.log(`Bot Running on port ${PORT}`);
  console.log('Webhook ready on /webhook');
  if (!process.env.VERIFY_TOKEN) {
    console.warn('WARNING: VERIFY_TOKEN nahi mila, .env check karein');
  }
});
