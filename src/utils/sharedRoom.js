const SHARED_ROOM_KEYWORDS = ['shared', 'sharing', 'hostel', 'dorm'];

const SHARED_ROOM_SQL_CONDITION =
  "(LOWER(r.room_type) LIKE '%shared%' OR LOWER(r.room_type) LIKE '%sharing%' OR LOWER(r.room_type) LIKE '%hostel%' OR LOWER(r.room_type) LIKE '%dorm%')";

const EFFECTIVE_CAPACITY_SQL = `CASE WHEN ${SHARED_ROOM_SQL_CONDITION} AND r.capacity > 1 THEN r.capacity ELSE 1 END`;

function normalizeDateString(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/**
 * Determines whether a room supports multi-person shared bookings.
 * Requires a shared room type (or shared category) and capacity > 1.
 */
function isSharedRoom({ roomType, room_type, categoryName, category_name, capacity } = {}) {
  const cap = Number(capacity) || 1;
  if (cap <= 1) {
    return false;
  }

  const combined = `${roomType ?? room_type ?? ''} ${categoryName ?? category_name ?? ''}`
    .trim()
    .toLowerCase();

  return SHARED_ROOM_KEYWORDS.some((kw) => combined.includes(kw));
}

function getEffectiveRoomCapacity(room = {}) {
  return isSharedRoom(room) ? Math.max(1, Number(room.capacity) || 1) : 1;
}

/**
 * Computes exact peak concurrent occupancy and locked occupant gender
 * across [targetCheckIn, targetCheckOut) for overlapping active bookings.
 */
function analyzeSharedRoomAvailability({
  room,
  overlappingBookings = [],
  targetCheckIn,
  targetCheckOut,
}) {
  const shared = isSharedRoom(room);
  const maxBookableSlots = shared ? Math.max(1, Number(room.capacity) || 1) : 1;
  const startBound = normalizeDateString(targetCheckIn);
  const endBound = normalizeDateString(targetCheckOut);

  const events = [];
  const genders = new Set();
  const overlappingCustomerIds = new Set();

  for (const booking of overlappingBookings) {
    if (booking.customer_id !== undefined && booking.customer_id !== null) {
      overlappingCustomerIds.add(Number(booking.customer_id));
    }

    const gender = booking.customer_gender || booking.gender || null;
    if (gender) {
      genders.add(String(gender).trim().toLowerCase());
    }

    const bStart = normalizeDateString(booking.check_in_date);
    const bEnd = normalizeDateString(booking.check_out_date);
    if (!bStart || !bEnd || !startBound || !endBound) {
      continue;
    }

    const clampedStart = bStart > startBound ? bStart : startBound;
    const clampedEnd = bEnd < endBound ? bEnd : endBound;
    if (clampedStart < clampedEnd) {
      events.push({ date: clampedStart, delta: 1 });
      events.push({ date: clampedEnd, delta: -1 });
    }
  }

  events.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    // Check-outs (-1) leave on boundary date before check-ins (+1) enter
    return a.delta - b.delta;
  });

  let active = 0;
  let occupiedSlots = 0;
  for (const event of events) {
    active += event.delta;
    if (active > occupiedSlots) {
      occupiedSlots = active;
    }
  }

  const remainingSlots = Math.max(0, maxBookableSlots - occupiedSlots);

  let lockedGender = null;
  if (shared && genders.size === 1) {
    lockedGender = [...genders][0];
  } else if (shared && genders.size > 1) {
    lockedGender = 'mixed';
  }

  return {
    is_shared: shared,
    max_bookable_slots: maxBookableSlots,
    occupied_slots: occupiedSlots,
    remaining_slots: remainingSlots,
    locked_gender: lockedGender,
    overlapping_customer_ids: overlappingCustomerIds,
  };
}

module.exports = {
  SHARED_ROOM_SQL_CONDITION,
  EFFECTIVE_CAPACITY_SQL,
  isSharedRoom,
  getEffectiveRoomCapacity,
  analyzeSharedRoomAvailability,
};
