import { readDB, writeDB } from '../utils/db.js';
import { sendEmail } from '../utils/sendEmail.js';
import { MessageModel } from '../models/Message.js';

export function createBooking(req, res) {
  const { providerId, providerName, service, category, name, phone, address, date, timeSlot, notes, priceRangePKR } =
    req.body || {};

  if (!providerId || !name || !phone || !address || !date || !timeSlot) {
    return res.status(400).json({ success: false, message: 'All required booking fields must be provided' });
  }

  const db = readDB();
  const booking = {
    id: `bkg_${Date.now()}`,
    userId: req.user?.id || null,
    userEmail: req.user?.email || null,
    providerId: String(providerId),
    providerName: String(providerName || 'Sahulat Specialist'),
    service: String(service || 'Home Service'),
    category: String(category || 'Home Services'),
    customerName: String(name).trim(),
    phone: String(phone).trim(),
    address: String(address).trim(),
    date: String(date).trim(),
    timeSlot: String(timeSlot).trim(),
    notes: String(notes || '').trim(),
    priceRangePKR: String(priceRangePKR || 'PKR 2,000'),
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };

  db.bookings.unshift(booking);

  if (req.user?.id) {
    db.notifications.unshift({
      id: `ntf_${Date.now()}_u`,
      userId: req.user.id,
      title: 'Booking Confirmed',
      message: `Your booking with ${booking.providerName} on ${booking.date} (${booking.timeSlot}) is Pending.`,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
  }

  const adminUser = db.users.find((u) => u.role === 'admin');
  if (adminUser) {
    db.notifications.unshift({
      id: `ntf_${Date.now()}_a`,
      userId: adminUser.id,
      title: 'New Customer Booking',
      message: `${booking.customerName} booked ${booking.service} with ${booking.providerName}.`,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
  }

  writeDB(db);

  // Instant Booking Message to Admin Chat
  const convId = `admin-${req.user?.id || req.user?.email || booking.customerName}`;
  MessageModel.create({
    conversationId: convId,
    senderId: req.user?.id || 'guest',
    senderEmail: req.user?.email || 'customer@sahulat.com',
    senderName: booking.customerName,
    senderRole: 'user',
    receiverEmail: 'admin@sahulat.com',
    receiverRole: 'admin',
    participantName: booking.customerName,
    participantEmail: req.user?.email || '',
    bookingId: booking.id,
    type: 'booking',
    message: `🔔 New Booking! ${booking.customerName} booked ${booking.service} on ${booking.date} at ${booking.timeSlot}, Address: ${booking.address}. Price: ${booking.priceRangePKR}.`,
    isRead: false,
  });

  if (req.user?.email) {
    sendEmail({
      to: req.user.email,
      subject: `Sahulat Booking Confirmed — ${booking.service}`,
      html: `<p>Your booking with <strong>${booking.providerName}</strong> for ${booking.date} at ${booking.timeSlot} has been received.</p>`,
    }).catch(() => {});
  }

  return res.status(201).json({ success: true, booking });
}

export function getMyBookings(req, res) {
  const db = readDB();
  const list = db.bookings.filter(
    (b) => b.userId === req.user.id || (b.userEmail && b.userEmail === req.user.email)
  );
  return res.json({ success: true, bookings: list });
}

export function updateBookingStatus(req, res) {
  const { id } = req.params;
  const { status } = req.body || {};
  const allowed = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status value' });
  }

  const db = readDB();
  const idx = db.bookings.findIndex((b) => b.id === id);
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const booking = db.bookings[idx];
  const isAdmin = req.user.role === 'admin';
  const isOwner = booking.userId === req.user.id || booking.userEmail === req.user.email;

  if (!isAdmin && !(isOwner && status === 'Cancelled')) {
    return res.status(403).json({ success: false, message: 'Not authorized to update this booking' });
  }

  db.bookings[idx].status = status;
  if (booking.userId) {
    db.notifications.unshift({
      id: `ntf_${Date.now()}`,
      userId: booking.userId,
      title: `Booking ${status}`,
      message: `Your booking for ${booking.service} (${booking.providerName}) is now ${status}.`,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
  }
  writeDB(db);

  // Instant Status Update Message to User Chat
  const convId = `admin-${booking.userId || booking.userEmail || booking.customerName}`;
  const statusMsg =
    status === 'Confirmed'
      ? `✅ Admin Accepted Your Booking! Your ${booking.service} specialist (${booking.providerName}) will arrive on ${booking.date} at ${booking.timeSlot}.`
      : status === 'Cancelled'
      ? `❌ Your Booking was Rejected/Cancelled (${booking.service}). Please try another verified provider.`
      : status === 'Completed'
      ? `🎉 Your ${booking.service} booking with ${booking.providerName} is marked Completed! Thank you for choosing Sahulat.`
      : `ℹ️ Booking status updated to ${status} for ${booking.service}.`;

  MessageModel.create({
    conversationId: convId,
    senderId: req.user?.id || 'usr_admin_sahulat',
    senderEmail: 'admin@sahulat.com',
    senderName: 'Sahulat Admin',
    senderRole: 'admin',
    receiverEmail: booking.userEmail || '',
    receiverRole: 'user',
    participantName: booking.customerName || 'Customer',
    participantEmail: booking.userEmail || '',
    bookingId: booking.id,
    type: 'booking-status',
    message: statusMsg,
    isRead: false,
  });

  return res.json({ success: true, booking: db.bookings[idx] });
}
