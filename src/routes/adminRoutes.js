import { Router } from 'express';
import { getAdminOverview } from '../controllers/adminController.js';
import { updateBookingStatus } from '../controllers/bookingController.js';
import { authenticate, requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authenticate, requireAdmin);
router.get('/overview', getAdminOverview);
router.patch('/bookings/:id/status', updateBookingStatus);

export default router;
