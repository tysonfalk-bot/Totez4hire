import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, real, timestamp, boolean, index, jsonb, pgEnum, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Enums for data integrity
export const vehicleTypeEnum = pgEnum("vehicle_type", ["sedan", "suv", "pickup", "van", "truck_trailer", "semi", "other"]);
export const bedSizeEnum = pgEnum("bed_size", ["short", "standard", "long"]);
export const trailerTypeEnum = pgEnum("trailer_type", ["utility", "enclosed", "flatbed", "other"]);
export const routeFrequencyEnum = pgEnum("route_frequency", ["multiple_per_week", "weekly", "few_per_month", "monthly", "few_per_year"]);
export const routeFlexibilityEnum = pgEnum("route_flexibility", ["set_schedule", "few_days_notice", "varies", "spontaneous"]);
export const routePatternTypeEnum = pgEnum("route_pattern_type", ["regular_routes", "flexible_frequent", "random_long_distance", "interested_future"]);
export const geographicScopeEnum = pgEnum("geographic_scope", ["local", "regional", "interstate"]);
export const locationTypeEnum = pgEnum("location_type", ["residence", "business", "farm", "storage_unit", "other"]);
export const timeFlexibilityEnum = pgEnum("time_flexibility", ["specific_time", "flexible_window", "anytime_today", "flexible_days"]);
export const packageSizeEnum = pgEnum("package_size", ["sedan_friendly", "suv_needed", "truck_required", "trailer_needed", "custom"]);
export const pickupFlexibilityEnum = pgEnum("pickup_flexibility", ["specific_time_today", "time_window_today", "specific_datetime", "date_range_with_notice", "flexible_anytime"]);
export const disputeStatusEnum = pgEnum("dispute_status", ["open", "investigating", "resolved_requester_favor", "resolved_driver_favor", "closed_no_action"]);
export const grievanceTypeEnum = pgEnum("grievance_type", ["harassment", "inappropriate_language", "discrimination", "safety_concern", "other"]);
export const caseStatusEnum = pgEnum("case_status", ["unaddressed", "in_progress", "resolved"]);
export const appealStatusEnum = pgEnum("appeal_status", ["pending", "under_review", "upheld", "overturned", "dismissed"]);
export const evidenceTypeEnum = pgEnum("evidence_type", ["photo", "screenshot", "document", "chat_log", "other"]);
// Delivery verification enums
export const deliveryMethodEnum = pgEnum("delivery_method", ["person_handoff", "business_reception", "unattended_dropoff"]);
export const toteStatusEnum = pgEnum("tote_status", [
  "requested", 
  "offer_pending", 
  "driver_review", 
  "driver_accepted", 
  "en_route_pickup", 
  "picked_up", 
  "en_route_dropoff", 
  "arrived", 
  "awaiting_verification", 
  "requester_review", 
  "verified", 
  "dispute", 
  "cancelled",
  "closed"
]);
export const verificationEventTypeEnum = pgEnum("verification_event_type", [
  "photo_timestamp_gps", 
  "signature_capture", 
  "driver_confirmation", 
  "requester_acknowledgment"
]);

// Driver status for real-time GPS tracking
export const driverStatusEnum = pgEnum("driver_status", [
  "offline",                 // Not available for deliveries
  "open_for_deliveries",     // Available, ready to accept new delivery requests
  "actively_driving"         // Currently driving, open for pickups en route
]);

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// Users table - supports Replit Auth with marketplace extensions
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  // Replit Auth fields
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  // Email/Password authentication fields
  passwordHash: varchar("password_hash", { length: 255 }), // For email/password auth (nullable for OAuth users)
  emailVerified: boolean("email_verified").default(false), // Track email verification status
  lastLoginAt: timestamp("last_login_at"), // Track last login for security
  passwordResetToken: varchar("password_reset_token", { length: 255 }), // For password reset flow
  passwordResetExpiresAt: timestamp("password_reset_expires_at"), // Reset token expiration
  // Marketplace-specific fields
  phone: text("phone"),
  isDriver: boolean("is_driver").default(false),
  isAdmin: boolean("is_admin").default(false),
  // Dispute/Grievance tracking
  atFaultCount: integer("at_fault_count").default(0), // Track number of at-fault determinations
  suspendedUntil: timestamp("suspended_until"), // Platform suspension end date
  suspensionReason: text("suspension_reason"), // Reason for suspension
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const driverProfiles = pgTable("driver_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  vehicleInfo: text("vehicle_info").notNull(),
  phoneNumber: text("phone_number").notNull(), // REQUIRED for driver
  // Photo verification fields - REQUIRED for driver onboarding
  profilePhotoUrl: text("profile_photo_url").notNull(), // PUBLIC - shown on driver listings
  licensePhotoFrontUrl: text("license_photo_front_url").notNull(), // PRIVATE - verification only
  licensePhotoBackUrl: text("license_photo_back_url").notNull(), // PRIVATE - verification only
  verificationPhotoUrl: text("verification_photo_url").notNull(), // PRIVATE - selfie with license
  licenseVerified: boolean("license_verified").default(false),
  // Insurance acknowledgment - REQUIRED
  insuranceAcknowledged: boolean("insurance_acknowledged").notNull().default(false),
  insuranceAcknowledgedAt: timestamp("insurance_acknowledged_at"),
  // Driver motivation - Why they're using Totes4Hire
  motivations: text("motivations").array(), // help_pay_gas, help_neighbors, checking_out, other
  motivationOther: text("motivation_other"), // Custom motivation if "other" selected
  // Rating and stats
  rating: real("rating").default(5.0),
  reviewCount: integer("review_count").default(0),
  totesCompleted: integer("totes_completed").default(0),
  notificationRadius: integer("notification_radius").default(50), // miles
  // Payment info
  stripeConnectedAccountId: text("stripe_connected_account_id"),
  venmoHandle: text("venmo_handle"),
  zelleHandle: text("zelle_handle"),
  cashAppHandle: text("cash_app_handle"),
  // Extended profile fields - Driving patterns
  homeCity: text("home_city"), // Confidential - for matching algorithm only
  routePatternType: routePatternTypeEnum("route_pattern_type"), // Type of driving pattern: regular routes, flexible, random, interested
  regularRoutes: text("regular_routes").array(), // Array of route descriptions
  routeFrequency: routeFrequencyEnum("route_frequency"), // Enum for data integrity
  routeFlexibility: routeFlexibilityEnum("route_flexibility"), // Enum for data integrity
  drivingPurpose: text("driving_purpose").array(), // commute, groceries, errands, interstate, rural_to_city
  geographicScope: geographicScopeEnum("geographic_scope"), // Enum for data integrity
  deliveryPreferences: text("delivery_preferences").array(), // groceries, personal items, medicine, etc.
  willingToShop: boolean("willing_to_shop").default(false),
  // Real-time GPS tracking and availability settings
  defaultStatus: driverStatusEnum("default_status").default("offline"), // Default status when driver comes online
  defaultPickupRadiusMiles: integer("default_pickup_radius_miles").default(25), // Default detour radius
  gpsEnabled: boolean("gps_enabled").default(false), // Whether driver has enabled GPS tracking
  lastOnlineAt: timestamp("last_online_at"), // Last time driver was active
  // Legacy field - keeping for backwards compatibility
  licensePhotoUrl: text("license_photo_url"),
});

