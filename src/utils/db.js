import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOCAL_DB_PATH = path.resolve(__dirname, '../data/db.json');
const VERCEL_DB_PATH = '/tmp/sahulat-db.json';

function getActiveDbPath() {
  if (process.env.VERCEL) {
    if (!fs.existsSync(VERCEL_DB_PATH) && fs.existsSync(LOCAL_DB_PATH)) {
      try {
        fs.copyFileSync(LOCAL_DB_PATH, VERCEL_DB_PATH);
      } catch {
        // Ignore copy error
      }
    }
    return VERCEL_DB_PATH;
  }
  return LOCAL_DB_PATH;
}

function buildSeededUsers() {
  const now = new Date().toISOString();
  return [
    {
      id: 'usr_admin_sahulat',
      name: 'Sahulat Admin',
      email: 'admin@sahulat.com',
      phone: '0300-0000000',
      passwordHash: bcrypt.hashSync('admin123', 10),
      role: 'admin',
      createdAt: now,
    },
    {
      id: 'usr_demo_sahulat',
      name: 'Demo User',
      email: 'demo@sahulat.com',
      phone: '03001234567',
      passwordHash: bcrypt.hashSync('123456', 10),
      role: 'user',
      createdAt: now,
    },
  ];
}

export function readDB() {
  const dbPath = getActiveDbPath();
  let data = { users: [], bookings: [], notifications: [], messages: [] };

  try {
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        data = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        };
      }
    }
  } catch (err) {
    console.warn('[Sahulat DB] Reinitializing db.json:', err.message);
  }

  let dirty = false;
  if (data.users.length === 0) {
    data.users = buildSeededUsers();
    dirty = true;
  } else {
    // Ensure fixed admin and demo user are present if missing
    const hasAdmin = data.users.some((u) => u.email.toLowerCase() === 'admin@sahulat.com');
    const hasDemo = data.users.some((u) => u.email.toLowerCase() === 'demo@sahulat.com');
    const seeded = buildSeededUsers();
    if (!hasAdmin) {
      data.users.unshift(seeded[0]);
      dirty = true;
    }
    if (!hasDemo) {
      data.users.push(seeded[1]);
      dirty = true;
    }
  }

  if (dirty) {
    writeDB(data);
  }

  return data;
}

export function writeDB(data) {
  const dbPath = getActiveDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf-8');
}
