const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../data');
const FILE = path.join(DATA_DIR, 'users.json');

function readUsers() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8') || '{}');
  } catch (err) {
    if (err.code === 'ENOENT') return {}; // file abhi bani nahi
    throw err; // kharab file ko overwrite na karo
  }
}

// User na ho to null
function getUser(phone) {
  return readUsers()[phone] ?? null;
}

// Naya user banata hai ya purane ko update karta hai
function saveUser(user) {
  const users = readUsers();
  users[user.phone] = {
    myLanguage: null,
    isActive: true,
    createdAt: new Date().toISOString(),
    ...users[user.phone],
    ...user,
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // Pehle temp file, phir rename, taake adhi likhi file na bache
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(users, null, 2));
  fs.renameSync(`${FILE}.tmp`, FILE);
  return users[user.phone];
}

module.exports = { getUser, saveUser };