// Driver vehicles - supports multiple vehicles per driver
export const driverVehicles = pgTable("driver_vehicles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverProfileId: varchar("driver_profile_id").notNull().references(() => driverProfiles.id),
  // Vehicle identification
  make: text("make").notNull(), // Toyota, Ford, etc.
  model: text("model").notNull(), // Camry, F-150, etc.
  year: integer("year").notNull(),
  color: text("color"),
  licensePlate: text("license_plate"), // Optional - for driver's records
  // Vehicle type and specifics
  vehicleType: vehicleTypeEnum("vehicle_type").notNull(),
  vehicleTypeOther: text("vehicle_type_other"), // Custom type if "other" selected
  // Pickup truck specific
  hasPickupBed: boolean("has_pickup_bed").default(false),
  bedSize: bedSizeEnum("bed_size"), // short, standard, long
  // Trailer specific
  hasTrailer: boolean("has_trailer").default(false),
  trailerType: trailerTypeEnum("trailer_type"), // utility, enclosed, flatbed, other
  // Capacity details
  passengerCapacity: integer("passenger_capacity"), // For context - if item needs supervision
  cargoLength: integer("cargo_length"), // inches - for matching large items
  cargoWidth: integer("cargo_width"), // inches
  cargoHeight: integer("cargo_height"), // inches
  maxWeightCapacity: integer("max_weight_capacity"), // pounds
  // Capabilities
  hasTowHitch: boolean("has_tow_hitch").default(false),
  hasTieDowns: boolean("has_tie_downs").default(false),
  hasCoveredCargo: boolean("has_covered_cargo").default(false),
  // Transport capabilities (what can this vehicle carry)
  capabilities: text("capabilities").array(), // small_packages, medium_boxes, large_items, bulky, outdoor_equipment, building_materials, livestock, temperature_sensitive
  isActive: boolean("is_active").default(true),
  isPrimary: boolean("is_primary").default(false), // One vehicle should be marked as primary - enforced in application logic
  createdAt: timestamp("created_at").defaultNow(),
});

