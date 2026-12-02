const { sendNotImplemented } = require('../utils/apiResponse');
const bookingsController = require('./bookings.controller');

const getMyBoardingHouses = (_req, res) =>
  sendNotImplemented(res, 'GET /api/landlord/boarding-houses');
const createBoardingHouse = (_req, res) =>
  sendNotImplemented(res, 'POST /api/landlord/boarding-houses');
const updateBoardingHouse = (_req, res) =>
  sendNotImplemented(res, 'PATCH /api/landlord/boarding-houses/:id');
const createRoom = (_req, res) =>
  sendNotImplemented(res, 'POST /api/landlord/boarding-houses/:boardingId/rooms');
const updateRoom = (_req, res) =>
  sendNotImplemented(res, 'PATCH /api/landlord/rooms/:roomId');
const assignRoomPlan = (_req, res) =>
  sendNotImplemented(res, 'POST /api/landlord/rooms/:roomId/plans');
const getLandlordBookings = bookingsController.getLandlordBookings;
const updateBookingStatus = bookingsController.updateLandlordBookingStatus;

module.exports = {
  getMyBoardingHouses,
  createBoardingHouse,
  updateBoardingHouse,
  createRoom,
  updateRoom,
  assignRoomPlan,
  getLandlordBookings,
  updateBookingStatus,
};
