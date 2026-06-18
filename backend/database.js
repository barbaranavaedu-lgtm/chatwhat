import sqlite3 from 'sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const userPath = process.env.USER_DATA_PATH || __dirname;
const dbPath = join(userPath, 'database.sqlite');
console.log(`Database path: ${dbPath}`);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err);
  } else {
    console.log('Connected to SQLite database.');
  }
});

// Mock files in Base64 for defaults
const mockPDF = 'JVBERi0xLjQKMSAwIG9iagogIDw8IC9UeXBlIC9DYXRhbG9nCiAgICAgL1BhZ2VzIDIgMCBSCiAgPj4KZW5kb2JqCjIgMCBvYmogCiAgPDwgL1R5cGUgL1BhZ2VzCiAgICAgL0tpZHMgWyAzIDAgUiBdCiAgICAgL0NvdW50IDEKICA+PgplbmRvYmoKMyAwIG9iagogIDw8IC9UeXBlIC9QYWdlCiAgICAgL1BhcmVudCAyIDAgUgogICAgIC9SZXNvdXJjZXMgPDwgPj4KICAgICAvTWVkaWFCb3ggWyAwIDAgNTk1IDg0MiBdCiAgICAgL0NvbnRlbnRzIDQgMCBSCiAgPj4KZW5kb2JqCjQgMCBvYmogCiAgPDwgL0xlbmd0aCAyNCA+PgpzdHJlYW0KQlQgL0YxIDEyIFRmIDUwIDcwMCBUZCAoVGVzdCBQREYpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKeHJlZgowIDUKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDE5IDAwMDAwIG4gCjAwMDAwMDAwNzAgMDAwMDAgbiAKMDAwMDAwMDEzNCAwMDAwMCBuIAowMDAwMDAwMjQxIDAwMDAwIG4gCnRyYWlsZXIKICA8PCAvU2l6ZSA1CiAgICAgL1Jvb3QgMSAwIFIKICA+PgpzdGFydHhyZWYKMzEzCiUlRU9GCg==';
const mockImage = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// Promisified query helper
export const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
};

export const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

export const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

// Initialize tables and insert default values
export const initDb = async () => {
  // 1. Settings Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  // Insert default settings if they don't exist
  const autoDelayExists = await dbGet("SELECT value FROM settings WHERE key = 'autoResponseDelay'");
  if (!autoDelayExists) {
    await dbRun("INSERT INTO settings (key, value) VALUES ('autoResponseDelay', '2')");
  }

  const bulkDelayExists = await dbGet("SELECT value FROM settings WHERE key = 'bulkDelay'");
  if (!bulkDelayExists) {
    await dbRun("INSERT INTO settings (key, value) VALUES ('bulkDelay', '2')");
  }

  // 2. Auto Responses Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS auto_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_word TEXT UNIQUE,
      response_text TEXT,
      media_data TEXT,
      media_mimetype TEXT,
      media_filename TEXT,
      is_caption INTEGER DEFAULT 1
    )
  `);

  // Insert default triggers if table is empty
  const triggersCount = await dbGet("SELECT COUNT(*) as count FROM auto_responses");
  if (triggersCount.count === 0) {
    console.log('Seeding default auto-responses into SQLite...');
    await dbRun(
      "INSERT INTO auto_responses (trigger_word, response_text, is_caption) VALUES (?, ?, ?)",
      ['hola', '¡Hola! 👋 Bienvenido al bot de WhatsApp auto-respondedor. ¿En qué te puedo ayudar hoy? Escribe "precio", "pdf" o "imagen" para probar.', 1]
    );

    await dbRun(
      "INSERT INTO auto_responses (trigger_word, response_text, is_caption) VALUES (?, ?, ?)",
      ['precio', '💵 El precio de nuestros servicios es:\n- Plan Básico: $9.99/mes\n- Plan Premium: $29.99/mes\n- Plan Pro: $49.99/mes', 1]
    );

    await dbRun(
      "INSERT INTO auto_responses (trigger_word, response_text, media_data, media_mimetype, media_filename, is_caption) VALUES (?, ?, ?, ?, ?, ?)",
      ['pdf', 'Aquí tienes el PDF que solicitaste (Enviado de forma independiente).', mockPDF, 'application/pdf', 'documento_ejemplo.pdf', 0]
    );

    await dbRun(
      "INSERT INTO auto_responses (trigger_word, response_text, media_data, media_mimetype, media_filename, is_caption) VALUES (?, ?, ?, ?, ?, ?)",
      ['imagen', 'Aquí tienes la imagen que solicitaste (Enviado como Caption).', mockImage, 'image/png', 'imagen_ejemplo.png', 1]
    );
  }
};

export default db;