// Requestor profiles - for users who want to accept drivers (not required for anonymous requests)
export const requestorProfiles = pgTable("requestor_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  phone: text("phone").notNull(),
  stripeCustomerId: text("stripe_customer_id"),
  idVerified: boolean("id_verified").default(false),
  idPhotoUrl: text("id_photo_url"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Totes - the core delivery/pickup transactions (formerly delivery_requests)
export const totes = pgTable("totes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  requesterId: varchar("requester_id").references(() => users.id), // nullable for anonymous requests
  // Anonymous requester contact info (used when requesterId is null)
  requesterName: text("requester_name"),
  requesterEmail: text("requester_email"),
  requesterPhone: text("requester_phone"),
  // Requester verification photo (selfie with license)
  requesterVerificationPhotoUrl: text("requester_verification_photo_url"),
  // Pickup address - split into city/state and street address (SOURCE OF TRUTH)
  pickupCity: text("pickup_city").notNull(), // City, State format (e.g., "Reno, NV")
  pickupAddress: text("pickup_address").notNull(), // Street address, landmark, or business
  pickupLat: real("pickup_lat"),
  pickupLng: real("pickup_lng"),
  // Pickup location search metadata (from Nominatim API)
  pickupPlaceId: text("pickup_place_id"), // OpenStreetMap place ID from search
  pickupFormattedAddress: text("pickup_formatted_address"), // Full formatted address from Nominatim
  pickupDisplayName: text("pickup_display_name"), // Display name from search (e.g., "McDonald's, Fallon, NV")
  // Dropoff address - split into city/state and street address (SOURCE OF TRUTH)
  dropoffCity: text("dropoff_city").notNull(), // City, State format (e.g., "Las Vegas, NV")
  dropoffAddress: text("dropoff_address").notNull(), // Street address, landmark, or business
  dropoffLat: real("dropoff_lat"),
  dropoffLng: real("dropoff_lng"),
  // Dropoff location search metadata (from Nominatim API)
  dropoffPlaceId: text("dropoff_place_id"), // OpenStreetMap place ID from search
  dropoffFormattedAddress: text("dropoff_formatted_address"), // Full formatted address from Nominatim
  dropoffDisplayName: text("dropoff_display_name"), // Display name from search (e.g., "Walmart Supercenter, Las Vegas, NV")
  // Legacy combined location fields - auto-generated from split fields for backward compatibility
  pickupLocation: text("pickup_location"),
  dropoffLocation: text("dropoff_location"),
  itemDescription: text("item_description").notNull(),
  itemSize: text("item_size").notNull(), // small, medium, large, bulky
  urgency: text("urgency").notNull(), // standard, urgent, same-day
  // Item details - special handling requirements
  isFragile: boolean("is_fragile").default(false),
  isPerishable: boolean("is_perishable").default(false),
  isTempSensitive: boolean("is_temp_sensitive").default(false),
  requiresIdAtPickup: boolean("requires_id_at_pickup").default(false),
  specialHandling: text("special_handling"), // Item-level special handling instructions
  // Pickup details
  pickupLocationType: locationTypeEnum("pickup_location_type"),
  pickupContactRequired: boolean("pickup_contact_required").default(false),
  pickupContactName: text("pickup_contact_name"), // If contact required
  pickupContactPhone: text("pickup_contact_phone"), // If contact required
  // New flexible pickup timing system
  pickupFlexibilityType: pickupFlexibilityEnum("pickup_flexibility_type"),
  pickupWindowStart: timestamp("pickup_window_start"), // Start of pickup window
  pickupWindowEnd: timestamp("pickup_window_end"), // End of pickup window  
  pickupNoticeHours: integer("pickup_notice_hours"), // Hours of notice required (for flexible_anytime)
  pickupTimeRange: text("pickup_time_range"), // Human-readable display: "3PM-6PM Friday" or "Nov 15-Dec 15, 24hr notice"
  // Legacy fields (keep for backward compatibility)
  pickupFlexibility: timeFlexibilityEnum("pickup_flexibility"),
  pickupTimeStart: timestamp("pickup_time_start"), 
  pickupTimeEnd: timestamp("pickup_time_end"), 
  pickupInstructions: text("pickup_instructions"), // Gate code, parking, etc.
  // Package size and dimensions
  packageSize: packageSizeEnum("package_size"),
  packageWeight: text("package_weight"), // e.g., "15 lbs", "under 50 lbs"
  packageDimensions: text("package_dimensions"), // e.g., "24x18x12 inches"
  // Delivery details
  recipientName: text("recipient_name"), // Delivery recipient if different from requester
  deliveryContactName: text("delivery_contact_name"), // Contact at delivery location
  deliveryContactPhone: text("delivery_contact_phone"), // Contact phone
  deliveryFlexibility: timeFlexibilityEnum("delivery_flexibility"),
  deliveryTimeRange: text("delivery_time_range"), // Human-readable delivery window
  deliveryTimeStart: timestamp("delivery_time_start"), // Structured timestamp for matching
  deliveryTimeEnd: timestamp("delivery_time_end"), // Structured timestamp for matching
  deliveryInstructions: text("delivery_instructions"), // Drop-off location, instructions
  // Delivery location privacy - new privacy system
  dropoffPrivacyRadiusMiles: real("dropoff_privacy_radius_miles").default(3.0), // Privacy radius in miles
  dropoffPreviewLat: real("dropoff_preview_lat"), // Obfuscated coordinates shown pre-acceptance
  dropoffPreviewLng: real("dropoff_preview_lng"), // Obfuscated coordinates shown pre-acceptance
  dropoffExactAddress: text("dropoff_exact_address"), // Full address revealed post-acceptance
  deliveryLocationType: locationTypeEnum("delivery_location_type"), // business, residence, etc.
  // Delivery method and verification
  deliveryMethod: deliveryMethodEnum("delivery_method"), // person_handoff, business_reception, unattended_dropoff
  deliveryRecipientName: text("delivery_recipient_name"), // Specific person for handoff
  deliveryRecipientRelation: text("delivery_recipient_relation"), // "owner", "family_member", "employee"
  deliveryBusinessName: text("delivery_business_name"), // For business reception
  requiresSignature: boolean("requires_signature").default(false),
  requiresPhotoVerification: boolean("requires_photo_verification").default(false),
  minimumPhotosRequired: integer("minimum_photos_required").default(1),
  // Verification and confirmation tracking
  driverVerifiedAt: timestamp("driver_verified_at"), // When driver submitted verification
  requesterAcknowledgedAt: timestamp("requester_acknowledged_at"), // When requester confirmed delivery
  verificationComplete: boolean("verification_complete").default(false),
  paymentAmount: real("payment_amount"),
  // Legacy status field - keeping for backward compatibility during migration
  status: text("status").default("open"), // open, accepted, picked_up, in_transit, delivered, confirmed, cancelled
  // New enum-based status - enforces state machine
  toteStatus: toteStatusEnum("tote_status").default("requested"),
  driverId: varchar("driver_id").references(() => driverProfiles.id),
  // Vehicle used for this tote (nullable until driver accepts)
  vehicleId: varchar("vehicle_id").references(() => driverVehicles.id),
  // Driver acceptance photo (fresh selfie when accepting)
  driverAcceptancePhotoUrl: text("driver_acceptance_photo_url"),
  // Item photo (taken at pickup)
  itemPhotoUrl: text("item_photo_url"),
  // Delivery photo (taken at dropoff)
  deliveryPhotoUrl: text("delivery_photo_url"),
  // Requester-uploaded photos (attached when creating request)
  requesterPhotoUrls: text("requester_photo_urls").array(), // Photos uploaded by requester with the request
  // Sensitive information handling
  isSensitiveInfo: boolean("is_sensitive_info").default(false), // Court filings, medical records, legal documents
  sensitiveInfoType: text("sensitive_info_type"), // "court_filing", "medical", "legal", "financial", "other"
  requiresNDA: boolean("requires_nda").default(false), // Whether driver must sign NDA
  sensitiveInfoNotes: text("sensitive_info_notes"), // Additional context about sensitive nature
  // Driver's location when delivery marked complete (for proof)
  driverDeliveryLat: real("driver_delivery_lat"),
  driverDeliveryLng: real("driver_delivery_lng"),
  // ETA and timeline tracking
  estimatedArrival: timestamp("estimated_arrival"),
  acceptedAt: timestamp("accepted_at"),
  pickedUpAt: timestamp("picked_up_at"),
  deliveredAt: timestamp("delivered_at"),
  driverConfirmedAt: timestamp("driver_confirmed_at"),
  requesterConfirmedAt: timestamp("requester_confirmed_at"),
  // Delivery preferences
  deliveryType: text("delivery_type").default("person-to-person"), // person-to-person, drop-off
  proofPhotoUrl: text("proof_photo_url"), // For drop-off deliveries
  // Payment tracking
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  paymentStatus: text("payment_status").default("pending"), // pending, held, released, refunded
  paymentHeldAt: timestamp("payment_held_at"),
  paymentReleasedAt: timestamp("payment_released_at"),
  autoReleaseAt: timestamp("auto_release_at"), // Timestamp for auto-release (5-10 min after delivery)
  // Calculated distance and time fields (populated via Mapbox API)
  roadDistanceMiles: real("road_distance_miles"), // Actual road miles from pickup to dropoff
  estimatedDurationMinutes: integer("estimated_duration_minutes"), // Estimated delivery time (pickup to dropoff)
  createdAt: timestamp("created_at").defaultNow(),
});

// Verification photos for driver identity verification
export const verificationPhotos = pgTable("verification_photos", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverId: varchar("driver_id").notNull().references(() => driverProfiles.id),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  photoUrl: text("photo_url").notNull(), // Live photo of driver with license
  verified: boolean("verified").default(false),
  verifiedBy: text("verified_by"), // "ai" or "requester"
  verifiedAt: timestamp("verified_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Delivery history for tracking completed totes, earnings, and stats
export const deliveryHistory = pgTable("delivery_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverId: varchar("driver_id").notNull().references(() => driverProfiles.id),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  completedAt: timestamp("completed_at").defaultNow(),
  earnings: real("earnings").notNull(),
  miles: real("miles").notNull(), // Extra miles driven
  minutes: integer("minutes").notNull(), // Extra time spent
  rating: integer("rating"), // 1-5 star rating from requester
  cancelled: boolean("cancelled").default(false),
  cancellationReason: text("cancellation_reason"),
});

// Route type enum
export const routeTypeEnum = pgEnum("route_type", ["regular", "one_time_scheduled", "one_time_immediate"]);

export const driverRoutes = pgTable("driver_routes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverId: varchar("driver_id").notNull().references(() => driverProfiles.id),
  
  // Route type
  routeType: routeTypeEnum("route_type").notNull().default("regular"),
  
  // Vehicle (for one-time routes)
  vehicleId: varchar("vehicle_id").references(() => driverVehicles.id),
  
  // Locations
  startLocation: text("start_location").notNull(),
  startLat: real("start_lat").notNull(),
  startLng: real("start_lng").notNull(),
  endLocation: text("end_location").notNull(),
  endLat: real("end_lat").notNull(),
  endLng: real("end_lng").notNull(),
  
  // Departure timing (unified timestamp - use now() for immediate, future for scheduled)
  departureAt: timestamp("departure_at").notNull(),
  earliestDeparture: timestamp("earliest_departure"), // For flexible departure windows
  arrivalDeadline: timestamp("arrival_deadline"), // For "must arrive by X time"
  
  // Route options (JSONB array: [{id, label, distanceMeters, durationSeconds, polyline, waypointSummaries}])
  routeOptions: jsonb("route_options"),
  selectedRouteIndex: integer("selected_route_index"), // Which route selected, null = "open to all"
  
  // Return trip
  hasReturnTrip: boolean("has_return_trip").default(false),
  returnDepartureAt: timestamp("return_departure_at"),
  returnEarliestDeparture: timestamp("return_earliest_departure"),
  returnArrivalDeadline: timestamp("return_arrival_deadline"),
  returnRouteOptions: jsonb("return_route_options"),
  returnSelectedRouteIndex: integer("return_selected_route_index"),
  useDifferentReturnRoute: boolean("use_different_return_route").default(false),
  returnStartLocation: text("return_start_location"),
  returnStartLat: real("return_start_lat"),
  returnStartLng: real("return_start_lng"),
  returnEndLocation: text("return_end_location"),
  returnEndLat: real("return_end_lat"),
  returnEndLng: real("return_end_lng"),
  
  // Status
  isActive: boolean("is_active").default(true),
  completed: boolean("completed").default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Indexes for matching performance
  driverIdx: index("driver_routes_driver_idx").on(table.driverId),
  routeTypeIdx: index("driver_routes_type_idx").on(table.routeType),
  departureIdx: index("driver_routes_departure_idx").on(table.departureAt),
  returnDepartureIdx: index("driver_routes_return_departure_idx").on(table.returnDepartureAt),
}));

