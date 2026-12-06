import { readDB, writeDB } from '../utils/db.js';

/**
 * Message model helper backed by db.json (and compatible with MongoDB/Vercel serverless).
 * Ensures messages, typing status, and activity logs persist reliably.
 */
export const MessageModel = {
  ensureCollections(db) {
    if (!Array.isArray(db.messages)) db.messages = [];
    if (!Array.isArray(db.activity)) db.activity = [];
    if (!db.typing || typeof db.typing !== 'object') db.typing = {};
    return db;
  },

  findByConversation(conversationId, after = null) {
    const db = this.ensureCollections(readDB());
    let items = db.messages.filter((m) => m.conversationId === conversationId);
    if (after) {
      const afterTs = new Date(after).getTime();
      if (!Number.isNaN(afterTs)) {
        items = items.filter((m) => new Date(m.createdAt).getTime() > afterTs);
      }
    }
    return items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  },

  listConversationsForUser(user) {
    const db = this.ensureCollections(readDB());
    const isAdmin = user?.role === 'admin';
    const userEmail = (user?.email || '').toLowerCase();
    const userId = user?.id || userEmail || 'guest';

    const byConv = new Map();
    for (const m of db.messages) {
      const matchesAdmin = isAdmin && (m.conversationId.startsWith('admin-') || m.receiverRole === 'admin' || m.senderRole === 'admin');
      const matchesUser =
        !isAdmin &&
        (m.conversationId === `admin-${userId}` ||
          m.conversationId === `admin-${userEmail}` ||
          m.conversationId === `chatbot-${userId}` ||
          m.conversationId === `chatbot-${userEmail}` ||
          m.senderEmail?.toLowerCase() === userEmail ||
          m.receiverEmail?.toLowerCase() === userEmail);

      if (!matchesAdmin && !matchesUser) continue;

      const existing = byConv.get(m.conversationId);
      const unreadIncrement = !m.isRead && m.senderEmail?.toLowerCase() !== userEmail ? 1 : 0;

      if (!existing) {
        byConv.set(m.conversationId, {
          conversationId: m.conversationId,
          participantName: m.participantName || m.senderName || 'Sahulat Support',
          participantEmail: m.participantEmail || m.senderEmail || '',
          lastMessage: m.message,
          lastMessageAt: m.createdAt,
          unreadCount: unreadIncrement,
        });
      } else {
        existing.unreadCount += unreadIncrement;
        if (new Date(m.createdAt).getTime() >= new Date(existing.lastMessageAt).getTime()) {
          existing.lastMessage = m.message;
          existing.lastMessageAt = m.createdAt;
        }
      }
    }

    return Array.from(byConv.values()).sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  },

  create(payload) {
    const db = this.ensureCollections(readDB());
    const record = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      conversationId: String(payload.conversationId || 'admin-general'),
      senderId: payload.senderId || 'system',
      senderEmail: payload.senderEmail || 'system@sahulat.com',
      senderName: payload.senderName || 'Sahulat',
      senderRole: payload.senderRole || 'system',
      receiverEmail: payload.receiverEmail || '',
      receiverRole: payload.receiverRole || '',
      participantName: payload.participantName || '',
      participantEmail: payload.participantEmail || '',
      message: String(payload.message || '').trim(),
      attachment: payload.attachment || null,
      bookingId: payload.bookingId || null,
      type: payload.type || 'text',
      isRead: Boolean(payload.isRead),
      createdAt: payload.createdAt || new Date().toISOString(),
    };

    db.messages.push(record);
    if (db.messages.length > 500) {
      db.messages = db.messages.slice(-500);
    }

    db.activity.unshift({
      id: `act_${Date.now()}`,
      type: payload.type || 'message',
      actor: record.senderName,
      summary: record.message.slice(0, 120),
      createdAt: record.createdAt,
    });
    if (db.activity.length > 80) {
      db.activity = db.activity.slice(0, 80);
    }

    writeDB(db);
    return record;
  },

  markConversationRead(conversationId, readerEmail) {
    const db = this.ensureCollections(readDB());
    const emailLower = (readerEmail || '').toLowerCase();
    let changed = false;
    db.messages = db.messages.map((m) => {
      if (m.conversationId === conversationId && !m.isRead && m.senderEmail?.toLowerCase() !== emailLower) {
        changed = true;
        return { ...m, isRead: true };
      }
      return m;
    });
    if (changed) writeDB(db);
  },

  setTyping(conversationId, userName, isTyping) {
    const db = this.ensureCollections(readDB());
    if (isTyping) {
      db.typing[conversationId] = {
        userName: userName || 'Someone',
        updatedAt: Date.now(),
      };
    } else {
      delete db.typing[conversationId];
    }
    writeDB(db);
  },

  getTyping(conversationId) {
    const db = this.ensureCollections(readDB());
    const entry = db.typing[conversationId];
    if (!entry) return null;
    if (Date.now() - entry.updatedAt > 6000) return null;
    return entry;
  },

  getActivityFeed() {
    const db = this.ensureCollections(readDB());
    return db.activity.slice(0, 25);
  },
};
