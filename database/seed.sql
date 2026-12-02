-- ============================================================================
-- BoardingLK Seed Data (MySQL 8.x / MySQL Workbench)
-- Run after database/schema.sql
-- ============================================================================

USE boardinglk;

-- Initial Categories
INSERT INTO `Category` (`category_id`, `name`, `description`, `status`) VALUES
  (1, 'Single Room', 'Private single-occupancy boarding room', 'active'),
  (2, 'Shared Room', 'Multi-bed shared room for students or professionals', 'active'),
  (3, 'Annex', 'Self-contained annex with private entrance and kitchen area', 'active'),
  (4, 'Hostel Bed', 'Individual bed space in a managed hostel facility', 'active')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`),
  `status` = VALUES(`status`);

-- Initial Rental Plans (daily / weekly / monthly)
INSERT INTO `RentalPlan` (`plan_id`, `category_id`, `plan_name`, `duration_type`, `duration_value`, `description`, `status`) VALUES
  (1, 1, 'Single Room - Daily Stay', 'daily', 1, 'Flexible 1-day stay in a private single room', 'active'),
  (2, 1, 'Single Room - Weekly Stay', 'weekly', 1, '7-day rental plan for a private single room', 'active'),
  (3, 1, 'Single Room - Monthly Stay', 'monthly', 1, 'Standard 1-month rental plan for a private single room', 'active'),
  (4, 2, 'Shared Room - Weekly Stay', 'weekly', 1, '7-day rental plan for a shared room bed', 'active'),
  (5, 2, 'Shared Room - Monthly Stay', 'monthly', 1, 'Standard 1-month rental plan for a shared room bed', 'active'),
  (6, 3, 'Annex - Monthly Stay', 'monthly', 1, 'Standard 1-month lease for a self-contained annex', 'active'),
  (7, 4, 'Hostel Bed - Daily Stay', 'daily', 1, 'Nightly hostel bed accommodation', 'active'),
  (8, 4, 'Hostel Bed - Monthly Stay', 'monthly', 1, 'Monthly hostel bed accommodation', 'active')
ON DUPLICATE KEY UPDATE
  `plan_name` = VALUES(`plan_name`),
  `duration_type` = VALUES(`duration_type`),
  `duration_value` = VALUES(`duration_value`),
  `description` = VALUES(`description`),
  `status` = VALUES(`status`);

-- Sample Admin User
-- Default email: admin@boardinglk.lk | Default password: Admin@123 (change immediately in production)
INSERT INTO `User` (`email`, `password_hash`, `role`, `status`) VALUES
  ('admin@boardinglk.lk', '$2b$10$3r.hY4tXNuGji.LA6SMTw.21JlAPHTm7hD.ql.yZyItCrnq8B09Oa', 'admin', 'active')
ON DUPLICATE KEY UPDATE
  `role` = VALUES(`role`),
  `status` = VALUES(`status`);