// Terms & Conditions acceptances - tracks when users accept T&C
export const termsAcceptances = pgTable("terms_acceptances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  termsVersion: text("terms_version").notNull().default("v1.0"),
  userType: text("user_type").notNull(), // "driver" or "requestor"
  context: text("context").notNull(), // "registration", "delivery_acceptance", "driver_acceptance"
  toteId: varchar("tote_id").references(() => totes.id), // Optional: links to specific tote
  ipAddress: text("ip_address"),
  acceptedAt: timestamp("accepted_at").notNull().defaultNow(),
});

// Photo uploads audit log - tracks all photo uploads with metadata
export const photoUploads = pgTable("photo_uploads", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),
  photoType: text("photo_type").notNull(), // profile, license_front, license_back, verification, item, delivery
  filePath: text("file_path").notNull(),
  context: text("context"), // registration, tote_acceptance, tote_pickup, tote_delivery
  toteId: varchar("tote_id").references(() => totes.id),
  ipAddress: text("ip_address"),
  metadata: jsonb("metadata"), // Additional info: device, browser, location, etc.
  uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
});

// Messages - in-app SMS-style messaging between driver and requester
export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  senderId: varchar("sender_id").notNull().references(() => users.id),
  recipientId: varchar("recipient_id").notNull().references(() => users.id),
  content: text("content").notNull(),
  read: boolean("read").default(false),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Ratings - 5-star rating system with attributes
