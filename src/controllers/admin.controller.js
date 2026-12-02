const { sendNotImplemented } = require('../utils/apiResponse');
const usersController = require('./users.controller');
const boardingHousesController = require('./boardingHouses.controller');
const webReviewsController = require('./webReviews.controller');
const faqsController = require('./faqs.controller');

const getDashboardStats = (_req, res) => sendNotImplemented(res, 'GET /api/admin/stats');
const getUsers = usersController.listUsers;
const updateUserStatus = usersController.updateUserStatus;
const getPendingBoardingHouses = boardingHousesController.getPendingBoardingHouses;
const updateBoardingHouseStatus = boardingHousesController.updateBoardingHouseStatus;
const getWebReviews = webReviewsController.getAdminWebReviews;
const getPendingWebReviews = webReviewsController.getAdminWebReviews;
const updateWebReviewStatus = webReviewsController.moderateWebReview;
const getFaqs = faqsController.getAdminFaqs;
const createFaq = faqsController.createFaq;
const updateFaq = faqsController.updateFaq;
const deleteFaq = faqsController.deleteFaq;

module.exports = {
  getDashboardStats,
  getUsers,
  updateUserStatus,
  getPendingBoardingHouses,
  updateBoardingHouseStatus,
  getWebReviews,
  getPendingWebReviews,
  updateWebReviewStatus,
  getFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
};
