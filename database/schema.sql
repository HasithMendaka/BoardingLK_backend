-- ============================================================================
-- BoardingLK Database Schema (MySQL 8.x / MySQL Workbench)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS boardinglk
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE boardinglk;

-- 1. User
CREATE TABLE IF NOT EXISTS `User` (
  `user_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('customer', 'landlord', 'admin') NOT NULL DEFAULT 'customer',
  `status` ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_user_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Customer
CREATE TABLE IF NOT EXISTS `Customer` (
  `customer_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `nic` VARCHAR(20) NOT NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `date_of_birth` DATE NULL,
  `gender` ENUM('male', 'female', 'other') NULL,
  `address` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`customer_id`),
  UNIQUE KEY `uq_customer_user` (`user_id`),
  UNIQUE KEY `uq_customer_nic` (`nic`),
  CONSTRAINT `fk_customer_user`
    FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Landlord
CREATE TABLE IF NOT EXISTS `Landlord` (
  `owner_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `nic` VARCHAR(20) NOT NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `description` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`owner_id`),
  UNIQUE KEY `uq_landlord_user` (`user_id`),
  UNIQUE KEY `uq_landlord_nic` (`nic`),
  CONSTRAINT `fk_landlord_user`
    FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. BoardingHouse
CREATE TABLE IF NOT EXISTS `BoardingHouse` (
  `boarding_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `owner_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `address` VARCHAR(255) NOT NULL,
  `city` VARCHAR(100) NOT NULL,
  `contact_no` VARCHAR(20) NOT NULL,
  `status` ENUM('active', 'inactive', 'pending') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`boarding_id`),
  KEY `idx_boarding_owner` (`owner_id`),
  KEY `idx_boarding_city_status` (`city`, `status`),
  CONSTRAINT `fk_boarding_owner`
    FOREIGN KEY (`owner_id`) REFERENCES `Landlord` (`owner_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Room
CREATE TABLE IF NOT EXISTS `Room` (
  `room_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `boarding_id` INT UNSIGNED NOT NULL,
  `room_number` VARCHAR(50) NOT NULL,
  `room_type` VARCHAR(100) NOT NULL,
  `capacity` INT UNSIGNED NOT NULL DEFAULT 1,
  `description` TEXT NULL,
  `image_ids` JSON NULL,
  `status` ENUM('available', 'occupied', 'maintenance') NOT NULL DEFAULT 'available',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`room_id`),
  UNIQUE KEY `uq_room_boarding_number` (`boarding_id`, `room_number`),
  KEY `idx_room_status` (`status`),
  CONSTRAINT `fk_room_boarding`
    FOREIGN KEY (`boarding_id`) REFERENCES `BoardingHouse` (`boarding_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. RoomImage
CREATE TABLE IF NOT EXISTS `RoomImage` (
  `image_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` INT UNSIGNED NULL,
  `image_url` VARCHAR(500) NOT NULL,
  `caption` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`image_id`),
  KEY `idx_room_image_room` (`room_id`),
  CONSTRAINT `fk_room_image_room`
    FOREIGN KEY (`room_id`) REFERENCES `Room` (`room_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Category
CREATE TABLE IF NOT EXISTS `Category` (
  `category_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `description` TEXT NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `uq_category_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. RentalPlan
CREATE TABLE IF NOT EXISTS `RentalPlan` (
  `plan_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id` INT UNSIGNED NOT NULL,
  `plan_name` VARCHAR(120) NOT NULL,
  `duration_type` ENUM('daily', 'weekly', 'monthly') NOT NULL,
  `duration_value` INT UNSIGNED NOT NULL DEFAULT 1,
  `description` TEXT NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`plan_id`),
  KEY `idx_rental_plan_category` (`category_id`),
  KEY `idx_rp_category_duration_status` (`category_id`, `duration_type`, `status`),
  CONSTRAINT `fk_rental_plan_category`
    FOREIGN KEY (`category_id`) REFERENCES `Category` (`category_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. RoomRentalPlan
CREATE TABLE IF NOT EXISTS `RoomRentalPlan` (
  `room_rental_plan_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` INT UNSIGNED NOT NULL,
  `plan_id` INT UNSIGNED NOT NULL,
  `price` DECIMAL(12, 2) NOT NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`room_rental_plan_id`),
  UNIQUE KEY `uq_room_plan` (`room_id`, `plan_id`),
  KEY `idx_room_rental_plan_plan` (`plan_id`),
  KEY `idx_rrp_status_price` (`status`, `price`),
  CONSTRAINT `fk_room_rental_plan_room`
    FOREIGN KEY (`room_id`) REFERENCES `Room` (`room_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_room_rental_plan_plan`
    FOREIGN KEY (`plan_id`) REFERENCES `RentalPlan` (`plan_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Booking
CREATE TABLE IF NOT EXISTS `Booking` (
  `booking_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `customer_id` INT UNSIGNED NOT NULL,
  `room_id` INT UNSIGNED NOT NULL,
  `room_rental_plan_id` INT UNSIGNED NOT NULL,
  `booking_date` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `check_in_date` DATE NOT NULL,
  `check_out_date` DATE NOT NULL,
  `total_amount` DECIMAL(12, 2) NOT NULL,
  `status` ENUM('pending', 'confirmed', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
  `expires_at` TIMESTAMP NULL DEFAULT NULL,
  `notes` TEXT NULL,
  `cancelled_at` TIMESTAMP NULL DEFAULT NULL,
  `cancellation_reason` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`booking_id`),
  KEY `idx_booking_customer` (`customer_id`),
  KEY `idx_booking_rrp` (`room_rental_plan_id`),
  KEY `idx_booking_status` (`status`),
  KEY `idx_booking_status_dates` (`status`, `check_in_date`, `check_out_date`),
  KEY `idx_booking_rrp_status_dates` (`room_rental_plan_id`, `status`, `check_in_date`, `check_out_date`),
  KEY `idx_booking_room_status_dates` (`room_id`, `status`, `check_in_date`, `check_out_date`),
  KEY `idx_booking_expires` (`status`, `expires_at`),
  CONSTRAINT `chk_booking_dates` CHECK (`check_out_date` > `check_in_date`),
  CONSTRAINT `fk_booking_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `Customer` (`customer_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_booking_room`
    FOREIGN KEY (`room_id`) REFERENCES `Room` (`room_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_booking_room_rental_plan`
    FOREIGN KEY (`room_rental_plan_id`) REFERENCES `RoomRentalPlan` (`room_rental_plan_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Invoice
CREATE TABLE IF NOT EXISTS `Invoice` (
  `invoice_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `booking_id` INT UNSIGNED NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `payment_method` ENUM('cash', 'card', 'bank_transfer', 'online') NOT NULL,
  `payment_date` TIMESTAMP NULL DEFAULT NULL,
  `payment_status` ENUM('paid', 'unpaid', 'refunded') NOT NULL DEFAULT 'unpaid',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`invoice_id`),
  KEY `idx_invoice_booking` (`booking_id`),
  KEY `idx_invoice_status` (`payment_status`),
  CONSTRAINT `fk_invoice_booking`
    FOREIGN KEY (`booking_id`) REFERENCES `Booking` (`booking_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Review
CREATE TABLE IF NOT EXISTS `Review` (
  `review_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `customer_id` INT UNSIGNED NOT NULL,
  `boarding_id` INT UNSIGNED NOT NULL,
  `booking_id` INT UNSIGNED NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `review_text` TEXT NULL,
  `review_date` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('approved', 'pending', 'hidden') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`review_id`),
  UNIQUE KEY `uq_review_booking` (`booking_id`),
  KEY `idx_review_customer` (`customer_id`),
  KEY `idx_review_boarding` (`boarding_id`),
  CONSTRAINT `chk_review_rating` CHECK (`rating` BETWEEN 1 AND 5),
  CONSTRAINT `fk_review_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `Customer` (`customer_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_review_boarding`
    FOREIGN KEY (`boarding_id`) REFERENCES `BoardingHouse` (`boarding_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_review_booking`
    FOREIGN KEY (`booking_id`) REFERENCES `Booking` (`booking_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. VacancyAlert (supports /api/alerts/subscribe)
CREATE TABLE IF NOT EXISTS `VacancyAlert` (
  `alert_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL,
  `email` VARCHAR(255) NOT NULL,
  `city` VARCHAR(100) NULL,
  `room_type` VARCHAR(100) NULL,
  `max_price` DECIMAL(12, 2) NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`alert_id`),
  KEY `idx_alert_user` (`user_id`),
  KEY `idx_alert_email` (`email`),
  KEY `idx_alert_city_status` (`city`, `status`),
  CONSTRAINT `fk_alert_user`
    FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. WebReview (website-wide reviews by any user, approved by admin)
CREATE TABLE IF NOT EXISTS `WebReview` (
  `web_review_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `review_text` TEXT NULL,
  `status` ENUM('approved', 'pending', 'hidden') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`web_review_id`),
  KEY `idx_web_review_user` (`user_id`),
  KEY `idx_web_review_status` (`status`),
  CONSTRAINT `chk_web_review_rating` CHECK (`rating` BETWEEN 1 AND 5),
  CONSTRAINT `fk_web_review_user`
    FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. FAQ (User questions by email, landlord email replies, and public active/answered FAQs)
CREATE TABLE IF NOT EXISTS `FAQ` (
  `faq_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL,
  `user_email` VARCHAR(255) NULL,
  `boarding_id` INT UNSIGNED NULL,
  `topic` VARCHAR(255) NOT NULL,
  `reply_answer` TEXT NULL,
  `replied_by_owner_id` INT UNSIGNED NULL,
  `replied_at` TIMESTAMP NULL DEFAULT NULL,
  `email_sent` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('pending', 'answered', 'active', 'inactive') NOT NULL DEFAULT 'active',
  `display_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`faq_id`),
  KEY `idx_faq_status_order` (`status`, `display_order`),
  KEY `idx_faq_user_email` (`user_email`),
  KEY `idx_faq_boarding` (`boarding_id`),
  CONSTRAINT `fk_faq_user`
    FOREIGN KEY (`user_id`) REFERENCES `User` (`user_id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_faq_boarding`
    FOREIGN KEY (`boarding_id`) REFERENCES `BoardingHouse` (`boarding_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_faq_landlord`
    FOREIGN KEY (`replied_by_owner_id`) REFERENCES `Landlord` (`owner_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
