-- AlterTable
ALTER TABLE `OtpCode` MODIFY `purpose` ENUM('login', 'verify_phone', 'verify_email', 'reset_password') NOT NULL;
