-- AlterTable
ALTER TABLE `users` ADD COLUMN `username` VARCHAR(64) NULL;

-- Backfill existing rows (stable unique per id)
UPDATE `users` SET `username` = CONCAT('user_', `id`) WHERE `username` IS NULL;

-- AlterTable
ALTER TABLE `users` MODIFY `username` VARCHAR(64) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `users_username_key` ON `users`(`username`);
