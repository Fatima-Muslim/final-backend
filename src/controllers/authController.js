import bcrypt from 'bcryptjs';
import { readDB, writeDB } from '../utils/db.js';
import { signToken } from '../middlewares/authMiddleware.js';
import { sendEmail } from '../utils/sendEmail.js';

function sanitizeUser(user) {
  const { passwordHash: _ph, ...safe } = user;
  return safe;
}

export function register(req, res) {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !phone || !password || String(password).length < 6) {
    return res.status(400).json({
      success: false,
      message: 'Valid name, email, phone, and password (min 6 chars) are required',
    });
  }

  const db = readDB();
  const cleanEmail = String(email).trim().toLowerCase();
  const exists = db.users.some((u) => u.email.toLowerCase() === cleanEmail);
  if (exists) {
    return res.status(409).json({ success: false, message: 'Account with this email already exists' });
  }

  const newUser = {
    id: `usr_${Date.now()}`,
    name: String(name).trim(),
    email: cleanEmail,
    phone: String(phone).trim(),
    passwordHash: bcrypt.hashSync(String(password), 10),
    role: 'user',
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  db.notifications.unshift({
    id: `ntf_${Date.now()}`,
    userId: newUser.id,
    title: 'Welcome to Sahulat',
    message: `Hello ${newUser.name}, your Sahulat account is ready.`,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  writeDB(db);

  sendEmail({
    to: newUser.email,
    subject: 'Welcome to Sahulat',
    html: `<p>Hello ${newUser.name}, welcome to Sahulat Home &amp; Health Services.</p>`,
  }).catch(() => {});

  const token = signToken(newUser);
  return res.status(201).json({ success: true, token, user: sanitizeUser(newUser) });
}

export function login(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const db = readDB();
  const cleanEmail = String(email).trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user) {
    return res.status(404).json({ success: false, message: 'No account found. Please Sign Up first.' });
  }

  const ok = bcrypt.compareSync(String(password), user.passwordHash);
  if (!ok) {
    return res.status(401).json({ success: false, message: 'Incorrect password' });
  }

  const token = signToken(user);
  return res.json({ success: true, token, user: sanitizeUser(user) });
}

export function getMe(req, res) {
  return res.json({ success: true, user: req.user });
}

export function updateProfile(req, res) {
  const { name, phone } = req.body || {};
  const db = readDB();
  const idx = db.users.findIndex((u) => u.id === req.user.id);
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (typeof name === 'string' && name.trim().length >= 2) {
    db.users[idx].name = name.trim();
  }
  if (typeof phone === 'string' && phone.trim().length >= 7) {
    db.users[idx].phone = phone.trim();
  }
  writeDB(db);

  return res.json({ success: true, user: sanitizeUser(db.users[idx]) });
}
