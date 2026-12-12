-- Quick driver signup: ID photos are collected after signup (required before accepting a tote).
ALTER TABLE "driver_profiles" ALTER COLUMN "profile_photo_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_profiles" ALTER COLUMN "license_photo_front_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_profiles" ALTER COLUMN "license_photo_back_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_profiles" ALTER COLUMN "verification_photo_url" DROP NOT NULL;
