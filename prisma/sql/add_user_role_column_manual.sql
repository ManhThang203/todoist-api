-- Chạy trên đúng database (cùng DATABASE_URL với ứng dụng).
-- Nếu MySQL báo "Duplicate column name 'role'" thì cột đã tồn tại — không cần làm gì thêm ở bước này.

ALTER TABLE `users` ADD COLUMN `role` ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER';
