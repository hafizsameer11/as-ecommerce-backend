-- Default drop deposit is now 50%. Existing drops still on the old 20% default move with it.
ALTER TABLE `Drop` MODIFY `depositPct` INTEGER NOT NULL DEFAULT 50;

UPDATE `Drop` SET `depositPct` = 50 WHERE `depositPct` = 20;

UPDATE `Setting`
SET `value` = JSON_SET(`value`, '$.depositPctDefault', 50)
WHERE `group` = 'drops';

UPDATE `Slot`
SET `subhead` = REPLACE(`subhead`, '20% deposit', '50% deposit')
WHERE `subhead` LIKE '%20% deposit%';
