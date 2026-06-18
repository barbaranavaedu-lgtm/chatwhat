import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import whatsappWeb from 'whatsapp-web.js';
import { initDb, dbRun, dbAll, dbGet } from './database.js';
import path from 'path';
import { fileURLToPath } from 'url';


import fs from 'fs';

const { Client, LocalAuth, MessageMedia } = whatsappWeb;

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Settings & Globals
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = path.join(__dirname, '../frontend/dist');
app.use(express.static(frontendDistPath));


let autoResponseDelay = 2000; // in milliseconds (default 2s)
let isReady = false;
let qrCodeString = '';

// Pause helper
const delay = ms => new Promise(res => setTimeout(res, ms));

// Setup WhatsApp Client
const userPath = process.env.USER_DATA_PATH || '.';

const puppeteerOptions = {
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
  ]
};

// Check for local Chrome or Edge installations on Windows to run Puppeteer reliably
const chromePaths = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

for (const p of chromePaths) {
  if (fs.existsSync(p)) {
    puppeteerOptions.executablePath = p;
    console.log(`Detected local browser for Puppeteer: ${p}`);
    break;
  }
}

const client = new Client({
  authStrategy: new LocalAuth({
    dataPath: path.join(userPath, '.wwebjs_auth')
  }),
  puppeteer: puppeteerOptions
});

// WhatsApp Client Event Handlers
client.on('qr', (qr) => {
  console.log('QR Code received');
  qrCodeString = qr;
  isReady = false;
  io.emit('qr', qr);
  io.emit('ready', false);
});

client.on('ready', () => {
  console.log('WhatsApp Client is Ready!');
  isReady = true;
  qrCodeString = '';
  io.emit('ready', true);
  io.emit('qr', '');
});

client.on('auth_failure', (msg) => {
  console.error('Authentication failure:', msg);
  isReady = false;
  io.emit('ready', false);
});

client.on('disconnected', (reason) => {
  console.log('Client disconnected:', reason);
  isReady = false;
  io.emit('ready', false);
  client.initialize().catch(err => console.error('Error reinitializing client:', err));
});

// Auto-responses matching (SQLite backed)
client.on('message', async (msg) => {
  const text = msg.body ? msg.body.trim().toLowerCase() : '';
  if (!text) return;

  try {
    // Check if there is a matching trigger in SQLite
    const rule = await dbGet("SELECT * FROM auto_responses WHERE trigger_word = ?", [text]);
    
    if (rule) {
      console.log(`Auto-response triggered for: ${text}`);
      const chat = await msg.getChat();
      
      // a) Activar el estado de escritura real en WhatsApp
      await chat.sendStateTyping();
      
      // b) Esperar los segundos configurados en 'autoResponseDelay'
      await delay(autoResponseDelay);

      // c) Enviar la respuesta correspondiente (con o sin multimedia)
      if (rule.media_data) {
        const media = new MessageMedia(rule.media_mimetype, rule.media_data, rule.media_filename);
        
        if (rule.is_caption) {
          // Modalidad Caption: imagen/pdf con el texto integrado
          await chat.sendMessage(media, { caption: rule.response_text || '' });
        } else {
          // Modalidad Independiente: archivo primero y texto después
          await chat.sendMessage(media);
          if (rule.response_text && rule.response_text.trim() !== '') {
            await chat.sendMessage(rule.response_text);
          }
        }
      } else {
        // Solo texto
        await chat.sendMessage(rule.response_text || '');
      }
    }
  } catch (error) {
    console.error('Error handling auto-response:', error);
  }
});

// Initialize database and load config
initDb().then(async () => {
  try {
    const delayRow = await dbGet("SELECT value FROM settings WHERE key = 'autoResponseDelay'");
    if (delayRow) {
      autoResponseDelay = Number(delayRow.value) * 1000;
      console.log(`Loaded autoResponseDelay from DB: ${autoResponseDelay} ms`);
    }
  } catch (err) {
    console.error('Failed to load initial config from SQLite:', err);
  }
}).catch(err => {
  console.error('Failed to initialize SQLite database:', err);
});

// Routes