export const ratings = pgTable("ratings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  raterId: varchar("rater_id").notNull().references(() => users.id), // Who gave the rating
  rateeId: varchar("ratee_id").notNull().references(() => users.id), // Who received the rating
  stars: integer("stars").notNull(), // 1-5
  positiveAttributes: text("positive_attributes").array(), // responsive, timely, friendly, etc.
  comment: text("comment"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Location updates - real-time GPS tracking while tote is in progress
export const locationUpdates = pgTable("location_updates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  driverId: varchar("driver_id").notNull().references(() => driverProfiles.id),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  accuracy: real("accuracy"), // GPS accuracy in meters
  heading: real("heading"), // Direction of travel in degrees
  speed: real("speed"), // Speed in mph
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Disputes - tracks disputes opened by requesters or drivers (AFTER tote acceptance)
export const disputes = pgTable("disputes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  reportedBy: varchar("reported_by").notNull().references(() => users.id), // User who opened the dispute
  reportedAgainst: varchar("reported_against").references(() => users.id), // User being reported (optional)
  reason: text("reason").notNull(), // User-entered dispute reason
  status: disputeStatusEnum("status").notNull().default("open"), // Legacy detailed status
  caseStatus: caseStatusEnum("case_status").notNull().default("unaddressed"), // Color-coded status (red/yellow/green)
  // Admin referee actions (keeping assignedToAdmin for backwards compatibility)
  assignedToAdmin: varchar("assigned_to_admin").references(() => users.id),
  adminNotes: text("admin_notes"), // Internal notes for admins/referees
  resolution: text("resolution"), // Final resolution description
  actionTaken: text("action_taken"), // refund, suspension, identifying_info_released, etc
  // At-fault tracking
  atFaultUserId: varchar("at_fault_user_id").references(() => users.id), // Who was determined at fault
  isIntentional: boolean("is_intentional").default(false), // Whether violation was purposeful/dishonest
  // Timestamps
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  closedAt: timestamp("closed_at"),
});

// Grievances - highest priority reports for harassment, inappropriate behavior (can be filed ANYTIME)
export const grievances = pgTable("grievances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toteId: varchar("tote_id").references(() => totes.id), // Optional - can file without active tote
  reportedBy: varchar("reported_by").notNull().references(() => users.id),
  reportedAgainst: varchar("reported_against").references(() => users.id),
  grievanceType: grievanceTypeEnum("grievance_type").notNull(),
  otherDescription: text("other_description"), // If type is "other"
  description: text("description").notNull(),
  caseStatus: caseStatusEnum("case_status").notNull().default("unaddressed"),
  // Admin actions (referee is synonymous with admin in the code)
  assignedToAdmin: varchar("assigned_to_admin").references(() => users.id),
  adminNotes: text("admin_notes"),
  resolution: text("resolution"),
  actionTaken: text("action_taken"),
  // At-fault tracking
  atFaultUserId: varchar("at_fault_user_id").references(() => users.id),
  isIntentional: boolean("is_intentional").default(true), // Grievances are generally intentional
  // Timestamps
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  closedAt: timestamp("closed_at"),
});

// Appeals - parties can appeal dispute/grievance decisions
export const appeals = pgTable("appeals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  disputeId: varchar("dispute_id").references(() => disputes.id),
  grievanceId: varchar("grievance_id").references(() => grievances.id),
  appealedBy: varchar("appealed_by").notNull().references(() => users.id),
  grounds: text("grounds").notNull(), // material_fact or new_evidence
  description: text("description").notNull(), // What they disagree with
  status: appealStatusEnum("status").notNull().default("pending"),
  // Admin review
  reviewedByReferee: varchar("reviewed_by_referee").references(() => users.id),
  reviewNotes: text("review_notes"),
  decision: text("decision"), // uphold, modify, or reverse
  // Timestamps
  createdAt: timestamp("created_at").notNull().defaultNow(),
  decidedAt: timestamp("decided_at"),
});

