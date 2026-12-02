const { pool } = require('../config/db');
const roomsService = require('./rooms.service');
const {
  SHARED_ROOM_SQL_CONDITION,
  EFFECTIVE_CAPACITY_SQL,
  isSharedRoom,
  analyzeSharedRoomAvailability,
} = require('../utils/sharedRoom');

async function fetchOverlappingBookingsByRoomIds(roomIds, checkIn, checkOut) {
  const byRoom = new Map();
  if (!roomIds || roomIds.length === 0 || !checkIn || !checkOut) {
    return byRoom;
  }

  const [rows] = await pool.query(
    `SELECT
       b.booking_id,
       b.room_id,
       b.customer_id,
       b.check_in_date,
       b.check_out_date,
       c.gender AS customer_gender
     FROM Booking b
     INNER JOIN Customer c ON c.customer_id = b.customer_id
     WHERE b.room_id IN (?)
       AND (
         b.status = 'confirmed'
         OR (b.status = 'pending' AND (b.expires_at IS NULL OR b.expires_at > NOW()))
       )
       AND b.check_in_date < ?
       AND b.check_out_date > ?`,
    [roomIds, checkOut, checkIn]
  );

  for (const row of rows) {
    if (!byRoom.has(row.room_id)) {
      byRoom.set(row.room_id, []);
    }
    byRoom.get(row.room_id).push(row);
  }
  return byRoom;
}

const LISTING_FILTER_FROM = `
  FROM Room r
  INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
  INNER JOIN RoomRentalPlan rrp ON rrp.room_id = r.room_id AND rrp.status = 'active'
  INNER JOIN RentalPlan rp ON rp.plan_id = rrp.plan_id AND rp.status = 'active'
  INNER JOIN Category cat ON cat.category_id = rp.category_id AND cat.status = 'active'
`;

const LISTING_DETAILS_SELECT = `
  SELECT
    r.room_id,
    r.boarding_id,
    r.room_number,
    r.room_type,
    r.capacity,
    r.description,
    r.image_ids,
    r.status,
    r.created_at,
    r.updated_at,
    bh.owner_id,
    bh.name AS boarding_name,
    bh.description AS boarding_description,
    bh.address AS boarding_address,
    bh.city AS boarding_city,
    bh.contact_no AS boarding_contact_no,
    bh.status AS boarding_status,
    l.full_name AS owner_name,
    l.phone AS owner_phone,
    agg.average_rating,
    agg.total_reviews,
    agg.min_price,
    agg.max_price
`;

const SORT_CLAUSES = {
  price_asc: 'min_price ASC, r.room_id DESC',
  price_desc: 'min_price DESC, r.room_id DESC',
  rating_desc: 'average_rating DESC, total_reviews DESC, r.room_id DESC',
  newest: 'r.room_id DESC',
};

/**
 * Attaches images, image_ids, and matching rental_plans to listing rows.
 */
