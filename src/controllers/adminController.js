import { readDB } from '../utils/db.js';

export function getAdminOverview(_req, res) {
  const db = readDB();
  const users = db.users.map(({ passwordHash: _ph, ...u }) => u);
  const bookings = db.bookings;

  const stats = {
    totalUsers: users.length,
    totalBookings: bookings.length,
    pending: bookings.filter((b) => b.status === 'Pending').length,
    confirmed: bookings.filter((b) => b.status === 'Confirmed').length,
    completed: bookings.filter((b) => b.status === 'Completed').length,
    cancelled: bookings.filter((b) => b.status === 'Cancelled').length,
  };

  return res.json({ success: true, stats, users, bookings });
}