// Evidence attachments - photos, screenshots, documents for disputes/grievances
export const evidenceAttachments = pgTable("evidence_attachments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  disputeId: varchar("dispute_id").references(() => disputes.id),
  grievanceId: varchar("grievance_id").references(() => grievances.id),
  appealId: varchar("appeal_id").references(() => appeals.id),
  uploadedBy: varchar("uploaded_by").notNull().references(() => users.id),
  evidenceType: evidenceTypeEnum("evidence_type").notNull(),
  fileUrl: text("file_url").notNull(),
  fileName: text("file_name"),
  description: text("description"),
  uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
});

// Admin messages - referees can message parties during dispute resolution
export const adminMessages = pgTable("admin_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  disputeId: varchar("dispute_id").references(() => disputes.id),
  grievanceId: varchar("grievance_id").references(() => grievances.id),
  sentBy: varchar("sent_by").notNull().references(() => users.id), // Referee
  recipientId: varchar("recipient_id").notNull().references(() => users.id), // Party being contacted
  content: text("content").notNull(),
  isNotification: boolean("is_notification").default(false), // vs two-way communication
  read: boolean("read").default(false),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Verification Events - tracks all delivery verification actions
export const verificationEvents = pgTable("verification_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toteId: varchar("tote_id").notNull().references(() => totes.id),
  userId: varchar("user_id").notNull().references(() => users.id), // Who performed this verification
  eventType: verificationEventTypeEnum("event_type").notNull(),
  // Photo verification
  photoObjectKey: text("photo_object_key"), // GCS object key for verification photo
  photoUrl: text("photo_url"), // Signed URL for verification photo
  // GPS and timestamp data
  gpsLat: real("gps_lat"),
  gpsLng: real("gps_lng"),
  gpsAccuracy: real("gps_accuracy"), // meters
  photoTimestamp: timestamp("photo_timestamp"), // From EXIF data
  // Signature data (for person handoff/reception)
  signatureData: text("signature_data"), // Base64 encoded signature
  signatoryName: text("signatory_name"), // Name of person who signed
  signatoryRelation: text("signatory_relation"), // "recipient", "receptionist", "authorized_agent"
  // Device and EXIF metadata
  deviceInfo: jsonb("device_info"), // Device make/model, browser info
  exifMetadata: jsonb("exif_metadata"), // Full EXIF data from photo
  exifHash: text("exif_hash"), // Hash to prevent tampering
  // Verification status
  verified: boolean("verified").default(false), // Server validated EXIF/GPS match
  verificationNotes: text("verification_notes"), // Admin or system notes
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Driver presence - tracks driver availability status and heartbeat
export const driverPresence = pgTable("driver_presence", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverProfileId: varchar("driver_profile_id").notNull().unique().references(() => driverProfiles.id),
  status: driverStatusEnum("status").notNull().default("offline"),
  pickupRadiusMiles: integer("pickup_radius_miles").default(25), // How far driver willing to detour
  lastHeartbeatAt: timestamp("last_heartbeat_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Driver location snapshots - current GPS position for real-time tracking
export const driverLocationSnapshots = pgTable("driver_location_snapshots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverProfileId: varchar("driver_profile_id").notNull().unique().references(() => driverProfiles.id),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  accuracy: real("accuracy"), // GPS accuracy in meters
  heading: real("heading"), // Direction of travel in degrees (0-360)
  speed: real("speed"), // Speed in mph
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Driver filter preferences - stores customized filter order
export const driverFilterPreferences = pgTable("driver_filter_preferences", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  driverProfileId: varchar("driver_profile_id").notNull().unique().references(() => driverProfiles.id),
  // Filter priority order (array of filter keys like ["distance", "payment", "urgency", "package_size", "route_fit"])
  filterOrder: text("filter_order").array().notNull().default(sql`ARRAY['distance', 'urgency', 'payment', 'package_size', 'route_fit']`),
  // Distance filter settings
  maxDistance: integer("max_distance").default(50), // Max miles from current location/route
  // Payment filter settings
  minPayment: real("min_payment").default(10),
  // Package size filter settings
  acceptedPackageSizes: text("accepted_package_sizes").array().default(sql`ARRAY['sedan_friendly', 'suv_needed']`),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({ 
  id: true, 
  createdAt: true, 
  updatedAt: true,
  // Password auth fields are optional (nullable for OAuth users)
  passwordHash: true,
  emailVerified: true,
  lastLoginAt: true,
  passwordResetToken: true,
  passwordResetExpiresAt: true,
});
export const insertDriverProfileSchema = createInsertSchema(driverProfiles).omit({ id: true, rating: true, reviewCount: true, totesCompleted: true, licenseVerified: true, insuranceAcknowledgedAt: true });
export const insertDriverVehicleSchema = createInsertSchema(driverVehicles).omit({ id: true, createdAt: true });
export const updateDriverVehicleSchema = insertDriverVehicleSchema.omit({ driverProfileId: true }).partial(); // Exclude immutable fields
export const insertRequestorProfileSchema = createInsertSchema(requestorProfiles).omit({ id: true, createdAt: true });
export const insertToteSchema = createInsertSchema(totes).omit({ 
  id: true, 
  status: true, 
  driverId: true,
  vehicleId: true, // Added until driver accepts
  createdAt: true, 
  paymentStatus: true, 
  paymentHeldAt: true, 
  paymentReleasedAt: true, 
  autoReleaseAt: true,
  acceptedAt: true,
  pickedUpAt: true,
  deliveredAt: true,
  driverConfirmedAt: true,
  requesterConfirmedAt: true,
  // New fields have sensible defaults, not auto-generated
});
export const insertVerificationPhotoSchema = createInsertSchema(verificationPhotos).omit({ id: true, verified: true, verifiedAt: true, createdAt: true });
export const insertDeliveryHistorySchema = createInsertSchema(deliveryHistory).omit({ id: true, completedAt: true });
export const insertTermsAcceptanceSchema = createInsertSchema(termsAcceptances).omit({ id: true, acceptedAt: true });

// Admin update schemas - only allow specific fields for admin actions
export const adminToteUpdateSchema = z.object({
  status: z.enum(['open', 'posted', 'accepted', 'in_transit', 'delivered', 'cancelled']).optional(),
});

// Route option schema for JSONB validation
export const routeOptionSchema = z.object({
  id: z.string(),
  label: z.string(), // e.g., "Via Yerington and Hawthorne"
  distanceMeters: z.number(),
  durationSeconds: z.number(),
  polyline: z.string().optional(), // Encoded polyline for map display
  waypointSummaries: z.array(z.string()), // e.g., ["Yerington, NV", "Hawthorne, NV"]
});

export const adminDisputeUpdateSchema = z.object({
  status: z.enum(['open', 'investigating', 'resolved_requester_favor', 'resolved_driver_favor', 'closed_no_action']).optional(),
  assignedToAdmin: z.string().optional(),
  adminNotes: z.string().optional(),
  resolution: z.string().optional(),
});
export const insertDriverRouteSchema = createInsertSchema(driverRoutes).omit({ id: true, createdAt: true, completed: true }).extend({
  routeOptions: z.array(routeOptionSchema).optional(),
  returnRouteOptions: z.array(routeOptionSchema).optional(),
});
export const insertPhotoUploadSchema = createInsertSchema(photoUploads).omit({ id: true, uploadedAt: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true, read: true, readAt: true });
export const insertRatingSchema = createInsertSchema(ratings).omit({ id: true, createdAt: true });
export const insertLocationUpdateSchema = createInsertSchema(locationUpdates).omit({ id: true, createdAt: true });
export const insertDisputeSchema = createInsertSchema(disputes).omit({ id: true, createdAt: true, resolvedAt: true, closedAt: true, caseStatus: true, assignedToAdmin: true, adminNotes: true, resolution: true, actionTaken: true, atFaultUserId: true, isIntentional: true });
export const insertGrievanceSchema = createInsertSchema(grievances).omit({ id: true, createdAt: true, resolvedAt: true, closedAt: true, caseStatus: true, assignedToAdmin: true, adminNotes: true, resolution: true, actionTaken: true, atFaultUserId: true });
export const insertAppealSchema = createInsertSchema(appeals).omit({ id: true, createdAt: true, decidedAt: true, status: true, reviewedByReferee: true, reviewNotes: true, decision: true });
export const insertEvidenceAttachmentSchema = createInsertSchema(evidenceAttachments).omit({ id: true, uploadedAt: true });
export const insertAdminMessageSchema = createInsertSchema(adminMessages).omit({ id: true, createdAt: true, read: true, readAt: true });
export const insertVerificationEventSchema = createInsertSchema(verificationEvents).omit({ id: true, createdAt: true, verified: true });
export const insertDriverPresenceSchema = createInsertSchema(driverPresence).omit({ id: true, createdAt: true, updatedAt: true, lastHeartbeatAt: true });
export const updateDriverPresenceSchema = insertDriverPresenceSchema.omit({ driverProfileId: true }).partial();
export const insertDriverLocationSnapshotSchema = createInsertSchema(driverLocationSnapshots).omit({ id: true, updatedAt: true });
export const updateDriverLocationSnapshotSchema = insertDriverLocationSnapshotSchema.omit({ driverProfileId: true }).partial();

// Email/password signup schema - extends base schema with required password
export const emailPasswordSignupSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(8, "Password must be at least 8 characters")
    .regex(/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/, 
      "Password must include at least one letter and one number"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
});

// Email/password login schema  
export const emailPasswordLoginSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(1, "Password is required"),
});

// Upsert user type for Replit Auth
export const upsertUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  profileImageUrl: z.string().nullable(),
});

export type RouteOption = z.infer<typeof routeOptionSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type UpsertUser = z.infer<typeof upsertUserSchema>;
export type User = typeof users.$inferSelect;
export type DriverProfile = typeof driverProfiles.$inferSelect;
export type DriverVehicle = typeof driverVehicles.$inferSelect;
export type RequestorProfile = typeof requestorProfiles.$inferSelect;
export type Tote = typeof totes.$inferSelect;
export type DriverRoute = typeof driverRoutes.$inferSelect;
export type InsertDriverRoute = z.infer<typeof insertDriverRouteSchema>;
export type VerificationPhoto = typeof verificationPhotos.$inferSelect;
export type DeliveryHistory = typeof deliveryHistory.$inferSelect;
export type TermsAcceptance = typeof termsAcceptances.$inferSelect;
export type PhotoUpload = typeof photoUploads.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Rating = typeof ratings.$inferSelect;
export type LocationUpdate = typeof locationUpdates.$inferSelect;
export type Dispute = typeof disputes.$inferSelect;
export type Grievance = typeof grievances.$inferSelect;
export type Appeal = typeof appeals.$inferSelect;
export type EvidenceAttachment = typeof evidenceAttachments.$inferSelect;
export type AdminMessage = typeof adminMessages.$inferSelect;
export type VerificationEvent = typeof verificationEvents.$inferSelect;
export type InsertDriverVehicle = z.infer<typeof insertDriverVehicleSchema>;
export type UpdateDriverVehicle = z.infer<typeof updateDriverVehicleSchema>;
export type InsertTote = z.infer<typeof insertToteSchema>;
export type InsertTermsAcceptance = z.infer<typeof insertTermsAcceptanceSchema>;
export type InsertPhotoUpload = z.infer<typeof insertPhotoUploadSchema>;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type InsertRating = z.infer<typeof insertRatingSchema>;
export type InsertLocationUpdate = z.infer<typeof insertLocationUpdateSchema>;
export type InsertDispute = z.infer<typeof insertDisputeSchema>;
export type InsertGrievance = z.infer<typeof insertGrievanceSchema>;
export type InsertAppeal = z.infer<typeof insertAppealSchema>;
export type InsertEvidenceAttachment = z.infer<typeof insertEvidenceAttachmentSchema>;
export type InsertAdminMessage = z.infer<typeof insertAdminMessageSchema>;
export type InsertVerificationEvent = z.infer<typeof insertVerificationEventSchema>;
export type DriverPresence = typeof driverPresence.$inferSelect;
export type DriverLocationSnapshot = typeof driverLocationSnapshots.$inferSelect;
export type InsertDriverPresence = z.infer<typeof insertDriverPresenceSchema>;
export type UpdateDriverPresence = z.infer<typeof updateDriverPresenceSchema>;
export type InsertDriverLocationSnapshot = z.infer<typeof insertDriverLocationSnapshotSchema>;
export type UpdateDriverLocationSnapshot = z.infer<typeof updateDriverLocationSnapshotSchema>;

// Public driver pin for map visualization (privacy-filtered)
export type PublicDriverPin = {
  driverProfileId: string;
  status: string;
  pickupRadiusMiles: number | null; // Nullable - use default if null
  latitude: number; // Privacy-jittered
  longitude: number; // Privacy-jittered
  accuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  lastHeartbeatAt: Date;
  firstName?: string | null; // Driver's first name (for authenticated drivers)
  vehicleType?: string | null; // Primary vehicle type
};

// Real-time tracking constants
export const DRIVER_HEARTBEAT_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
export const LOCATION_PRIVACY_JITTER_DEGREES = 0.01; // ~1km obfuscation

// Location search types (for Nominatim/geocoding)
export const locationSearchResultSchema = z.object({
  placeId: z.string(),
  displayName: z.string(),
  formattedAddress: z.string(),
  lat: z.number(),
  lng: z.number(),
  type: z.string().optional(), // e.g., "restaurant", "business", "address"
  category: z.string().optional(), // e.g., "amenity", "building", "highway"
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
});

export type LocationSearchResult = z.infer<typeof locationSearchResultSchema>;

export const locationSearchRequestSchema = z.object({
  query: z.string().min(1),
  boundingBox: z.object({
    minLat: z.number(),
    maxLat: z.number(),
    minLng: z.number(),
    maxLng: z.number(),
  }).optional(), // Nevada bounding box for prioritization
  limit: z.number().min(1).max(20).default(10),
});

export type LocationSearchRequest = z.infer<typeof locationSearchRequestSchema>;

// Legacy type exports for backwards compatibility
export type DeliveryRequest = Tote;
export const deliveryRequests = totes;
export const insertDeliveryRequestSchema = insertToteSchema;



// Beta feedback from testers
export const feedback = pgTable("feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),
  email: text("email"),
  kind: text("kind").notNull().default("general"), // bug, idea, general
  message: text("message").notNull(),
  pageUrl: text("page_url"),
  userAgent: text("user_agent"),
  status: text("status").notNull().default("new"), // new, reviewed
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertFeedbackSchema = z.object({
  kind: z.enum(["bug", "idea", "general"]).default("general"),
  message: z.string().trim().min(3, "Please write a little more").max(4000),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  pageUrl: z.string().max(500).optional(),
});
export type Feedback = typeof feedback.$inferSelect;
