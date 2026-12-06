import { readDB, writeDB } from '../utils/db.js';

export function getNotifications(req, res) {
  const db = readDB();
  const items = db.notifications.filter((n) => n.userId === req.user.id).slice(0, 30);
  const unreadCount = items.filter((n) => !n.isRead).length;
  return res.json({ success: true, notifications: items, unreadCount });
}

export function markNotificationRead(req, res) {
  const db = readDB();
  const item = db.notifications.find((n) => n.id === req.params.id && n.userId === req.user.id);
  if (item) {
    item.isRead = true;
    writeDB(db);
  }
  return res.json({ success: true });
}

export function markAllRead(req, res) {
  const db = readDB();
  for (const n of db.notifications) {
    if (n.userId === req.user.id) n.isRead = true;
  }
  writeDB(db);
  return res.json({ success: true });
}