async function enrichListingRooms(rows, planFilter = {}) {
  if (!rows || rows.length === 0) {
    return [];
  }

  const roomIds = rows.map((r) => r.room_id);

  const [images] = await pool.query(
    `SELECT image_id, room_id, image_url, caption, created_at
     FROM RoomImage
     WHERE room_id IN (?)
     ORDER BY image_id ASC`,
    [roomIds]
  );

  const planConditions = ['rrp.room_id IN (?)', "rrp.status = 'active'", "rp.status = 'active'", "cat.status = 'active'"];
  const planParams = [roomIds];

  if (planFilter.categoryIds && planFilter.categoryIds.length > 0) {
    planConditions.push('rp.category_id IN (?)');
    planParams.push(planFilter.categoryIds);
  }
  if (planFilter.planId) {
    planConditions.push('rp.plan_id = ?');
    planParams.push(planFilter.planId);
  }
  if (planFilter.durationType) {
    planConditions.push('rp.duration_type = ?');
    planParams.push(planFilter.durationType);
  }
  if (planFilter.minPrice !== undefined) {
    planConditions.push('rrp.price >= ?');
    planParams.push(planFilter.minPrice);
  }
  if (planFilter.maxPrice !== undefined) {
    planConditions.push('rrp.price <= ?');
    planParams.push(planFilter.maxPrice);
  }

  const [plans] = await pool.query(
    `SELECT
       rrp.room_rental_plan_id,
       rrp.room_id,
       rrp.plan_id,
       rrp.price,
       rrp.status,
       rp.plan_name,
       rp.duration_type,
       rp.duration_value,
       rp.category_id,
       cat.name AS category_name
     FROM RoomRentalPlan rrp
     INNER JOIN RentalPlan rp ON rp.plan_id = rrp.plan_id
     INNER JOIN Category cat ON cat.category_id = rp.category_id
     WHERE ${planConditions.join(' AND ')}
     ORDER BY rrp.price ASC, rrp.room_rental_plan_id ASC`,
    planParams
  );

  const imagesByRoom = new Map();
  for (const img of images) {
    if (!imagesByRoom.has(img.room_id)) {
      imagesByRoom.set(img.room_id, []);
    }
    imagesByRoom.get(img.room_id).push(img);
  }

  const plansByRoom = new Map();
  for (const plan of plans) {
    if (!plansByRoom.has(plan.room_id)) {
      plansByRoom.set(plan.room_id, []);
    }
    plansByRoom.get(plan.room_id).push(plan);
  }

  const overlappingByRoom = await fetchOverlappingBookingsByRoomIds(
    roomIds,
    planFilter.checkIn,
    planFilter.checkOut
  );

  return rows.map((row) => {
    const roomImages = imagesByRoom.get(row.room_id) || [];
    let storedIds = row.image_ids;
    if (typeof storedIds === 'string') {
      try {
        storedIds = JSON.parse(storedIds);
      } catch (_err) {
        storedIds = null;
      }
    }

    let orderedImages = roomImages;
    if (Array.isArray(storedIds) && storedIds.length > 0) {
      const idxMap = new Map(storedIds.map((id, idx) => [Number(id), idx]));
      orderedImages = [...roomImages].sort((a, b) => {
        const ia = idxMap.has(a.image_id) ? idxMap.get(a.image_id) : Number.MAX_SAFE_INTEGER;
        const ib = idxMap.has(b.image_id) ? idxMap.get(b.image_id) : Number.MAX_SAFE_INTEGER;
        return ia - ib;
      });
    }

    const shared = isSharedRoom(row);
    const maxBookableSlots = shared ? Math.max(1, Number(row.capacity) || 1) : 1;
    let occupiedSlots = null;
    let remainingSlots = null;
    let lockedGender = null;

    if (planFilter.checkIn && planFilter.checkOut) {
      const analysis = analyzeSharedRoomAvailability({
        room: row,
        overlappingBookings: overlappingByRoom.get(row.room_id) || [],
        targetCheckIn: planFilter.checkIn,
        targetCheckOut: planFilter.checkOut,
      });
      occupiedSlots = analysis.occupied_slots;
      remainingSlots = analysis.remaining_slots;
      lockedGender = analysis.locked_gender;
    }

    return {
      room_id: row.room_id,
      room_number: row.room_number,
      room_type: row.room_type,
      capacity: row.capacity,
      is_shared: shared,
      max_bookable_slots: maxBookableSlots,
      occupied_slots: occupiedSlots,
      remaining_slots: remainingSlots,
      locked_gender: lockedGender,
      description: row.description,
      status: row.status,
      min_price: row.min_price !== null ? Number(row.min_price) : null,
      max_price: row.max_price !== null ? Number(row.max_price) : null,
      image_ids: orderedImages.map((i) => i.image_id),
      images: orderedImages,
      rental_plans: plansByRoom.get(row.room_id) || [],
      boarding_house: {
        boarding_id: row.boarding_id,
        name: row.boarding_name,
        description: row.boarding_description,
        address: row.boarding_address,
        city: row.boarding_city,
        contact_no: row.boarding_contact_no,
        owner_id: row.owner_id,
        owner_name: row.owner_name,
        owner_phone: row.owner_phone,
        average_rating: Number(row.average_rating) || 0,
        total_reviews: Number(row.total_reviews) || 0,
      },
    };
  });
}