// Get Status (replaces old endpoint to include database settings)
app.get('/api/status', async (req, res) => {
  try {
    const delayRow = await dbGet("SELECT value FROM settings WHERE key = 'autoResponseDelay'");
    const bulkRow = await dbGet("SELECT value FROM settings WHERE key = 'bulkDelay'");
    
    res.json({
      ready: isReady,
      qr: qrCodeString,
      autoResponseDelay: delayRow ? Number(delayRow.value) : 2,
      bulkDelay: bulkRow ? Number(bulkRow.value) : 2
    });
  } catch (err) {
    res.status(500).json({ error: 'Database error fetching status settings' });
  }
});

// Endpoint de Configuración: actualizar dinámicamente en SQLite
app.post('/api/config', async (req, res) => {
  const { autoResponseDelay: delaySeconds, bulkDelay: bulkSeconds } = req.body;
  
  try {
    if (typeof delaySeconds === 'number' && delaySeconds >= 0) {
      autoResponseDelay = delaySeconds * 1000;
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('autoResponseDelay', ?)", [delaySeconds.toString()]);
    }
    if (typeof bulkSeconds === 'number' && bulkSeconds >= 0) {
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('bulkDelay', ?)", [bulkSeconds.toString()]);
    }
    return res.json({ success: true, autoResponseDelay: delaySeconds, bulkDelay: bulkSeconds });
  } catch (err) {
    console.error('Failed to update config in SQLite:', err);
    return res.status(500).json({ error: 'Failed to update database settings' });
  }
});

// Auto-responses CRUD Routes
app.get('/api/auto-responses', async (req, res) => {
  try {
    const rows = await dbAll("SELECT id, trigger_word, response_text, media_data, media_mimetype, media_filename, is_caption FROM auto_responses");
    res.json(rows);
  } catch (err) {
    console.error('Error fetching triggers:', err);
    res.status(500).json({ error: 'Failed to fetch triggers' });
  }
});

