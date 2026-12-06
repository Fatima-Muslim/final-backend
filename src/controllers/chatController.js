import { MessageModel } from '../models/Message.js';
import { readDB, writeDB } from '../utils/db.js';

function generateBotReply(text) {
  const lower = (text || '').toLowerCase();

  if (lower.includes('price') || lower.includes('rate') || lower.includes('cost') || lower.includes('pkr')) {
    return (
      'Sahulat Transparent PKR Price Guide:\n' +
      '• Home Cleaning: PKR 1,500 – 4,500\n' +
      '• Plumber Visit: PKR 1,200 – 3,800\n' +
      '• Electrician / AC Repair: PKR 1,500 – 4,500\n' +
      '• Registered Nurse at Home: PKR 3,000 – 6,000\n' +
      '• Physiotherapy Session: PKR 2,800 – 4,500'
    );
  }

  if (lower.includes('admin') || lower.includes('human') || lower.includes('support')) {
    return 'Connecting you to Sahulat Admin Support... Aap Admin Chat tab se direct baat kar sakte hain!';
  }

  if (lower.includes('clean')) {
    return 'Great! Which city/area do you need House Cleaning in? Karachi, Lahore, or Islamabad?';
  }

  if (lower.includes('karachi') || lower.includes('lahore') || lower.includes('islamabad')) {
    return 'Verified specialists are available in your city today! Click "Book Now" on the recommended service card to schedule.';
  }

  if (lower.includes('plumber') || lower.includes('nurse') || lower.includes('ac') || lower.includes('electric')) {
    return 'Hamare verified specialists available hain! Please select your preferred city or click Book Now to confirm your slot.';
  }

  return 'Assalam-o-Alaikum! Main Sahulat Assistant hoon. Aap Cleaning, Plumber, Nurse, Prices ya Admin Support ke baray mein pooch sakte hain.';
}

function canAccessConversation(user, conversationId) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const id = String(conversationId || '');
  return (
    id === `admin-${user.id}` ||
    id === `admin-${user.email}` ||
    id === `chatbot-${user.id}` ||
    id === `chatbot-${user.email}` ||
    id.endsWith(`-${user.id}`)
  );
}

export function getConversations(req, res) {
  const conversations = MessageModel.listConversationsForUser(req.user);
  return res.json({ success: true, conversations });
}

export function getMessages(req, res) {
  const { conversationId } = req.params;
  if (!canAccessConversation(req.user, conversationId)) {
    return res.status(403).json({ success: false, message: 'Access denied to this conversation' });
  }
  const { after } = req.query;

  const messages = MessageModel.findByConversation(conversationId, after);
  const typing = MessageModel.getTyping(conversationId);
  return res.json({ success: true, messages, typing });
}

export function sendMessage(req, res) {
  const { conversationId, message, receiverEmail, receiverRole, attachment, bookingId, type } = req.body || {};
  if (!conversationId || (!message && !attachment)) {
    return res.status(400).json({ success: false, message: 'conversationId and message are required' });
  }

  const sender = req.user || {
    id: 'guest',
    email: 'guest@sahulat.com',
    name: 'Guest User',
    role: 'user',
  };

  const saved = MessageModel.create({
    conversationId,
    senderId: sender.id,
    senderEmail: sender.email,
    senderName: sender.name,
    senderRole: sender.role,
    receiverEmail: receiverEmail || (sender.role === 'admin' ? '' : 'admin@sahulat.com'),
    receiverRole: receiverRole || (sender.role === 'admin' ? 'user' : 'admin'),
    participantName: sender.role === 'admin' ? 'Customer' : sender.name,
    participantEmail: sender.role === 'admin' ? receiverEmail : sender.email,
    message: message || '[Image Attachment]',
    attachment: attachment || null,
    bookingId: bookingId || null,
    type: type || 'text',
    isRead: false,
  });

  // Notify recipient
  const db = readDB();
  if (sender.role !== 'admin') {
    const adminUser = db.users.find((u) => u.role === 'admin');
    if (adminUser) {
      db.notifications.unshift({
        id: `ntf_${Date.now()}_chat`,
        userId: adminUser.id,
        title: `New message from ${sender.name}`,
        message: saved.message.slice(0, 90),
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      writeDB(db);
    }
  } else if (receiverEmail) {
    const targetUser = db.users.find((u) => u.email.toLowerCase() === receiverEmail.toLowerCase());
    if (targetUser) {
      db.notifications.unshift({
        id: `ntf_${Date.now()}_chat_u`,
        userId: targetUser.id,
        title: 'New message from Sahulat Admin',
        message: saved.message.slice(0, 90),
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      writeDB(db);
    }
  }

  // If chatbot conversation, store instant automated reply
  let botMessage = null;
  if (String(conversationId).startsWith('chatbot-') && sender.role !== 'bot') {
    botMessage = MessageModel.create({
      conversationId,
      senderId: 'sahulat-assistant',
      senderEmail: 'assistant@sahulat.com',
      senderName: 'Sahulat Assistant',
      senderRole: 'bot',
      receiverEmail: sender.email,
      receiverRole: sender.role,
      message: generateBotReply(message),
      type: 'bot',
      isRead: true,
    });
  }

  return res.status(201).json({ success: true, message: saved, botMessage });
}

export function markConversationRead(req, res) {
  const { conversationId } = req.params;
  MessageModel.markConversationRead(conversationId, req.user?.email);
  return res.json({ success: true });
}

export function updateTypingStatus(req, res) {
  const { conversationId } = req.params;
  const { isTyping } = req.body || {};
  MessageModel.setTyping(conversationId, req.user?.name, Boolean(isTyping));
  return res.json({ success: true });
}

export function getActivityFeed(_req, res) {
  const activity = MessageModel.getActivityFeed();
  return res.json({ success: true, activity });
}
