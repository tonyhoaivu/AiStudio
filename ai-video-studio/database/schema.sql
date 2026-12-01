-- ============================================================================
-- AI VIDEO STUDIO - PHIEN BAN 1 (PHP 8.2+ / MySQL 8.0+ / MariaDB 10.4+)
-- Tuong thich Windows XAMPP & Shared Hosting (cPanel / DirectAdmin)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `ai_video_studio`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ai_video_studio`;

-- 1. Bang nguoi dung (Auth & Quan ly tai khoan)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  `is_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Bang tai nguyen media (Anh, Video, Nhac nen, Giong doc da tai len)
CREATE TABLE IF NOT EXISTS `media_assets` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `asset_type` ENUM('image', 'video', 'audio', 'voice') NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(100) NOT NULL,
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_media_user` (`user_id`),
  CONSTRAINT `fk_media_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Bang du an & thu vien video
CREATE TABLE IF NOT EXISTS `video_projects` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `mode` ENUM('image_slideshow', 'text_template') NOT NULL DEFAULT 'image_slideshow',
  `aspect_ratio` ENUM('16:9', '9:16', '1:1') NOT NULL DEFAULT '16:9',
  `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 10,
  `template_theme` VARCHAR(60) NOT NULL DEFAULT 'studio_dark',
  `color_filter` VARCHAR(40) NOT NULL DEFAULT 'none',
  `headline_text` VARCHAR(255) NOT NULL DEFAULT '',
  `body_text` TEXT NULL,
  `motion_style` ENUM('none', 'fade', 'slide_up', 'pulse') NOT NULL DEFAULT 'slide_up',
  `timeline_json` LONGTEXT NOT NULL,
  `subtitles_srt` TEXT NULL,
  `audio_path` VARCHAR(255) NULL,
  `voice_path` VARCHAR(255) NULL,
  `output_mp4_path` VARCHAR(255) NULL,
  `render_engine` ENUM('demo_only', 'browser_webm', 'ffmpeg_mp4') NOT NULL DEFAULT 'demo_only',
  `status` ENUM('draft', 'rendered', 'failed') NOT NULL DEFAULT 'draft',
  `is_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_projects_user` (`user_id`),
  CONSTRAINT `fk_projects_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- DU LIEU DEMO (DANH DAU RO RANG is_demo = 1)
-- Luu y: Tai khoan demo duoc tao tu dong qua trang Dang ky/Demo Setup de dam bao
-- ma hoa bcrypt hop le tren may ban, hoac ban co the dang ky tai khoan moi ngay.
-- ============================================================================
