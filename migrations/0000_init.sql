CREATE TYPE "public"."appeal_status" AS ENUM('pending', 'under_review', 'upheld', 'overturned', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."bed_size" AS ENUM('short', 'standard', 'long');--> statement-breakpoint
CREATE TYPE "public"."case_status" AS ENUM('unaddressed', 'in_progress', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."delivery_method" AS ENUM('person_handoff', 'business_reception', 'unattended_dropoff');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('open', 'investigating', 'resolved_requester_favor', 'resolved_driver_favor', 'closed_no_action');--> statement-breakpoint
CREATE TYPE "public"."driver_status" AS ENUM('offline', 'open_for_deliveries', 'actively_driving');--> statement-breakpoint
CREATE TYPE "public"."evidence_type" AS ENUM('photo', 'screenshot', 'document', 'chat_log', 'other');--> statement-breakpoint
CREATE TYPE "public"."geographic_scope" AS ENUM('local', 'regional', 'interstate');--> statement-breakpoint
CREATE TYPE "public"."grievance_type" AS ENUM('harassment', 'inappropriate_language', 'discrimination', 'safety_concern', 'other');--> statement-breakpoint
CREATE TYPE "public"."location_type" AS ENUM('residence', 'business', 'farm', 'storage_unit', 'other');--> statement-breakpoint
CREATE TYPE "public"."package_size" AS ENUM('sedan_friendly', 'suv_needed', 'truck_required', 'trailer_needed', 'custom');--> statement-breakpoint
CREATE TYPE "public"."pickup_flexibility" AS ENUM('specific_time_today', 'time_window_today', 'specific_datetime', 'date_range_with_notice', 'flexible_anytime');--> statement-breakpoint
CREATE TYPE "public"."route_flexibility" AS ENUM('set_schedule', 'few_days_notice', 'varies', 'spontaneous');--> statement-breakpoint
CREATE TYPE "public"."route_frequency" AS ENUM('multiple_per_week', 'weekly', 'few_per_month', 'monthly', 'few_per_year');--> statement-breakpoint
CREATE TYPE "public"."route_pattern_type" AS ENUM('regular_routes', 'flexible_frequent', 'random_long_distance', 'interested_future');--> statement-breakpoint
CREATE TYPE "public"."route_type" AS ENUM('regular', 'one_time_scheduled', 'one_time_immediate');--> statement-breakpoint
CREATE TYPE "public"."time_flexibility" AS ENUM('specific_time', 'flexible_window', 'anytime_today', 'flexible_days');--> statement-breakpoint
CREATE TYPE "public"."tote_status" AS ENUM('requested', 'offer_pending', 'driver_review', 'driver_accepted', 'en_route_pickup', 'picked_up', 'en_route_dropoff', 'arrived', 'awaiting_verification', 'requester_review', 'verified', 'dispute', 'cancelled', 'closed');--> statement-breakpoint
CREATE TYPE "public"."trailer_type" AS ENUM('utility', 'enclosed', 'flatbed', 'other');--> statement-breakpoint
CREATE TYPE "public"."vehicle_type" AS ENUM('sedan', 'suv', 'pickup', 'van', 'truck_trailer', 'semi', 'other');--> statement-breakpoint
CREATE TYPE "public"."verification_event_type" AS ENUM('photo_timestamp_gps', 'signature_capture', 'driver_confirmation', 'requester_acknowledgment');--> statement-breakpoint
CREATE TABLE "admin_messages" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" varchar,
	"grievance_id" varchar,
	"sent_by" varchar NOT NULL,
	"recipient_id" varchar NOT NULL,
	"content" text NOT NULL,
	"is_notification" boolean DEFAULT false,
	"read" boolean DEFAULT false,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appeals" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" varchar,
	"grievance_id" varchar,
	"appealed_by" varchar NOT NULL,
	"grounds" text NOT NULL,
	"description" text NOT NULL,
	"status" "appeal_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by_referee" varchar,
	"review_notes" text,
	"decision" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"decided_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "delivery_history" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_id" varchar NOT NULL,
	"tote_id" varchar NOT NULL,
	"completed_at" timestamp DEFAULT now(),
	"earnings" real NOT NULL,
	"miles" real NOT NULL,
	"minutes" integer NOT NULL,
	"rating" integer,
	"cancelled" boolean DEFAULT false,
	"cancellation_reason" text
);
--> statement-breakpoint
CREATE TABLE "totes" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_id" varchar,
	"requester_name" text,
	"requester_email" text,
	"requester_phone" text,
	"requester_verification_photo_url" text,
	"pickup_city" text NOT NULL,
	"pickup_address" text NOT NULL,
	"pickup_lat" real,
	"pickup_lng" real,
	"pickup_place_id" text,
	"pickup_formatted_address" text,
	"pickup_display_name" text,
	"dropoff_city" text NOT NULL,
	"dropoff_address" text NOT NULL,
	"dropoff_lat" real,
	"dropoff_lng" real,
	"dropoff_place_id" text,
	"dropoff_formatted_address" text,
	"dropoff_display_name" text,
	"pickup_location" text,
	"dropoff_location" text,
	"item_description" text NOT NULL,
	"item_size" text NOT NULL,
	"urgency" text NOT NULL,
	"is_fragile" boolean DEFAULT false,
	"is_perishable" boolean DEFAULT false,
	"is_temp_sensitive" boolean DEFAULT false,
	"requires_id_at_pickup" boolean DEFAULT false,
	"special_handling" text,
	"pickup_location_type" "location_type",
	"pickup_contact_required" boolean DEFAULT false,
	"pickup_contact_name" text,
	"pickup_contact_phone" text,
	"pickup_flexibility_type" "pickup_flexibility",
	"pickup_window_start" timestamp,
	"pickup_window_end" timestamp,
	"pickup_notice_hours" integer,
	"pickup_time_range" text,
	"pickup_flexibility" time_flexibility,
	"pickup_time_start" timestamp,
	"pickup_time_end" timestamp,
	"pickup_instructions" text,
	"package_size" "package_size",
	"package_weight" text,
	"package_dimensions" text,
	"recipient_name" text,
	"delivery_contact_name" text,
	"delivery_contact_phone" text,
	"delivery_flexibility" time_flexibility,
	"delivery_time_range" text,
	"delivery_time_start" timestamp,
	"delivery_time_end" timestamp,
	"delivery_instructions" text,
	"dropoff_privacy_radius_miles" real DEFAULT 3,
	"dropoff_preview_lat" real,
	"dropoff_preview_lng" real,
	"dropoff_exact_address" text,
	"delivery_location_type" "location_type",
	"delivery_method" "delivery_method",
	"delivery_recipient_name" text,
	"delivery_recipient_relation" text,
	"delivery_business_name" text,
	"requires_signature" boolean DEFAULT false,
	"requires_photo_verification" boolean DEFAULT false,
	"minimum_photos_required" integer DEFAULT 1,
	"driver_verified_at" timestamp,
	"requester_acknowledged_at" timestamp,
	"verification_complete" boolean DEFAULT false,
	"payment_amount" real,
	"status" text DEFAULT 'open',
	"tote_status" "tote_status" DEFAULT 'requested',
	"driver_id" varchar,
	"vehicle_id" varchar,
	"driver_acceptance_photo_url" text,
	"item_photo_url" text,
	"delivery_photo_url" text,
	"requester_photo_urls" text[],
	"is_sensitive_info" boolean DEFAULT false,
	"sensitive_info_type" text,
	"requires_nda" boolean DEFAULT false,
	"sensitive_info_notes" text,
	"driver_delivery_lat" real,
	"driver_delivery_lng" real,
	"estimated_arrival" timestamp,
	"accepted_at" timestamp,
	"picked_up_at" timestamp,
	"delivered_at" timestamp,
	"driver_confirmed_at" timestamp,
	"requester_confirmed_at" timestamp,
	"delivery_type" text DEFAULT 'person-to-person',
	"proof_photo_url" text,
	"stripe_payment_intent_id" text,
	"payment_status" text DEFAULT 'pending',
	"payment_held_at" timestamp,
	"payment_released_at" timestamp,
	"auto_release_at" timestamp,
	"road_distance_miles" real,
	"estimated_duration_minutes" integer,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tote_id" varchar NOT NULL,
	"reported_by" varchar NOT NULL,
	"reported_against" varchar,
	"reason" text NOT NULL,
	"status" "dispute_status" DEFAULT 'open' NOT NULL,
	"case_status" "case_status" DEFAULT 'unaddressed' NOT NULL,
	"assigned_to_admin" varchar,
	"admin_notes" text,
	"resolution" text,
	"action_taken" text,
	"at_fault_user_id" varchar,
	"is_intentional" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"closed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "driver_filter_preferences" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_profile_id" varchar NOT NULL,
	"filter_order" text[] DEFAULT ARRAY['distance', 'urgency', 'payment', 'package_size', 'route_fit'] NOT NULL,
	"max_distance" integer DEFAULT 50,
	"min_payment" real DEFAULT 10,
	"accepted_package_sizes" text[] DEFAULT ARRAY['sedan_friendly', 'suv_needed'],
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "driver_filter_preferences_driver_profile_id_unique" UNIQUE("driver_profile_id")
);
--> statement-breakpoint
CREATE TABLE "driver_location_snapshots" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_profile_id" varchar NOT NULL,
	"latitude" real NOT NULL,
	"longitude" real NOT NULL,
	"accuracy" real,
	"heading" real,
	"speed" real,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "driver_location_snapshots_driver_profile_id_unique" UNIQUE("driver_profile_id")
);
--> statement-breakpoint
CREATE TABLE "driver_presence" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_profile_id" varchar NOT NULL,
	"status" "driver_status" DEFAULT 'offline' NOT NULL,
	"pickup_radius_miles" integer DEFAULT 25,
	"last_heartbeat_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "driver_presence_driver_profile_id_unique" UNIQUE("driver_profile_id")
);
--> statement-breakpoint
CREATE TABLE "driver_profiles" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"vehicle_info" text NOT NULL,
	"phone_number" text NOT NULL,
	"profile_photo_url" text NOT NULL,
	"license_photo_front_url" text NOT NULL,
	"license_photo_back_url" text NOT NULL,
	"verification_photo_url" text NOT NULL,
	"license_verified" boolean DEFAULT false,
	"insurance_acknowledged" boolean DEFAULT false NOT NULL,
	"insurance_acknowledged_at" timestamp,
	"motivations" text[],
	"motivation_other" text,
	"rating" real DEFAULT 5,
	"review_count" integer DEFAULT 0,
	"totes_completed" integer DEFAULT 0,
	"notification_radius" integer DEFAULT 50,
	"stripe_connected_account_id" text,
	"venmo_handle" text,
	"zelle_handle" text,
	"cash_app_handle" text,
	"home_city" text,
	"route_pattern_type" "route_pattern_type",
	"regular_routes" text[],
	"route_frequency" "route_frequency",
	"route_flexibility" "route_flexibility",
	"driving_purpose" text[],
	"geographic_scope" "geographic_scope",
	"delivery_preferences" text[],
	"willing_to_shop" boolean DEFAULT false,
	"default_status" "driver_status" DEFAULT 'offline',
	"default_pickup_radius_miles" integer DEFAULT 25,
	"gps_enabled" boolean DEFAULT false,
	"last_online_at" timestamp,
	"license_photo_url" text
);
--> statement-breakpoint
CREATE TABLE "driver_routes" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_id" varchar NOT NULL,
	"route_type" "route_type" DEFAULT 'regular' NOT NULL,
	"vehicle_id" varchar,
	"start_location" text NOT NULL,
	"start_lat" real NOT NULL,
	"start_lng" real NOT NULL,
	"end_location" text NOT NULL,
	"end_lat" real NOT NULL,
	"end_lng" real NOT NULL,
	"departure_at" timestamp NOT NULL,
	"earliest_departure" timestamp,
	"arrival_deadline" timestamp,
	"route_options" jsonb,
	"selected_route_index" integer,
	"has_return_trip" boolean DEFAULT false,
	"return_departure_at" timestamp,
	"return_earliest_departure" timestamp,
	"return_arrival_deadline" timestamp,
	"return_route_options" jsonb,
	"return_selected_route_index" integer,
	"use_different_return_route" boolean DEFAULT false,
	"return_start_location" text,
	"return_start_lat" real,
	"return_start_lng" real,
	"return_end_location" text,
	"return_end_lat" real,
	"return_end_lng" real,
	"is_active" boolean DEFAULT true,
	"completed" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "driver_vehicles" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_profile_id" varchar NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"year" integer NOT NULL,
	"color" text,
	"license_plate" text,
	"vehicle_type" "vehicle_type" NOT NULL,
	"vehicle_type_other" text,
	"has_pickup_bed" boolean DEFAULT false,
	"bed_size" "bed_size",
	"has_trailer" boolean DEFAULT false,
	"trailer_type" "trailer_type",
	"passenger_capacity" integer,
	"cargo_length" integer,
	"cargo_width" integer,
	"cargo_height" integer,
	"max_weight_capacity" integer,
	"has_tow_hitch" boolean DEFAULT false,
	"has_tie_downs" boolean DEFAULT false,
	"has_covered_cargo" boolean DEFAULT false,
	"capabilities" text[],
	"is_active" boolean DEFAULT true,
	"is_primary" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "evidence_attachments" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" varchar,
	"grievance_id" varchar,
	"appeal_id" varchar,
	"uploaded_by" varchar NOT NULL,
	"evidence_type" "evidence_type" NOT NULL,
	"file_url" text NOT NULL,
	"file_name" text,
	"description" text,
	"uploaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grievances" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tote_id" varchar,
	"reported_by" varchar NOT NULL,
	"reported_against" varchar,
	"grievance_type" "grievance_type" NOT NULL,
	"other_description" text,
	"description" text NOT NULL,
	"case_status" "case_status" DEFAULT 'unaddressed' NOT NULL,
	"assigned_to_admin" varchar,
	"admin_notes" text,
	"resolution" text,
	"action_taken" text,
	"at_fault_user_id" varchar,
	"is_intentional" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"closed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "location_updates" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tote_id" varchar NOT NULL,
	"driver_id" varchar NOT NULL,
	"latitude" real NOT NULL,
	"longitude" real NOT NULL,
	"accuracy" real,
	"heading" real,
	"speed" real,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tote_id" varchar NOT NULL,
	"sender_id" varchar NOT NULL,
	"recipient_id" varchar NOT NULL,
	"content" text NOT NULL,
	"read" boolean DEFAULT false,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo_uploads" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar,
	"photo_type" text NOT NULL,
	"file_path" text NOT NULL,
	"context" text,
	"tote_id" varchar,
	"ip_address" text,
	"metadata" jsonb,
	"uploaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ratings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tote_id" varchar NOT NULL,
	"rater_id" varchar NOT NULL,
	"ratee_id" varchar NOT NULL,
	"stars" integer NOT NULL,
	"positive_attributes" text[],
	"comment" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "requestor_profiles" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"phone" text NOT NULL,
	"stripe_customer_id" text,
	"id_verified" boolean DEFAULT false,
	"id_photo_url" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"sid" varchar PRIMARY KEY NOT NULL,
	"sess" jsonb NOT NULL,
	"expire" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "terms_acceptances" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar NOT NULL,
	"terms_version" text DEFAULT 'v1.0' NOT NULL,
	"user_type" text NOT NULL,
	"context" text NOT NULL,
	"tote_id" varchar,
	"ip_address" text,
	"accepted_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar,
	"first_name" varchar,
	"last_name" varchar,
	"profile_image_url" varchar,
	"password_hash" varchar(255),
	"email_verified" boolean DEFAULT false,
	"last_login_at" timestamp,
	"password_reset_token" varchar(255),
	"password_reset_expires_at" timestamp,
	"phone" text,
	"is_driver" boolean DEFAULT false,
	"is_admin" boolean DEFAULT false,
	"at_fault_count" integer DEFAULT 0,
	"suspended_until" timestamp,
	"suspension_reason" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification_events" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tote_id" varchar NOT NULL,
	"user_id" varchar NOT NULL,
	"event_type" "verification_event_type" NOT NULL,
	"photo_object_key" text,
	"photo_url" text,
	"gps_lat" real,
	"gps_lng" real,
	"gps_accuracy" real,
	"photo_timestamp" timestamp,
	"signature_data" text,
	"signatory_name" text,
	"signatory_relation" text,
	"device_info" jsonb,
	"exif_metadata" jsonb,
	"exif_hash" text,
	"verified" boolean DEFAULT false,
	"verification_notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_photos" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"driver_id" varchar NOT NULL,
	"tote_id" varchar NOT NULL,
	"photo_url" text NOT NULL,
	"verified" boolean DEFAULT false,
	"verified_by" text,
	"verified_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "admin_messages" ADD CONSTRAINT "admin_messages_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_messages" ADD CONSTRAINT "admin_messages_grievance_id_grievances_id_fk" FOREIGN KEY ("grievance_id") REFERENCES "public"."grievances"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_messages" ADD CONSTRAINT "admin_messages_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_messages" ADD CONSTRAINT "admin_messages_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_grievance_id_grievances_id_fk" FOREIGN KEY ("grievance_id") REFERENCES "public"."grievances"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_appealed_by_users_id_fk" FOREIGN KEY ("appealed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_reviewed_by_referee_users_id_fk" FOREIGN KEY ("reviewed_by_referee") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_history" ADD CONSTRAINT "delivery_history_driver_id_driver_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_history" ADD CONSTRAINT "delivery_history_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totes" ADD CONSTRAINT "totes_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totes" ADD CONSTRAINT "totes_driver_id_driver_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totes" ADD CONSTRAINT "totes_vehicle_id_driver_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."driver_vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_reported_against_users_id_fk" FOREIGN KEY ("reported_against") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_assigned_to_admin_users_id_fk" FOREIGN KEY ("assigned_to_admin") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_at_fault_user_id_users_id_fk" FOREIGN KEY ("at_fault_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_filter_preferences" ADD CONSTRAINT "driver_filter_preferences_driver_profile_id_driver_profiles_id_fk" FOREIGN KEY ("driver_profile_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_location_snapshots" ADD CONSTRAINT "driver_location_snapshots_driver_profile_id_driver_profiles_id_fk" FOREIGN KEY ("driver_profile_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_presence" ADD CONSTRAINT "driver_presence_driver_profile_id_driver_profiles_id_fk" FOREIGN KEY ("driver_profile_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_profiles" ADD CONSTRAINT "driver_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_routes" ADD CONSTRAINT "driver_routes_driver_id_driver_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_routes" ADD CONSTRAINT "driver_routes_vehicle_id_driver_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."driver_vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_vehicles" ADD CONSTRAINT "driver_vehicles_driver_profile_id_driver_profiles_id_fk" FOREIGN KEY ("driver_profile_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_attachments" ADD CONSTRAINT "evidence_attachments_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_attachments" ADD CONSTRAINT "evidence_attachments_grievance_id_grievances_id_fk" FOREIGN KEY ("grievance_id") REFERENCES "public"."grievances"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_attachments" ADD CONSTRAINT "evidence_attachments_appeal_id_appeals_id_fk" FOREIGN KEY ("appeal_id") REFERENCES "public"."appeals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_attachments" ADD CONSTRAINT "evidence_attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_reported_against_users_id_fk" FOREIGN KEY ("reported_against") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_assigned_to_admin_users_id_fk" FOREIGN KEY ("assigned_to_admin") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grievances" ADD CONSTRAINT "grievances_at_fault_user_id_users_id_fk" FOREIGN KEY ("at_fault_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_updates" ADD CONSTRAINT "location_updates_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_updates" ADD CONSTRAINT "location_updates_driver_id_driver_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_uploads" ADD CONSTRAINT "photo_uploads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_uploads" ADD CONSTRAINT "photo_uploads_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_rater_id_users_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_ratee_id_users_id_fk" FOREIGN KEY ("ratee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requestor_profiles" ADD CONSTRAINT "requestor_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terms_acceptances" ADD CONSTRAINT "terms_acceptances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terms_acceptances" ADD CONSTRAINT "terms_acceptances_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_photos" ADD CONSTRAINT "verification_photos_driver_id_driver_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."driver_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_photos" ADD CONSTRAINT "verification_photos_tote_id_totes_id_fk" FOREIGN KEY ("tote_id") REFERENCES "public"."totes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "driver_routes_driver_idx" ON "driver_routes" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "driver_routes_type_idx" ON "driver_routes" USING btree ("route_type");--> statement-breakpoint
CREATE INDEX "driver_routes_departure_idx" ON "driver_routes" USING btree ("departure_at");--> statement-breakpoint
CREATE INDEX "driver_routes_return_departure_idx" ON "driver_routes" USING btree ("return_departure_at");--> statement-breakpoint
CREATE INDEX "IDX_session_expire" ON "sessions" USING btree ("expire");