/**
 * Searches available rooms with datewise, categorywise, planwise, price, and location filters.
 */
async function searchAvailableListings({
  checkIn,
  checkOut,
  categoryIds,
  planId,
  durationType,
  city,
  boardingId,
  minPrice,
  maxPrice,
  minCapacity,
  roomType,
  gender,
  minRating,
  search,
  sort = 'newest',
  page = 1,
  limit = 10,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = ["bh.status = 'active'", "r.status = 'available'"];
  const params = [];

  if (boardingId) {
    conditions.push('bh.boarding_id = ?');
    params.push(boardingId);
  }
  if (city) {
    conditions.push('LOWER(bh.city) = LOWER(?)');
    params.push(city);
  }
  if (categoryIds && categoryIds.length > 0) {
    conditions.push('rp.category_id IN (?)');
    params.push(categoryIds);
  }
  if (planId) {
    conditions.push('rp.plan_id = ?');
    params.push(planId);
  }
  if (durationType) {
    conditions.push('rp.duration_type = ?');
    params.push(durationType);
  }
  if (minPrice !== undefined) {
    conditions.push('rrp.price >= ?');
    params.push(minPrice);
  }
  if (maxPrice !== undefined) {
    conditions.push('rrp.price <= ?');
    params.push(maxPrice);
  }
  if (minCapacity) {
    conditions.push('r.capacity >= ?');
    params.push(minCapacity);
  }
  if (roomType) {
    conditions.push('LOWER(r.room_type) = LOWER(?)');
    params.push(roomType);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      '(bh.name LIKE ? OR bh.address LIKE ? OR bh.city LIKE ? OR r.room_type LIKE ? OR r.description LIKE ?)'
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (checkIn && checkOut) {
    conditions.push(
      `NOT EXISTS (
        SELECT 1
        FROM Booking b1
        WHERE b1.room_id = r.room_id
          AND (
            b1.status = 'confirmed'
            OR (b1.status = 'pending' AND (b1.expires_at IS NULL OR b1.expires_at > NOW()))
          )
          AND b1.check_in_date < ?
          AND b1.check_out_date > ?
          AND (
            SELECT COUNT(*)
            FROM Booking b2
            WHERE b2.room_id = b1.room_id
              AND (
                b2.status = 'confirmed'
                OR (b2.status = 'pending' AND (b2.expires_at IS NULL OR b2.expires_at > NOW()))
              )
              AND b2.check_in_date <= GREATEST(b1.check_in_date, ?)
              AND b2.check_out_date > GREATEST(b1.check_in_date, ?)
          ) >= (${EFFECTIVE_CAPACITY_SQL})
      )`
    );
    params.push(checkOut, checkIn, checkIn, checkIn);

    if (gender) {
      conditions.push(
        `(
          NOT (${SHARED_ROOM_SQL_CONDITION} AND r.capacity > 1)
          OR NOT EXISTS (
            SELECT 1
            FROM Booking bg
            INNER JOIN Customer cg ON cg.customer_id = bg.customer_id
            WHERE bg.room_id = r.room_id
              AND (
                bg.status = 'confirmed'
                OR (bg.status = 'pending' AND (bg.expires_at IS NULL OR bg.expires_at > NOW()))
              )
              AND bg.check_in_date < ?
              AND bg.check_out_date > ?
              AND (cg.gender IS NULL OR LOWER(cg.gender) <> ?)
          )
        )`
      );
      params.push(checkOut, checkIn, gender);
    }
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const havingClause = minRating
    ? 'HAVING average_rating >= ?'
    : '';
  const havingParams = minRating ? [minRating] : [];

  const orderBy = SORT_CLAUSES[sort] || SORT_CLAUSES.newest;

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM (
       SELECT
         r.room_id,
         COALESCE((
           SELECT ROUND(AVG(rev.rating), 2)
           FROM Review rev
           WHERE rev.boarding_id = r.boarding_id AND rev.status = 'approved'
         ), 0) AS average_rating
       ${LISTING_FILTER_FROM}
       ${whereClause}
       GROUP BY r.room_id, r.boarding_id
       ${havingClause}
     ) AS filtered_rooms`,
    [...params, ...havingParams]
  );

  const total = Number(countRows[0]?.total) || 0;

  const [rows] = await pool.query(
    `${LISTING_DETAILS_SELECT}
     FROM (
       SELECT
         r.room_id,
         COALESCE((
           SELECT ROUND(AVG(rev.rating), 2)
           FROM Review rev
           WHERE rev.boarding_id = r.boarding_id AND rev.status = 'approved'
         ), 0) AS average_rating,
         (
           SELECT COUNT(*)
           FROM Review rev
           WHERE rev.boarding_id = r.boarding_id AND rev.status = 'approved'
         ) AS total_reviews,
         MIN(rrp.price) AS min_price,
         MAX(rrp.price) AS max_price
       ${LISTING_FILTER_FROM}
       ${whereClause}
       GROUP BY r.room_id, r.boarding_id
       ${havingClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?
     ) AS agg
     INNER JOIN Room r ON r.room_id = agg.room_id
     INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
     INNER JOIN Landlord l ON l.owner_id = bh.owner_id
     ORDER BY ${orderBy}`,
    [...params, ...havingParams, safeLimit, offset]
  );

  const listings = await enrichListingRooms(rows, {
    checkIn,
    checkOut,
    categoryIds,
    planId,
    durationType,
    minPrice,
    maxPrice,
  });

  return {
    listings,
    filters_applied: {
      check_in: checkIn || null,
      check_out: checkOut || null,
      category_ids: categoryIds || null,
      plan_id: planId || null,
      duration_type: durationType || null,
      city: city || null,
      gender: gender || null,
    },
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Fetches an active boarding house detail with rooms and optional date/category/plan availability.
 */
async function getBoardingHouseListingById(
  boardingId,
  { checkIn, checkOut, categoryIds, planId, durationType, gender } = {}
) {
  const [bhRows] = await pool.query(
    `SELECT
       bh.boarding_id,
       bh.owner_id,
       bh.name,
       bh.description,
       bh.address,
       bh.city,
       bh.contact_no,
       bh.status,
       bh.created_at,
       l.full_name AS owner_name,
       l.phone AS owner_phone,
       l.description AS owner_description,
       COALESCE((
         SELECT ROUND(AVG(rev.rating), 2)
         FROM Review rev
         WHERE rev.boarding_id = bh.boarding_id AND rev.status = 'approved'
       ), 0) AS average_rating,
       (
         SELECT COUNT(*)
         FROM Review rev
         WHERE rev.boarding_id = bh.boarding_id AND rev.status = 'approved'
       ) AS total_reviews
     FROM BoardingHouse bh
     INNER JOIN Landlord l ON l.owner_id = bh.owner_id
     WHERE bh.boarding_id = ? AND bh.status = 'active'
     LIMIT 1`,
    [boardingId]
  );

  const boardingHouse = bhRows[0];
  if (!boardingHouse) {
    return null;
  }

  const roomResult = await roomsService.queryRooms({
    boardingId,
    limit: 100,
  });

  const roomIds = roomResult.rooms.map((r) => r.room_id);
  const overlappingByRoom = await fetchOverlappingBookingsByRoomIds(roomIds, checkIn, checkOut);

  const rooms = roomResult.rooms
    .map((room) => {
      const matchingPlans = room.rental_plans.filter((p) => {
        if (p.status !== 'active') return false;
        if (categoryIds && categoryIds.length > 0 && !categoryIds.includes(p.category_id)) {
          return false;
        }
        if (planId && p.plan_id !== planId) return false;
        if (durationType && p.duration_type !== durationType) return false;
        return true;
      });

      const shared = isSharedRoom(room);
      const maxBookableSlots = shared ? Math.max(1, Number(room.capacity) || 1) : 1;
      let occupiedSlots = null;
      let remainingSlots = null;
      let lockedGender = null;
      let dateSlotAvailable = true;
      let genderCompatible = true;

      if (checkIn && checkOut) {
        const analysis = analyzeSharedRoomAvailability({
          room,
          overlappingBookings: overlappingByRoom.get(room.room_id) || [],
          targetCheckIn: checkIn,
          targetCheckOut: checkOut,
        });
        occupiedSlots = analysis.occupied_slots;
        remainingSlots = analysis.remaining_slots;
        lockedGender = analysis.locked_gender;
        genderCompatible =
          !gender || !shared || !lockedGender || lockedGender === gender;
        dateSlotAvailable = remainingSlots > 0 && genderCompatible;
      }

      return {
        ...room,
        is_shared: shared,
        max_bookable_slots: maxBookableSlots,
        occupied_slots: occupiedSlots,
        remaining_slots: remainingSlots,
        locked_gender: lockedGender,
        rental_plans: matchingPlans,
        is_available:
          room.status === 'available' &&
          matchingPlans.length > 0 &&
          dateSlotAvailable,
      };
    })
    .filter((room) => {
      if ((categoryIds && categoryIds.length > 0) || planId || durationType) {
        return room.rental_plans.length > 0;
      }
      return true;
    });

  return {
    boarding_house: {
      ...boardingHouse,
      average_rating: Number(boardingHouse.average_rating) || 0,
      total_reviews: Number(boardingHouse.total_reviews) || 0,
    },
    rooms,
  };
}

/**
 * Checks whether a single room (including shared-room remaining beds & locked gender) is available
 * for a specific date range.
 */
async function checkRoomAvailability(roomId, checkIn, checkOut, { gender } = {}) {
  const room = await roomsService.findRoomById(roomId);
  if (!room || room.boarding_status !== 'active') {
    return null;
  }

  const overlappingByRoom = await fetchOverlappingBookingsByRoomIds([roomId], checkIn, checkOut);
  const overlappingBookings = overlappingByRoom.get(room.room_id) || [];
  const analysis = analyzeSharedRoomAvailability({
    room,
    overlappingBookings,
    targetCheckIn: checkIn,
    targetCheckOut: checkOut,
  });

  const genderCompatible =
    !gender || !analysis.is_shared || !analysis.locked_gender || analysis.locked_gender === gender;
  const available =
    room.status === 'available' && analysis.remaining_slots > 0 && genderCompatible;

  return {
    room_id: room.room_id,
    room_number: room.room_number,
    room_type: room.room_type,
    room_status: room.status,
    capacity: room.capacity,
    is_shared: analysis.is_shared,
    max_bookable_slots: analysis.max_bookable_slots,
    occupied_slots: analysis.occupied_slots,
    remaining_slots: analysis.remaining_slots,
    locked_gender: analysis.locked_gender,
    requested_gender: gender || null,
    gender_compatible: genderCompatible,
    check_in: checkIn,
    check_out: checkOut,
    available,
    conflicting_bookings: available ? 0 : overlappingBookings.length,
    overlapping_bookings_count: overlappingBookings.length,
  };
}

module.exports = {
  searchAvailableListings,
  getBoardingHouseListingById,
  checkRoomAvailability,
};
