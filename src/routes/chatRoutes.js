import { Router } from 'express';
import { authenticate, requireAdmin } from '../middlewares/authMiddleware.js';
import {
  getActivityFeed,
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
  updateTypingStatus,
} from '../controllers/chatController.js';

const router = Router();

router.get('/conversations', authenticate, getConversations);
router.get('/messages/:conversationId', authenticate, getMessages);
router.post('/messages', authenticate, sendMessage);
router.patch('/messages/:conversationId/read', authenticate, markConversationRead);
router.post('/typing/:conversationId', authenticate, updateTypingStatus);
router.get('/activity', authenticate, requireAdmin, getActivityFeed);

export default router;
