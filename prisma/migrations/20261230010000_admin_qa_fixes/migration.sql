-- Product availability can be marked out of stock from admin.
ALTER TABLE `Product` MODIFY `availability` ENUM('in_stock', 'pre_order', 'limited', 'restocked', 'out_of_stock') NOT NULL DEFAULT 'in_stock';

-- Concierge request numbers now use ASL-REQ-<n>. Rewrite existing ASL<n> values.
UPDATE `ConciergeRequest`
SET `number` = CONCAT('ASL-REQ-', SUBSTRING(`number`, 4))
WHERE `number` REGEXP '^ASL[0-9]+$';
