const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const { ROOMS_UPLOAD_DIR } = require('../middleware/upload.middleware');
const { extractPublicIdFromUrl, deleteCloudinaryImageByUrl } = require('../utils/cloudinary');

function removeUploadedFiles(imageUrls = []) {
  for (const imageUrl of imageUrls) {
    if (!imageUrl) {
      continue;
    }

    const urlStr = String(imageUrl);
    if (urlStr.startsWith('/uploads/rooms/')) {
      const filePath = path.join(ROOMS_UPLOAD_DIR, path.basename(urlStr));
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (_err) {
        // Ignore cleanup errors for missing/locked files
      }
      continue;
    }

    if (extractPublicIdFromUrl(urlStr)) {
      deleteCloudinaryImageByUrl(urlStr).catch(() => {});
    }
  }
}

const ROOM_SELECT = `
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
    bh.city AS boarding_city,
    bh.status AS boarding_status
  FROM Room r
  INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
`;

const ALLOWED_UPDATE_FIELDS = new Set([
  'room_number',
  'room_type',
  'capacity',
  'description',
  'status',
]);

/**
 * Attaches images (RoomImage) and rental_plans (RoomRentalPlan + RentalPlan + Category)
 * to a list of room rows in two batched queries.
 */
async function attachRoomRelations(rooms) {
  if (!rooms || rooms.length === 0) {
    return [];
  }

  const roomIds = rooms.map((r) => r.room_id);

  const [images] = await pool.query(
    `SELECT image_id, room_id, image_url, caption, created_at
     FROM RoomImage
     WHERE room_id IN (?)
     ORDER BY image_id ASC`,
    [roomIds]
  );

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
     WHERE rrp.room_id IN (?)
     ORDER BY rrp.room_rental_plan_id ASC`,
    [roomIds]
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

  return rooms.map((room) => {
    const roomImages = imagesByRoom.get(room.room_id) || [];
    let storedIds = room.image_ids;
    if (typeof storedIds === 'string') {
      try {
        storedIds = JSON.parse(storedIds);
      } catch (_err) {
        storedIds = null;
      }
    }

    let orderedImages = roomImages;
    if (Array.isArray(storedIds) && storedIds.length > 0) {
      const orderIndex = new Map(storedIds.map((id, idx) => [Number(id), idx]));
      orderedImages = [...roomImages].sort((a, b) => {
        const idxA = orderIndex.has(a.image_id) ? orderIndex.get(a.image_id) : Number.MAX_SAFE_INTEGER;
        const idxB = orderIndex.has(b.image_id) ? orderIndex.get(b.image_id) : Number.MAX_SAFE_INTEGER;
        return idxA - idxB;
      });
    }

    return {
      ...room,
      image_ids: orderedImages.map((img) => img.image_id),
      images: orderedImages,
      rental_plans: plansByRoom.get(room.room_id) || [],
    };
  });
}

/**
 * Fetches a single room by ID with boarding house info, images, and rental plans.
 * @param {number} roomId
 * @returns {Promise<object|null>}
 */
async function findRoomById(roomId) {
  const [rows] = await pool.query(`${ROOM_SELECT} WHERE r.room_id = ? LIMIT 1`, [roomId]);
  if (rows.length === 0) {
    return null;
  }

  const [enriched] = await attachRoomRelations(rows);
  return enriched;
}

/**
 * Paginated room query across boarding houses or scoped to a single boardingId.
 */
async function queryRooms({
  boardingId,
  boardingStatus,
  ownerId,
  status,
  roomType,
  minCapacity,
  city,
  search,
  page = 1,
  limit = 10,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (boardingId) {
    conditions.push('r.boarding_id = ?');
    params.push(boardingId);
  }
  if (boardingStatus) {
    conditions.push('bh.status = ?');
    params.push(boardingStatus);
  }
  if (ownerId) {
    conditions.push('bh.owner_id = ?');
    params.push(ownerId);
  }
  if (status) {
    conditions.push('r.status = ?');
    params.push(status);
  }
  if (roomType) {
    conditions.push('LOWER(r.room_type) = LOWER(?)');
    params.push(roomType);
  }
  if (minCapacity) {
    conditions.push('r.capacity >= ?');
    params.push(minCapacity);
  }
  if (city) {
    conditions.push('LOWER(bh.city) = LOWER(?)');
    params.push(city);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(r.room_number LIKE ? OR r.room_type LIKE ? OR r.description LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Room r
     INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
     ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `${ROOM_SELECT}
     ${whereClause}
     ORDER BY r.room_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const rooms = await attachRoomRelations(rows);

  return {
    rooms,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Validates and binds staged RoomImage rows to a room within an active transaction.
 */
async function syncImagesInTransaction(connection, roomId, imageIds, { replaceExisting = false } = {}) {
  const uniqueIds = [...new Set(imageIds)];
  let urlsToCleanup = [];

  if (uniqueIds.length > 0) {
    const [existingRows] = await connection.query(
      `SELECT image_id, room_id FROM RoomImage WHERE image_id IN (?) FOR UPDATE`,
      [uniqueIds]
    );

    if (existingRows.length !== uniqueIds.length) {
      const foundSet = new Set(existingRows.map((r) => r.image_id));
      const missing = uniqueIds.filter((id) => !foundSet.has(id));
      const err = new Error(`Image ID(s) not found: ${missing.join(', ')}`);
      err.statusCode = 404;
      throw err;
    }

    const claimedByOther = existingRows.find(
      (r) => r.room_id !== null && r.room_id !== roomId
    );
    if (claimedByOther) {
      const err = new Error(
        `Image ID ${claimedByOther.image_id} is already assigned to another room.`
      );
      err.statusCode = 409;
      throw err;
    }
  }

  if (replaceExisting) {
    const [currentRows] = await connection.query(
      `SELECT image_id, image_url FROM RoomImage WHERE room_id = ?`,
      [roomId]
    );
    const keepSet = new Set(uniqueIds);
    const toRemove = currentRows.filter((r) => !keepSet.has(r.image_id));

    if (toRemove.length > 0) {
      await connection.query(
        `DELETE FROM RoomImage WHERE image_id IN (?)`,
        [toRemove.map((r) => r.image_id)]
      );
      urlsToCleanup = toRemove.map((r) => r.image_url);
    }
  }

  if (uniqueIds.length > 0) {
    await connection.query(
      `UPDATE RoomImage SET room_id = ? WHERE image_id IN (?) AND room_id IS NULL`,
      [roomId, uniqueIds]
    );
  }

  await connection.query(
    `UPDATE Room SET image_ids = ? WHERE room_id = ?`,
    [JSON.stringify(uniqueIds), roomId]
  );

  return urlsToCleanup;
}

/**
 * Recomputes Room.image_ids from RoomImage rows (used after direct upload/delete).
 */
async function syncRoomImageIdsColumn(executor, roomId) {
  const [rows] = await executor.query(
    `SELECT image_id FROM RoomImage WHERE room_id = ? ORDER BY image_id ASC`,
    [roomId]
  );
  const ids = rows.map((r) => r.image_id);
  await executor.query(
    `UPDATE Room SET image_ids = ? WHERE room_id = ?`,
    [JSON.stringify(ids), roomId]
  );
  return ids;
}

/**
 * Creates a room under a boarding house and optionally attaches uploaded image_ids.
 */
async function createRoom({
  boardingId,
  roomNumber,
  roomType,
  capacity,
  description,
  status,
  imageIds = [],
}) {
  const connection = await pool.getConnection();
  let newRoomId;

  try {
    await connection.beginTransaction();

    const uniqueIds = [...new Set(imageIds)];
    const [result] = await connection.query(
      `INSERT INTO Room (boarding_id, room_number, room_type, capacity, description, image_ids, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        boardingId,
        roomNumber,
        roomType,
        capacity,
        description || null,
        JSON.stringify(uniqueIds),
        status || 'available',
      ]
    );
    newRoomId = result.insertId;

    if (uniqueIds.length > 0) {
      await syncImagesInTransaction(connection, newRoomId, uniqueIds, {
        replaceExisting: false,
      });
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  return findRoomById(newRoomId);
}

/**
 * Updates allowed fields of a room and optionally syncs image_ids.
 */
async function updateRoom(roomId, updates, imageIds) {
  const connection = await pool.getConnection();
  let urlsToCleanup = [];

  try {
    await connection.beginTransaction();

    const entries = Object.entries(updates).filter(
      ([key, val]) => ALLOWED_UPDATE_FIELDS.has(key) && val !== undefined
    );

    if (entries.length > 0) {
      const setClause = entries.map(([key]) => `\`${key}\` = ?`).join(', ');
      const values = entries.map(([, val]) => val);

      const [result] = await connection.query(
        `UPDATE Room SET ${setClause} WHERE room_id = ?`,
        [...values, roomId]
      );

      if (result.affectedRows === 0) {
        await connection.rollback();
        return null;
      }
    }

    if (imageIds !== undefined) {
      urlsToCleanup = await syncImagesInTransaction(connection, roomId, imageIds, {
        replaceExisting: true,
      });
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  removeUploadedFiles(urlsToCleanup);
  return findRoomById(roomId);
}

/**
 * Deletes a room by ID and cleans up its uploaded image files.
 */
async function deleteRoomById(roomId) {
  const [imageRows] = await pool.query(
    `SELECT image_url FROM RoomImage WHERE room_id = ?`,
    [roomId]
  );

  const [result] = await pool.query(`DELETE FROM Room WHERE room_id = ?`, [roomId]);
  if (result.affectedRows > 0) {
    removeUploadedFiles(imageRows.map((r) => r.image_url));
    return true;
  }
  return false;
}

/**
 * Creates RoomImage records for uploaded files (room_id can be null for staged uploads).
 */
async function createUploadedRoomImages({ roomId = null, files = [], imageUrls = null, captions = [] }) {
  const connection = await pool.getConnection();
  const insertedIds = [];

  try {
    await connection.beginTransaction();

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const imageUrl =
        Array.isArray(imageUrls) && imageUrls[i]
          ? imageUrls[i]
          : `/uploads/rooms/${file.filename}`;
      const caption = captions[i] || null;
      const [result] = await connection.query(
        `INSERT INTO RoomImage (room_id, image_url, caption) VALUES (?, ?, ?)`,
        [roomId, imageUrl, caption]
      );
      insertedIds.push(result.insertId);
    }

    if (roomId) {
      await syncRoomImageIdsColumn(connection, roomId);
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  const [rows] = await pool.query(
    `SELECT image_id, room_id, image_url, caption, created_at
     FROM RoomImage
     WHERE image_id IN (?)
     ORDER BY image_id ASC`,
    [insertedIds]
  );

  return {
    image_ids: rows.map((r) => r.image_id),
    images: rows,
  };
}

/**
 * Fetches a single RoomImage row by image_id (with optional room/boarding ownership).
 */
async function findRoomImageById(imageId) {
  const [rows] = await pool.query(
    `SELECT
       ri.image_id,
       ri.room_id,
       ri.image_url,
       ri.caption,
       ri.created_at,
       bh.owner_id
     FROM RoomImage ri
     LEFT JOIN Room r ON r.room_id = ri.room_id
     LEFT JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
     WHERE ri.image_id = ?
     LIMIT 1`,
    [imageId]
  );
  return rows[0] || null;
}

/**
 * Deletes a single RoomImage record and removes its file from disk.
 */
async function deleteRoomImageById(imageId) {
  const existing = await findRoomImageById(imageId);
  if (!existing) {
    return false;
  }

  const [result] = await pool.query(`DELETE FROM RoomImage WHERE image_id = ?`, [imageId]);
  if (result.affectedRows > 0) {
    if (existing.room_id) {
      await syncRoomImageIdsColumn(pool, existing.room_id);
    }
    removeUploadedFiles([existing.image_url]);
    return true;
  }
  return false;
}

// ============================================================================
// Room Rental Plans (RoomRentalPlan)
// ============================================================================

const ROOM_PLAN_SELECT = `
  SELECT
    rrp.room_rental_plan_id,
    rrp.room_id,
    rrp.plan_id,
    rrp.price,
    rrp.status,
    rrp.created_at,
    rrp.updated_at,
    r.boarding_id,
    r.room_number,
    r.room_type,
    r.capacity,
    r.status AS room_status,
    bh.owner_id,
    bh.name AS boarding_name,
    bh.city AS boarding_city,
    bh.status AS boarding_status,
    rp.plan_name,
    rp.duration_type,
    rp.duration_value,
    rp.description AS plan_description,
    rp.category_id,
    cat.name AS category_name
  FROM RoomRentalPlan rrp
  INNER JOIN Room r ON r.room_id = rrp.room_id
  INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
  INNER JOIN RentalPlan rp ON rp.plan_id = rrp.plan_id
  INNER JOIN Category cat ON cat.category_id = rp.category_id
`;

const ALLOWED_ROOM_PLAN_FIELDS = new Set(['room_id', 'plan_id', 'price', 'status']);

async function findRoomsWithOwnersByIds(roomIds) {
  if (!roomIds || roomIds.length === 0) {
    return [];
  }
  const [rows] = await pool.query(
    `SELECT
       r.room_id,
       r.boarding_id,
       r.room_number,
       bh.owner_id
     FROM Room r
     INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
     WHERE r.room_id IN (?)`,
    [roomIds]
  );
  return rows;
}

async function queryRoomRentalPlans({
  roomId,
  planId,
  boardingId,
  ownerId,
  boardingStatus,
  status,
  page = 1,
  limit = 20,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (roomId) {
    conditions.push('rrp.room_id = ?');
    params.push(roomId);
  }
  if (planId) {
    conditions.push('rrp.plan_id = ?');
    params.push(planId);
  }
  if (boardingId) {
    conditions.push('r.boarding_id = ?');
    params.push(boardingId);
  }
  if (ownerId) {
    conditions.push('bh.owner_id = ?');
    params.push(ownerId);
  }
  if (boardingStatus) {
    conditions.push('bh.status = ?');
    params.push(boardingStatus);
  }
  if (status) {
    conditions.push('rrp.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM RoomRentalPlan rrp
     INNER JOIN Room r ON r.room_id = rrp.room_id
     INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
     ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `${ROOM_PLAN_SELECT}
     ${whereClause}
     ORDER BY rrp.room_rental_plan_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    room_rental_plans: rows,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

async function findRoomRentalPlanById(roomRentalPlanId) {
  const [rows] = await pool.query(
    `${ROOM_PLAN_SELECT} WHERE rrp.room_rental_plan_id = ? LIMIT 1`,
    [roomRentalPlanId]
  );
  return rows[0] || null;
}

async function listRoomRentalPlans(roomId, { status } = {}) {
  const conditions = ['rrp.room_id = ?'];
  const params = [roomId];

  if (status) {
    conditions.push('rrp.status = ?');
    params.push(status);
  }

  const [rows] = await pool.query(
    `${ROOM_PLAN_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY rrp.room_rental_plan_id ASC`,
    params
  );
  return rows;
}

async function findRentalPlansWithCategoriesByIds(planIds) {
  if (!planIds || planIds.length === 0) {
    return [];
  }
  const [rows] = await pool.query(
    `SELECT
       rp.plan_id,
       rp.status AS plan_status,
       cat.status AS category_status
     FROM RentalPlan rp
     INNER JOIN Category cat ON cat.category_id = rp.category_id
     WHERE rp.plan_id IN (?)`,
    [planIds]
  );
  return rows;
}

async function createRoomRentalPlanAssignments(assignments) {
  const connection = await pool.getConnection();
  const insertedIds = [];

  try {
    await connection.beginTransaction();

    for (const item of assignments) {
      const [result] = await connection.query(
        `INSERT INTO RoomRentalPlan (room_id, plan_id, price, status)
         VALUES (?, ?, ?, ?)`,
        [item.roomId, item.planId, item.price, item.status || 'active']
      );
      insertedIds.push(result.insertId);
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  const [rows] = await pool.query(
    `${ROOM_PLAN_SELECT}
     WHERE rrp.room_rental_plan_id IN (?)
     ORDER BY rrp.room_rental_plan_id ASC`,
    [insertedIds]
  );
  return rows;
}

async function assignRoomRentalPlans(roomId, items) {
  return createRoomRentalPlanAssignments(
    items.map((item) => ({
      roomId,
      planId: item.planId,
      price: item.price,
      status: item.status,
    }))
  );
}

async function updateRoomRentalPlan(roomRentalPlanId, updates) {
  const entries = Object.entries(updates).filter(
    ([key, val]) => ALLOWED_ROOM_PLAN_FIELDS.has(key) && val !== undefined
  );

  if (entries.length === 0) {
    return findRoomRentalPlanById(roomRentalPlanId);
  }

  const setClause = entries.map(([key]) => `\`${key}\` = ?`).join(', ');
  const values = entries.map(([, val]) => val);

  const [result] = await pool.query(
    `UPDATE RoomRentalPlan SET ${setClause} WHERE room_rental_plan_id = ?`,
    [...values, roomRentalPlanId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return findRoomRentalPlanById(roomRentalPlanId);
}

async function deleteRoomRentalPlanById(roomRentalPlanId, { soft = false } = {}) {
  if (soft) {
    const [result] = await pool.query(
      `UPDATE RoomRentalPlan SET status = 'inactive' WHERE room_rental_plan_id = ?`,
      [roomRentalPlanId]
    );
    return result.affectedRows > 0;
  }

  const [result] = await pool.query(
    `DELETE FROM RoomRentalPlan WHERE room_rental_plan_id = ?`,
    [roomRentalPlanId]
  );
  return result.affectedRows > 0;
}

module.exports = {
  findRoomById,
  queryRooms,
  createRoom,
  updateRoom,
  deleteRoomById,
  createUploadedRoomImages,
  findRoomImageById,
  deleteRoomImageById,
  removeUploadedFiles,
  findRoomRentalPlanById,
  findRoomsWithOwnersByIds,
  queryRoomRentalPlans,
  listRoomRentalPlans,
  findRentalPlansWithCategoriesByIds,
  createRoomRentalPlanAssignments,
  assignRoomRentalPlans,
  updateRoomRentalPlan,
  deleteRoomRentalPlanById,
};