app.post('/api/auto-responses', async (req, res) => {
  const { trigger_word, response_text, media_data, media_mimetype, media_filename, is_caption } = req.body;
  
  if (!trigger_word || !trigger_word.trim()) {
    return res.status(400).json({ error: 'Trigger word is required' });
  }

  try {
    const result = await dbRun(
      `INSERT INTO auto_responses (trigger_word, response_text, media_data, media_mimetype, media_filename, is_caption)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [trigger_word.trim().toLowerCase(), response_text, media_data || null, media_mimetype || null, media_filename || null, is_caption ? 1 : 0]
    );
    res.json({ success: true, id: result.id });
  } catch (err) {
    console.error('Error creating trigger:', err);
    res.status(500).json({ error: 'Trigger word must be unique. Choose another one.' });
  }
});

app.put('/api/auto-responses/:id', async (req, res) => {
  const { trigger_word, response_text, media_data, media_mimetype, media_filename, is_caption } = req.body;
  const { id } = req.params;

  if (!trigger_word || !trigger_word.trim()) {
    return res.status(400).json({ error: 'Trigger word is required' });
  }

  try {
    await dbRun(
      `UPDATE auto_responses 
       SET trigger_word = ?, response_text = ?, media_data = ?, media_mimetype = ?, media_filename = ?, is_caption = ?
       WHERE id = ?`,
      [trigger_word.trim().toLowerCase(), response_text, media_data || null, media_mimetype || null, media_filename || null, is_caption ? 1 : 0, id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Error updating trigger:', err);
    res.status(500).json({ error: 'Failed to update trigger. Trigger word must be unique.' });
  }
});

app.delete('/api/auto-responses/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await dbRun("DELETE FROM auto_responses WHERE id = ?", [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting trigger:', err);
    res.status(500).json({ error: 'Failed to delete trigger' });
  }
});

// Helper to normalize phone numbers with or without '+' symbol and country codes
function normalizeNumber(number, defaultCountryCode) {
  if (typeof number !== 'string') {
    number = String(number || '');
  }
  let trimmed = number.trim();
  
  // Clean all non-digits
  let clean = trimmed.replace(/\D/g, '');
  
  // If it started with '00', strip the leading '00'
  if (trimmed.startsWith('00')) {
    clean = clean.substring(2);
  }
  
  // Clean default country code from non-digits
  let cleanCC = defaultCountryCode ? defaultCountryCode.replace(/\D/g, '') : '';
  
  // If it's a 10-digit number and we have a default country code, prepend the country code
  if (clean.length === 10 && cleanCC) {
    clean = cleanCC + clean;
  }
  
  // If the number doesn't start with the default country code and is short, prepend it
  if (cleanCC && !clean.startsWith(cleanCC) && clean.length < 11) {
    clean = cleanCC + clean;
  }

  // --- SPECIAL CASE: MEXICO (52) ---
  // If country code is 52 (Mexico) and length is 12 (52 + 10 digits), insert '1' after 52 -> 521 + 10 digits
  if (clean.startsWith('52') && clean.length === 12 && !clean.startsWith('521')) {
    clean = '521' + clean.substring(2);
  }

  // --- SPECIAL CASE: ARGENTINA (54) ---
  // If country code is 54 (Argentina) and it has a 10-digit number after 54, but doesn't have the '9' mobile indicator, insert '9' -> 549 + 10 digits
  if (clean.startsWith('54') && clean.length === 12 && !clean.startsWith('549')) {
    clean = '549' + clean.substring(2);
  }
  
  return clean;
}

// Endpoint de Envío Masivo con soporte de Plantillas Variables
app.post('/api/send', async (req, res) => {
  const { contacts, numbers, message, media, bulkDelay, isCaption, defaultCountryCode } = req.body;

  // Normalize contacts format: support both old 'numbers' array (strings) and new 'contacts' array (objects with variables)
  let contactsList = [];
  if (Array.isArray(contacts)) {
    contactsList = contacts;
  } else if (Array.isArray(numbers)) {
    contactsList = numbers.map(num => ({ number: num, variables: {} }));
  }

  if (contactsList.length === 0) {
    return res.status(400).json({ error: 'No recipients provided' });
  }

  const waitTimeMs = (typeof bulkDelay === 'number' ? bulkDelay : 2) * 1000;
  console.log(`Starting bulk send for ${contactsList.length} contacts with delay of ${waitTimeMs}ms`);

  const results = [];

  for (let i = 0; i < contactsList.length; i++) {
    const contact = contactsList[i];
    const rawNumber = contact.number;
    
    // Normalize number
    const cleanNumber = normalizeNumber(rawNumber, defaultCountryCode);

    if (!cleanNumber) {
      results.push({ number: rawNumber, success: false, error: 'Número de teléfono inválido' });
      continue;
    }

    
    const jid = cleanNumber.includes('@c.us') ? cleanNumber : `${cleanNumber}@c.us`;

    // Process templated message variables
    let personalizedMessage = message || '';
    if (contact.variables) {
      Object.entries(contact.variables).forEach(([key, val]) => {
        // Match case-insensitive placeholder: {{name}}, {{NAME}}, {{ name }}
        const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'gi');
        personalizedMessage = personalizedMessage.replace(regex, val !== undefined ? val : '');
      });
    }

    try {
      if (!isReady) {
        throw new Error('El bot de WhatsApp no está conectado');
      }

      if (media && media.data) {
        const messageMedia = new MessageMedia(media.mimetype, media.data, media.filename || 'file');
        
        if (isCaption) {
          // Modalidad Caption: archivo con el texto dinámico como descripción
          await client.sendMessage(jid, messageMedia, { caption: personalizedMessage });
        } else {
          // Modalidad Independiente: archivo primero y texto después
          await client.sendMessage(jid, messageMedia);
          if (personalizedMessage && personalizedMessage.trim() !== '') {
            await client.sendMessage(jid, personalizedMessage);
          }
        }
      } else {
        // Solo texto
        await client.sendMessage(jid, personalizedMessage);
      }

      results.push({ number: rawNumber, success: true });
      console.log(`Successfully sent message to ${rawNumber}`);
    } catch (err) {
      console.error(`Failed to send message to ${rawNumber}:`, err);
      results.push({ number: rawNumber, success: false, error: err.message });
    }

    // Apply delay between numbers (except after the last one)
    if (i < contactsList.length - 1) {
      await delay(waitTimeMs);
    }
  }

  res.json({ success: true, results });
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Socket client connected');
  socket.emit('ready', isReady);
  socket.emit('qr', qrCodeString);

  socket.on('disconnect', () => {
    console.log('Socket client disconnected');
  });
});

// Start WhatsApp client
client.initialize().catch((err) => {
  console.error('Failed to initialize WhatsApp client:', err);
});

// Start Server
const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
