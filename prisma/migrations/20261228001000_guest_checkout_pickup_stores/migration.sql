-- Guest checkout is on by default. Existing checkout settings move with that default.
UPDATE `Setting`
SET `value` = JSON_SET(`value`, '$.guestCheckout', CAST('true' AS JSON))
WHERE `group` = 'checkout';

-- Extra pick-up stores. Existing rows with the same name are left as-is.
INSERT INTO `PickupLocation` (`id`, `name`, `address`, `city`, `state`, `country`, `phone`, `hours`, `active`, `concierge`, `capacityPerDay`, `createdAt`, `updatedAt`)
SELECT 'loc_asl_ikoyi', 'ASL ORIGINALS Ikoyi', '12A Bourdillon Road, Ikoyi', 'Lagos', 'Lagos', 'NG', '+234 810 123 4567', 'Mon - Sat: 10:00 AM - 9:00 PM · Sun: 12:00 PM - 7:00 PM', true, true, 40, NOW(3), NOW(3)
WHERE NOT EXISTS (SELECT 1 FROM `PickupLocation` WHERE `name` = 'ASL ORIGINALS Ikoyi');

INSERT INTO `PickupLocation` (`id`, `name`, `address`, `city`, `state`, `country`, `phone`, `hours`, `active`, `concierge`, `capacityPerDay`, `createdAt`, `updatedAt`)
SELECT 'loc_asl_vi', 'ASL ORIGINALS Victoria Island', '15 Adeola Odeku Street, Victoria Island', 'Lagos', 'Lagos', 'NG', '+234 810 123 4567', 'Mon - Sat: 10:00 AM - 9:00 PM · Sun: 12:00 PM - 7:00 PM', true, true, 40, NOW(3), NOW(3)
WHERE NOT EXISTS (SELECT 1 FROM `PickupLocation` WHERE `name` = 'ASL ORIGINALS Victoria Island');

INSERT INTO `PickupLocation` (`id`, `name`, `address`, `city`, `state`, `country`, `phone`, `hours`, `active`, `concierge`, `capacityPerDay`, `createdAt`, `updatedAt`)
SELECT 'loc_asl_abuja', 'ASL ORIGINALS Abuja', '18 Gana Street, Maitama', 'Abuja', 'FCT', 'NG', '+234 810 123 4567', 'Mon - Sat: 10:00 AM - 9:00 PM · Sun: 12:00 PM - 7:00 PM', true, false, 40, NOW(3), NOW(3)
WHERE NOT EXISTS (SELECT 1 FROM `PickupLocation` WHERE `name` = 'ASL ORIGINALS Abuja');
