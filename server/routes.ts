import type { Express } from "express";
import { createServer, type Server } from "http";
import WebSocket from "ws";
import bcrypt from "bcrypt";
import { storage } from "./storage";
import { setupAuth, isAuthenticated, isAdmin, getSession } from "./auth";
import { setupDriverPresenceWs } from "./driverPresenceWebSocket";
import { insertDriverProfileSchema, insertDriverVehicleSchema, insertDeliveryRequestSchema, insertDriverRouteSchema, insertTermsAcceptanceSchema, insertDisputeSchema, adminToteUpdateSchema, adminDisputeUpdateSchema, updateDriverPresenceSchema, insertDriverLocationSnapshotSchema, insertMessageSchema, insertGrievanceSchema, insertAppealSchema, insertEvidenceAttachmentSchema, insertAdminMessageSchema, locationSearchRequestSchema } from "@shared/schema";
import multer from "multer";
import { saveUpload, getMeta, setMeta, idFromUrl, readFileBuffer, filePath, ALLOWED_MIME, MAX_UPLOAD_BYTES, URL_PREFIX } from "./fileStorage";
import { db } from "./db";
import { verificationEvents, users, deliveryHistory, totes as totesTable, feedback as feedbackTable, insertFeedbackSchema } from "@shared/schema";
import { eq, desc, and, inArray, getTableColumns, isNull, sql } from "drizzle-orm";
import exifr from "exifr";
import { checkRateLimit, recordFailedAttempt, clearAttempts } from "./authRateLimiter";
import { searchLocations, geocodeAddress } from "./locationSearchService";
import { seedNevadaTestData } from "./nevadaTestData";
import { runSimulation, clearSimulation, simulationStatus } from "./simulation";
import { matchDriversForTote, matchRequestsForDriver, allMatches, miles, suggestedPrice } from "./matching";
import { registerAvatarRoute } from "./avatars";
import { driverPublicProfile, customerPublicProfile, routesMap, listNevadaTowns } from "./profiles";
import { lookupNevadaTown } from "./nevadaTowns";
import { calculateRoute } from "./utils/mapbox";
import { validateAndNormalizeCoordinates } from "./utils/coordinates";
import { z } from "zod";
import { timingSafeEqual, createHash } from "crypto";

function safeEqual(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

// Password validation constants
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
// Requires: at least 1 lowercase, 1 uppercase, 1 number, 1 special char, min 8 chars
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Bcrypt cost factor for password hashing (higher = more secure but slower)
const BCRYPT_ROUNDS = 12;

// Haversine formula to calculate distance between two coordinates in miles
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3959; // Earth's radius in miles
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Calculate obfuscated preview coordinates within a privacy radius
// Returns a random point within the specified radius from the exact location
function calculateObfuscatedCoordinates(
  exactLat: number,
  exactLng: number,
  radiusMiles: number
): { previewLat: number; previewLng: number } {
  // Convert miles to degrees (approximate)
  // 1 mile ≈ 0.0145 degrees latitude
  // Longitude varies by latitude, but we'll use a simplification
  const radiusDegrees = radiusMiles * 0.0145;
  
  // Generate random angle and distance within radius
  const angle = Math.random() * 2 * Math.PI;
  const distance = Math.random() * radiusDegrees;
  
  // Calculate offset
  const latOffset = distance * Math.cos(angle);
  const lngOffset = distance * Math.sin(angle) / Math.cos(exactLat * Math.PI / 180);
  
  return {
    previewLat: Number((exactLat + latOffset).toFixed(6)),
    previewLng: Number((exactLng + lngOffset).toFixed(6))
  };
}

// Apply location privacy filtering to a tote based on user role and acceptance status
// Returns modified tote object with appropriate location fields visible
async function applyLocationPrivacy(
  tote: any,
  requestingUserId: string | null,
  isAdminUser: boolean = false
): Promise<any> {
  // Admin sees everything
  if (isAdminUser) {
    return tote;
  }
  
  // Requester (tote creator) sees everything
  if (requestingUserId && tote.requesterId === requestingUserId) {
    return tote;
  }
  
  // Driver who has accepted sees exact address
  if (requestingUserId && tote.driverId === requestingUserId && tote.status !== 'open') {
    return tote;
  }
  
  // All other users (including drivers who haven't accepted) see obfuscated preview
  // Use existing preview coordinates or generate and persist new ones
  let previewLat = tote.dropoffPreviewLat;
  let previewLng = tote.dropoffPreviewLng;
  
  if (!previewLat || !previewLng) {
    const obfuscated = calculateObfuscatedCoordinates(
      tote.dropoffLat,
      tote.dropoffLng,
      tote.dropoffPrivacyRadiusMiles || 3.0
    );
    previewLat = obfuscated.previewLat;
    previewLng = obfuscated.previewLng;
    
    // Persist the preview coordinates for consistency across requests
    await storage.updateDeliveryRequest(tote.id, {
      dropoffPreviewLat: previewLat,
      dropoffPreviewLng: previewLng
    });
  }
  
  // Extract just the city/town name for privacy (e.g., "Reno, NV" from full address)
  const generalLocation = tote.dropoffCity || 'General area';
  
  // Return tote with obfuscated location and ALL sensitive fields hidden
  return {
    ...tote,
    // Replace exact coordinates with preview
    dropoffLat: previewLat,
    dropoffLng: previewLng,
    // Show only general location (city/town) like Facebook Marketplace
    dropoffLocation: generalLocation,
    dropoffAddress: null,
    dropoffExactAddress: null,
    // Hide delivery method details
    deliveryRecipientName: null,
    deliveryRecipientRelation: null,
    deliveryBusinessName: null,
    // Hide contact information
    deliveryContactName: null,
    deliveryContactPhone: null,
    // Hide instructions
    deliveryInstructions: null,
    // Mark that this is obfuscated data
    locationObfuscated: true,
    privacyRadiusMiles: tote.dropoffPrivacyRadiusMiles || 3.0
  };
}

// Calculate if a point is within a certain distance from a route
// For simplicity, considers a pickup "near" if it's roughly along the general route corridor
function isNearRoute(
  pointLat: number,
  pointLon: number,
  routeStartLat: number,
  routeStartLon: number,
  routeEndLat: number,
  routeEndLon: number,
  maxDistance: number,
  dropoffLat?: number,
  dropoffLng?: number
): { isNear: boolean; distance: number; behindYou: boolean; detourMiles?: number; detourMinutes?: number; type?: string } {
  const distanceToStart = calculateDistance(routeStartLat, routeStartLon, pointLat, pointLon);
  const distanceToEnd = calculateDistance(routeEndLat, routeEndLon, pointLat, pointLon);
  const routeLength = calculateDistance(routeStartLat, routeStartLon, routeEndLat, routeEndLon);

  // Check if point forms a reasonable triangle with start and end points
  // If sum of distances is much larger than route length, point is way off the path
  const sumDistances = distanceToStart + distanceToEnd;
  const pathDeviation = sumDistances - routeLength;
  
  // Consider pickup "near route" if:
  // 1. It's within maxDistance of either endpoint, OR
  // 2. The path deviation is reasonable (within a corridor) OR
  // 3. Either distance to start or end is within the notification radius
  const nearEndpoint = distanceToStart <= maxDistance || distanceToEnd <= maxDistance;
  const alongPath = pathDeviation <= Math.max(routeLength * 0.5, 100); // Allow up to 50% detour or 100 miles
  
  const isNear = nearEndpoint || alongPath;
  
  // Log for debugging
  console.log(`[Route Match] Pickup: (${pointLat}, ${pointLon}), Route: (${routeStartLat}, ${routeStartLon}) → (${routeEndLat}, ${routeEndLon})`);
  console.log(`[Route Match] distToStart=${distanceToStart.toFixed(1)}, distToEnd=${distanceToEnd.toFixed(1)}, routeLength=${routeLength.toFixed(1)}, pathDev=${pathDeviation.toFixed(1)}`);
  console.log(`[Route Match] nearEndpoint=${nearEndpoint}, alongPath=${alongPath}, isNear=${isNear}, maxDist=${maxDistance}`);
  
  // Determine if behind (closer to start) or ahead (closer to end)
  const behindYou = distanceToStart < distanceToEnd;
  
  // Display the minimum distance for clarity
  const displayDistance = Math.min(distanceToStart, distanceToEnd);

  // Calculate detour if dropoff coordinates provided
  let detourMiles: number | undefined;
  let detourMinutes: number | undefined;
  let type: string | undefined;

  if (dropoffLat !== undefined && dropoffLng !== undefined) {
    // Calculate distance: start → pickup → dropoff → end
    const pickupToDropoff = calculateDistance(pointLat, pointLon, dropoffLat, dropoffLng);
    const dropoffToEnd = calculateDistance(dropoffLat, dropoffLng, routeEndLat, routeEndLon);
    
    const routeWithDetour = distanceToStart + pickupToDropoff + dropoffToEnd;
    detourMiles = Math.round(routeWithDetour - routeLength);
    
    // Estimate detour time (assuming average speed of 60 mph)
    detourMinutes = Math.round((detourMiles / 60) * 60);
    
    // Classify detour type based on extra miles
    if (detourMiles <= 5) {
      type = "on-route";
    } else if (detourMiles <= 20) {
      type = "slight-detour";
    } else {
      type = "major-detour";
    }
  }

  return {
    isNear,
    distance: Math.round(displayDistance),
    behindYou,
    detourMiles,
    detourMinutes,
    type
  };
}

/**
 * Drivers describe routes as text ("Tonopah to Ely"). Matching needs coordinates, so geocode each
 * route and keep the driver's "regular" rows in driver_routes in step with profile.regularRoutes.
 */
async function syncRegularRoutes(profileId: string, routeTexts: string[] | null | undefined) {
  const existing = await storage.getActiveDriverRoutes(profileId);
  const regular = existing.filter((r: any) => r.routeType === "regular");
  const wanted = (routeTexts || []).map((t) => String(t).trim()).filter(Boolean);
  const keyOf = (start: string, end: string) => `${start} to ${end}`.toLowerCase();
  const have = new Map(regular.map((r: any) => [keyOf(r.startLocation, r.endLocation), r]));
  const keep = new Set<string>();
  for (const text of wanted) {
    const parts = text.split(/\s+to\s+|\s*(?:→|->|–|—)\s*/i).map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const [start, end] = [parts[0], parts[parts.length - 1]];
    const key = keyOf(start, end);
    keep.add(key);
    if (have.has(key)) continue;
    const [a, b] = await Promise.all([geocodeAddress(start, null), geocodeAddress(end, null)]);
    if (!a || !b) continue;
    await storage.createDriverRoute({
      driverId: profileId,
      routeType: "regular",
      startLocation: start,
      startLat: a.lat,
      startLng: a.lng,
      endLocation: end,
      endLat: b.lat,
      endLng: b.lng,
      departureAt: new Date(),
      isActive: true,
    } as any);
  }
  for (const [key, r] of Array.from(have.entries())) {
    if (!keep.has(key)) await storage.updateDriverRoute((r as any).id, { isActive: false });
  }
}

// ---- Authorization helpers ----
async function isAdminRequest(req: any): Promise<boolean> {
  if (req.session?.isAdminAuthenticated) return true;
  const uid = req.session?.userId;
  if (!uid) return false;
  const u = await storage.getUser(uid);
  return Boolean(u?.isAdmin);
}

/** Returns the driver profile if the signed-in user owns it (or is an admin), otherwise sends 401/403/404 and returns null. */
async function requireOwnDriverProfile(req: any, res: any, profileId: string) {
  const uid = req.session?.userId;
  if (!uid && !req.session?.isAdminAuthenticated) {
    res.status(401).json({ error: "Please sign in" });
    return null;
  }
  const profile = await storage.getDriverProfileById(profileId);
  if (!profile) {
    res.status(404).json({ error: "Driver profile not found" });
    return null;
  }
  if (profile.userId !== uid && !(await isAdminRequest(req))) {
    res.status(403).json({ error: "You can only change your own driver profile" });
    return null;
  }
  return profile;
}

async function isToteParticipant(req: any, tote: { requesterId: string | null; driverId: string | null }) {
  const uid = req.session?.userId;
  if (await isAdminRequest(req)) return true;
  if (!uid) return false;
  if (tote.requesterId && tote.requesterId === uid) return true;
  if (tote.driverId) {
    const dp = await storage.getDriverProfileById(tote.driverId);
    if (dp?.userId === uid) return true;
  }
  return false;
}

/** Fill display fields for the admin views (combined locations, signed-in requester's name/email). */
async function withAdminDisplay(t: any) {
  const out = { ...t };
  if (!out.pickupLocation && (out.pickupAddress || out.pickupCity)) out.pickupLocation = [out.pickupAddress, out.pickupCity].filter(Boolean).join(", ");
  if (!out.dropoffLocation && (out.dropoffAddress || out.dropoffCity)) out.dropoffLocation = [out.dropoffAddress, out.dropoffCity].filter(Boolean).join(", ");
  if (out.requesterId && (!out.requesterName || !out.requesterEmail)) {
    const u = await storage.getUser(out.requesterId);
    if (u) {
      out.requesterName = out.requesterName || [u.firstName, u.lastName].filter(Boolean).join(" ");
      out.requesterEmail = out.requesterEmail || u.email;
    }
  }
  return out;
}

function publicUser(u: any) {
  if (!u) return u;
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName ? `${String(u.lastName).charAt(0)}.` : null,
    profileImageUrl: u.profileImageUrl ?? null,
    isDriver: u.isDriver,
    createdAt: u.createdAt,
  };
}

function safeUser(u: any) {
  if (!u) return u;
  const { passwordHash, ...rest } = u;
  return rest;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(safeUser(user));
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Driver Profile routes
  app.post("/api/driver/profile", isAuthenticated, async (req: any, res) => {
    try {
      const profile = insertDriverProfileSchema.parse({ ...req.body, userId: req.session.userId });
      const newProfile = await storage.createDriverProfile(profile);
      res.json(newProfile);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Driver onboarding (atomic profile + vehicles creation)
  app.post("/api/driver/onboarding", isAuthenticated, async (req: any, res) => {
    try {
      const { profile, vehicles } = req.body;
      const existing = await storage.getDriverProfile(req.session.userId);
      if (existing) {
        return res.status(409).json({ error: "You already have a driver profile" });
      }
      
      // Validate profile data (always tied to the signed-in user)
      const validatedProfile = insertDriverProfileSchema.parse({ ...profile, userId: req.session.userId });
      
      // Validate vehicles array
      if (!Array.isArray(vehicles) || vehicles.length === 0) {
        return res.status(400).json({ error: "At least one vehicle is required" });
      }
      
      const validatedVehicles = vehicles.map((v: any) => insertDriverVehicleSchema.omit({ driverProfileId: true }).parse(v));
      
      // Create profile + vehicles atomically
      const result = await storage.createDriverOnboarding(validatedProfile, validatedVehicles);
      if (Array.isArray(result.profile.regularRoutes) && result.profile.regularRoutes.length) {
        syncRegularRoutes(result.profile.id, result.profile.regularRoutes).catch((e) => console.error("Route sync failed:", e));
      }
      
      res.json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/driver/profile/:userId", async (req, res) => {
    const profile = await storage.getDriverProfile(req.params.userId);
    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }
    res.json(profile);
  });

  app.patch("/api/driver/profile/:id", async (req: any, res) => {
    if (!(await requireOwnDriverProfile(req, res, req.params.id))) return;
    const { id: _id, userId: _u, rating: _r, totalDeliveries: _t, createdAt: _c, ...changes } = req.body || {};
    const updated = await storage.updateDriverProfile(req.params.id, changes);
    if (updated && Array.isArray(changes.regularRoutes)) {
      syncRegularRoutes(updated.id, changes.regularRoutes).catch((e) => console.error("Route sync failed:", e));
    }
    if (!updated) {
      return res.status(404).json({ error: "Profile not found" });
    }
    res.json(updated);
  });

  // Driver Vehicle routes
  app.get("/api/driver/:profileId/vehicles", async (req, res) => {
    try {
      const vehicles = await storage.getDriverVehicles(req.params.profileId);
      res.json(vehicles);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/driver/:profileId/vehicles", async (req: any, res) => {
    try {
      if (!(await requireOwnDriverProfile(req, res, req.params.profileId))) return;
      const vehicleData = insertDriverVehicleSchema.parse({
        ...req.body,
        driverProfileId: req.params.profileId,
      });
      const newVehicle = await storage.createDriverVehicle(vehicleData);
      res.json(newVehicle);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/driver/vehicles/:vehicleId", async (req: any, res) => {
    try {
      const ownedVehicle = await storage.getDriverVehicle(req.params.vehicleId);
      if (!ownedVehicle) return res.status(404).json({ error: "Vehicle not found" });
      if (!(await requireOwnDriverProfile(req, res, ownedVehicle.driverProfileId))) return;
      const updated = await storage.updateDriverVehicle(req.params.vehicleId, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Vehicle not found" });
      }
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.delete("/api/driver/vehicles/:vehicleId", async (req: any, res) => {
    try {
      const ownedVehicle = await storage.getDriverVehicle(req.params.vehicleId);
      if (!ownedVehicle) return res.status(404).json({ error: "Vehicle not found" });
      if (!(await requireOwnDriverProfile(req, res, ownedVehicle.driverProfileId))) return;
      const deleted = await storage.deleteDriverVehicle(req.params.vehicleId);
      if (!deleted) {
        return res.status(404).json({ error: "Vehicle not found" });
      }
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/driver/vehicles/:vehicleId/set-primary", async (req: any, res) => {
    try {
      // Get vehicle to find its driverProfileId
      const vehicle = await storage.getDriverVehicle(req.params.vehicleId);
      if (!vehicle) {
        return res.status(404).json({ error: "Vehicle not found" });
      }
      if (!(await requireOwnDriverProfile(req, res, vehicle.driverProfileId))) return;
      await storage.setPrimaryVehicle(vehicle.driverProfileId, req.params.vehicleId);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // Photo uploads (multipart/form-data, field "file"). Item photos are public; verification
  // and evidence photos are private to tote participants and admins.
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    fileFilter: (_req, file, cb) => cb(null, ALLOWED_MIME.has(file.mimetype)),
  });
  const handleUpload = (visibility: "public" | "private") => (req: any, res: any) => {
    upload.single("file")(req, res, async (err: any) => {
      if (err) {
        const msg = err.code === "LIMIT_FILE_SIZE" ? "Photo is too large (10 MB max)" : "Upload failed";
        return res.status(400).json({ error: msg });
      }
      if (!req.file) return res.status(400).json({ error: "Please choose a JPG, PNG, WEBP or HEIC image" });
      try {
        const meta = await saveUpload(req.file.buffer, req.file.mimetype, req.session?.userId || null, visibility);
        res.json({ url: URL_PREFIX + meta.id, id: meta.id });
      } catch (e: any) {
        console.error("Upload error:", e);
        res.status(500).json({ error: "Failed to save photo" });
      }
    });
  };
  app.post("/api/photos/upload", handleUpload("public"));
  app.post("/api/uploads/private", isAuthenticated, handleUpload("private"));

  // Delivery Request routes
  app.post("/api/delivery/request", async (req: any, res) => {
    try {
      // Signed-in requesters are linked by session; guests may post with contact details only.
      const request = insertDeliveryRequestSchema.parse({ ...req.body, requesterId: req.session?.userId || null });

      // Fill in missing coordinates from the typed address so every tote can be shown on the map.
      if (request.pickupLat == null || request.pickupLng == null) {
        const g = await geocodeAddress(request.pickupAddress, request.pickupCity);
        if (g) { request.pickupLat = g.lat; request.pickupLng = g.lng; }
      }
      if (request.dropoffLat == null || request.dropoffLng == null) {
        const g = await geocodeAddress(request.dropoffExactAddress || request.dropoffAddress, request.dropoffCity);
        if (g) { request.dropoffLat = g.lat; request.dropoffLng = g.lng; }
      }
      
      // Auto-generate legacy combined location fields from split fields for backward compatibility
      const requestWithLegacyFields = {
        ...request,
        pickupLocation: `${request.pickupAddress}, ${request.pickupCity}`,
        dropoffLocation: `${request.dropoffAddress}, ${request.dropoffCity}`,
      };
      
      const newRequest = await storage.createDeliveryRequest(requestWithLegacyFields);
      res.json(newRequest);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/delivery/requests/open", async (req: any, res) => {
    const requests = await storage.getOpenDeliveryRequests();
    const userId = req.user?.claims?.sub || null;
    
    // Apply location privacy to each request
    const filteredRequests = await Promise.all(
      requests.map(request => applyLocationPrivacy(request, userId, false))
    );
    
    res.json(filteredRequests);
  });

  app.get("/api/delivery/requests", async (req: any, res) => {
    const requests = await storage.getOpenDeliveryRequests();
    const userId = req.user?.claims?.sub || null;
    
    // Apply location privacy to each request
    const filteredRequests = await Promise.all(
      requests.map(request => applyLocationPrivacy(request, userId, false))
    );
    
    res.json(filteredRequests);
  });

  app.patch("/api/delivery/request/:id", async (req: any, res) => {
    const existing = await storage.getDeliveryRequest(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Request not found" });
    }
    if (!(await isToteParticipant(req, existing))) {
      return res.status(req.session?.userId ? 403 : 401).json({ error: "Only the requester, the assigned driver or an admin can change this tote" });
    }
    // Auto-generate legacy combined location fields if split fields are being updated
    const { id: _id, requesterId: _rq, driverId: _dr, createdAt: _ca, ...updateData } = req.body || {};
    // JSON sends dates as strings; timestamp columns need Date objects. Drop unknown keys.
    const toteColumns = getTableColumns(totesTable) as Record<string, any>;
    for (const key of Object.keys(updateData)) {
      const col = toteColumns[key];
      if (!col) { delete updateData[key]; continue; }
      if (col.columnType === "PgTimestamp" && typeof updateData[key] === "string") {
        const d = new Date(updateData[key]);
        if (isNaN(d.getTime())) delete updateData[key]; else updateData[key] = d;
      }
    }
    // Only admins may change payment/settlement fields directly, or move a tote to any status.
    const adminActor = await isAdminRequest(req);
    if (!adminActor) {
      for (const k of ["paymentStatus", "paymentHeldAt", "paymentReleasedAt", "autoReleaseAt"]) delete updateData[k];
      if (updateData.status && updateData.status !== existing.status) {
        const uid = req.session?.userId;
        const isRequester = existing.requesterId === uid;
        const from = existing.status || "open";
        const to = updateData.status;
        const requesterMoves: Record<string, string[]> = { open: ["cancelled"], posted: ["cancelled"], delivered: ["confirmed"] };
        const driverMoves: Record<string, string[]> = { accepted: ["picked_up", "in_transit", "delivered"], picked_up: ["in_transit", "delivered"], in_transit: ["delivered"] };
        const allowed = (isRequester ? requesterMoves[from] || [] : []).concat(!isRequester ? driverMoves[from] || [] : []);
        if (!allowed.includes(to)) {
          return res.status(400).json({ error: `A tote can't go from "${from}" to "${to}"` });
        }
        if (to === "confirmed") updateData.requesterConfirmedAt = new Date();
        if (to === "picked_up") updateData.pickedUpAt = new Date();
        if (to === "delivered") updateData.deliveredAt = new Date();
      }
      // Details can only be edited while the tote is still open (status changes are handled above).
      const detailKeys = Object.keys(updateData).filter((k) => !["status", "requesterConfirmedAt", "pickedUpAt", "deliveredAt", "driverVerifiedAt"].includes(k));
      if (detailKeys.length && !["open", "posted"].includes(existing.status || "open")) {
        for (const k of detailKeys) delete updateData[k];
      }
    }
    if (updateData.pickupAddress && updateData.pickupCity) {
      updateData.pickupLocation = `${updateData.pickupAddress}, ${updateData.pickupCity}`;
    }
    if (updateData.dropoffAddress && updateData.dropoffCity) {
      updateData.dropoffLocation = `${updateData.dropoffAddress}, ${updateData.dropoffCity}`;
    }
    
    const updated = await storage.updateDeliveryRequest(req.params.id, updateData);
    if (!updated) {
      return res.status(404).json({ error: "Request not found" });
    }
    if (updateData.status === "delivered" && existing.status !== "delivered" && updated.driverId) {
      const miles =
        updated.pickupLat != null && updated.pickupLng != null && updated.dropoffLat != null && updated.dropoffLng != null
          ? calculateDistance(updated.pickupLat, updated.pickupLng, updated.dropoffLat, updated.dropoffLng)
          : 0;
      await db.insert(deliveryHistory).values({
        driverId: updated.driverId,
        toteId: updated.id,
        earnings: Number(updated.paymentAmount) || 0,
        miles: Math.round(miles * 10) / 10,
        minutes: Math.round((miles / 50) * 60),
      }).catch((e) => console.error("History insert failed:", e));
    }
    res.json(updated);
  });

  // Driver Route routes
  app.post("/api/driver/route", async (req: any, res) => {
    try {
      const route = insertDriverRouteSchema.parse(req.body);
      if (!(await requireOwnDriverProfile(req, res, route.driverId))) return;
      const newRoute = await storage.createDriverRoute(route);
      res.json(newRoute);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // RESTful route for creating routes for a specific driver
  app.post("/api/driver/:userId/routes", async (req: any, res) => {
    try {
      if (!(await requireOwnDriverProfile(req, res, req.params.userId))) return;
      const route = insertDriverRouteSchema.parse({ ...req.body, driverId: req.params.userId });
      const newRoute = await storage.createDriverRoute(route);
      res.json(newRoute);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/driver/routes/:driverId", async (req, res) => {
    const routes = await storage.getActiveDriverRoutes(req.params.driverId);
    res.json(routes);
  });

  app.get("/api/driver/:userId/routes", async (req, res) => {
    const routes = await storage.getActiveDriverRoutes(req.params.userId);
    res.json(routes);
  });

  // Get nearby pickups for a driver based on their route and notification radius
  app.get("/api/driver/:driverId/nearby-pickups", async (req, res) => {
    const driverId = req.params.driverId;
    
    // Get driver profile to check notification radius
    const profile = (await storage.getDriverProfileById(driverId)) || (await storage.getDriverProfile(driverId));
    if (!profile) {
      return res.status(404).json({ error: "Driver profile not found" });
    }

    // Get active routes for the driver
    const routes = await storage.getActiveDriverRoutes(profile.id);
    if (routes.length === 0) {
      return res.json([]);
    }

    // Use the first active route
    const activeRoute = routes[0];
    const openRequests = await storage.getOpenDeliveryRequests();

    // Filter requests within notification radius and apply privacy
    const nearbyPickupsPromises = openRequests
      .map(async (request) => {
        // Skip requests with missing pickup coordinates
        if (!request.pickupLat || !request.pickupLng) return null;
        
        const routeCheck = isNearRoute(
          request.pickupLat,
          request.pickupLng,
          activeRoute.startLat,
          activeRoute.startLng,
          activeRoute.endLat,
          activeRoute.endLng,
          profile.notificationRadius || 50,
          request.dropoffLat ?? undefined,
          request.dropoffLng ?? undefined
        );

        if (!routeCheck.isNear) return null;

        // Apply location privacy to the request (async)
        const filteredRequest = await applyLocationPrivacy(request, driverId, false);

        return {
          ...filteredRequest,
          distanceFromRoute: routeCheck.distance,
          behindYou: routeCheck.behindYou,
          detourMiles: routeCheck.detourMiles,
          detourMinutes: routeCheck.detourMinutes,
          detourType: routeCheck.type,
          routeStart: `${activeRoute.startLocation}`,
          routeEnd: `${activeRoute.endLocation}`
        };
      });

    const nearbyPickupsWithNulls = await Promise.all(nearbyPickupsPromises);
    const nearbyPickups = nearbyPickupsWithNulls
      .filter((pickup) => pickup !== null)
      .sort((a, b) => (a?.distanceFromRoute || 0) - (b?.distanceFromRoute || 0));

    res.json(nearbyPickups);
  });

  // Real-time GPS tracking - Update driver status and pickup radius
  app.patch("/api/driver/:id/status", isAuthenticated, async (req: any, res) => {
    try {
      const driverProfileId = req.params.id;
      const userId = req.user?.claims?.sub;
      
      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized: No user ID found' });
      }
      
      // Verify ownership: Check that the driver profile belongs to the authenticated user
      const driverProfile = await storage.getDriverProfile(userId);
      if (!driverProfile || driverProfile.id !== driverProfileId) {
        return res.status(403).json({ error: 'Forbidden: You can only update your own driver profile' });
      }
      
      // Validate request body
      const validatedData = updateDriverPresenceSchema.parse(req.body);
      
      // Update driver status atomically
      const updatedPresence = await storage.updateDriverStatus(driverProfileId, validatedData);
      
      res.json(updatedPresence);
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return res.status(400).json({ error: 'Invalid request data', details: error.errors });
      }
      console.error('Error updating driver status:', error);
      res.status(500).json({ error: 'Failed to update driver status' });
    }
  });

  // Real-time GPS tracking - Update driver GPS location
  app.post("/api/driver/:id/location", isAuthenticated, async (req: any, res) => {
    try {
      const driverProfileId = req.params.id;
      const userId = req.user?.claims?.sub;
      
      if (!userId) {
        return res.status(401).json({ error: 'Unauthorized: No user ID found' });
      }
      
      // Verify ownership: Check that the driver profile belongs to the authenticated user
      const driverProfile = await storage.getDriverProfile(userId);
      if (!driverProfile || driverProfile.id !== driverProfileId) {
        return res.status(403).json({ error: 'Forbidden: You can only update your own driver profile' });
      }
      
      // Validate request body
      const validatedData = insertDriverLocationSnapshotSchema.parse(req.body);
      
      // Update location atomically (upserts location + updates heartbeat)
      await storage.updateDriverLocation(driverProfileId, validatedData);
      
      res.json({ success: true });
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return res.status(400).json({ error: 'Invalid location data', details: error.errors });
      }
      console.error('Error updating driver location:', error);
      res.status(500).json({ error: 'Failed to update driver location' });
    }
  });

  // Real-time GPS tracking - Get available drivers for map view
  app.get("/api/drivers/available", async (req, res) => {
    try {
      // Parse optional query parameters
      const status = req.query.status as string | undefined;
      const boundsParam = req.query.bounds as string | undefined;
      
      let bounds: { north: number; south: number; east: number; west: number } | undefined;
      
      if (boundsParam) {
        const [north, south, east, west] = boundsParam.split(',').map(Number);
        if ([north, south, east, west].some(isNaN)) {
          return res.status(400).json({ error: 'Invalid bounds format. Expected: north,south,east,west' });
        }
        bounds = { north, south, east, west };
      }
      
      // Query available drivers with privacy filtering
      const availableDrivers = await storage.listAvailableDrivers({ status, bounds });
      
      res.json(availableDrivers);
    } catch (error: any) {
      console.error('Error fetching available drivers:', error);
      res.status(500).json({ error: 'Failed to fetch available drivers' });
    }
  });

  // Get a single tote/delivery request with privacy filtering
  app.get(["/api/delivery/request/:id", "/api/totes/:id"], async (req: any, res, next) => {
    if (req.params.id === "search") return next();
    const tote = await storage.getDeliveryRequest(req.params.id);
    if (!tote) {
      return res.status(404).json({ error: "Request not found" });
    }
    
    const userId = req.user?.claims?.sub || null;
    const userRecord = userId ? await storage.getUser(userId) : null;
    const isAdminUser = userRecord?.isAdmin || false;
    
    // Apply location privacy based on user role and acceptance status
    const filteredTote = await applyLocationPrivacy(tote, userId, isAdminUser);
    
    res.json(filteredTote);
  });

  // Accept a delivery request
  app.post("/api/delivery/request/:id/accept", isAuthenticated, async (req: any, res) => {
    const myProfile = await storage.getDriverProfile(req.session.userId);
    if (!myProfile) {
      return res.status(403).json({ error: "Register as a driver before accepting totes" });
    }
    if (!myProfile.licensePhotoFrontUrl || !myProfile.verificationPhotoUrl) {
      return res.status(403).json({ error: "Finish your ID check (license photo and selfie) on your driver dashboard before accepting totes" });
    }
    const driverId = myProfile.id;
    
    // Get the current tote to access coordinates
    const tote = await storage.getDeliveryRequest(req.params.id);
    if (!tote) {
      return res.status(404).json({ error: "Request not found" });
    }
    if (tote.status && tote.status !== "open" && tote.driverId !== driverId) {
      return res.status(409).json({ error: "This tote has already been taken" });
    }
    if (tote.requesterId === req.session.userId) {
      return res.status(400).json({ error: "You can't accept your own tote" });
    }
    
    // Generate and persist preview coordinates if they don't exist
    let updateData: any = {
      driverId,
      status: "accepted",
      toteStatus: "driver_accepted",
      acceptedAt: new Date(),
    };
    
    if (!tote.dropoffPreviewLat || !tote.dropoffPreviewLng) {
      // Ensure dropoff coordinates exist before obfuscating
      if (!tote.dropoffLat || !tote.dropoffLng) {
        return res.status(400).json({ error: "Dropoff coordinates are required" });
      }
      
      const obfuscated = calculateObfuscatedCoordinates(
        tote.dropoffLat,
        tote.dropoffLng,
        tote.dropoffPrivacyRadiusMiles || 3.0
      );
      updateData.dropoffPreviewLat = obfuscated.previewLat;
      updateData.dropoffPreviewLng = obfuscated.previewLng;
    }
    
    const updated = await storage.updateDeliveryRequest(req.params.id, updateData);
    if (!updated) {
      return res.status(404).json({ error: "Request not found" });
    }
    
    // Return the full tote with exact address to the accepting driver
    res.json(updated);
  });

  // Decline a delivery request (just marks it as still open)
  app.post("/api/delivery/request/:id/decline", async (req, res) => {
    const request = await storage.getDeliveryRequest(req.params.id);
    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }
    res.json(request);
  });

  // Get user by ID (for Browse Requests requester display)
  app.get("/api/users/:userId", async (req: any, res) => {
    try {
      const user = await storage.getUser(req.params.userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(req.session?.userId === user.id ? safeUser(user) : publicUser(user));
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Terms & Conditions acceptance routes
  app.post("/api/terms/accept", async (req: any, res) => {
    try {
      const ipAddress = req.ip || req.socket.remoteAddress || null;
      const acceptance = insertTermsAcceptanceSchema.parse({
        ...req.body,
        userId: req.session?.userId || req.body?.userId || null,
        ipAddress
      });
      const newAcceptance = await storage.createTermsAcceptance(acceptance);
      res.json(newAcceptance);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/terms/acceptances/:userId", async (req, res) => {
    try {
      const acceptances = await storage.getUserTermsAcceptances(req.params.userId);
      res.json(acceptances);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Admin login route - separate from main auth system
  app.post("/api/admin/login", async (req: any, res) => {
    try {
      const clientIp = req.ip || req.connection.remoteAddress || 'unknown';
      
      // Check rate limit
      const rateLimitCheck = checkRateLimit('admin', clientIp);
      if (!rateLimitCheck.allowed) {
        const retryAfterSeconds = Math.ceil((rateLimitCheck.retryAfterMs || 0) / 1000);
        return res.status(429).json({ 
          error: "Too many login attempts. Please try again later.",
          retryAfter: retryAfterSeconds
        });
      }

      const { username, password } = req.body;
      
      // Admin credentials come from environment variables (never hardcode them).
      const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
      const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
      if (!ADMIN_USERNAME || !ADMIN_PASSWORD) {
        return res.status(503).json({ error: "Admin login is not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD." });
      }
      const userOk = typeof username === "string" && safeEqual(username, ADMIN_USERNAME);
      const passOk = typeof password === "string" && safeEqual(password, ADMIN_PASSWORD);
      
      if (userOk && passOk) {
        // Clear failed attempts on successful login
        clearAttempts('admin', clientIp);
        
        // Set admin session
        req.session.isAdminAuthenticated = true;
        req.session.adminUsername = username;
        
        res.json({ 
          success: true, 
          message: "Admin login successful" 
        });
      } else {
        // Record failed attempt
        recordFailedAttempt('admin', clientIp);
        
        res.status(401).json({ 
          error: "Invalid credentials" 
        });
      }
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // Admin logout route
  app.post("/api/admin/logout", async (req: any, res) => {
    try {
      req.session.isAdminAuthenticated = false;
      req.session.adminUsername = null;
      res.json({ success: true, message: "Logged out successfully" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // Check admin session status
  app.get("/api/admin/session", async (req: any, res) => {
    res.json({ 
      isAuthenticated: req.session.isAdminAuthenticated || false,
      username: req.session.adminUsername || null
    });
  });

  // ========================================
  // USER AUTHENTICATION ROUTES (Email/Password)
  // ========================================

  // User signup route
  app.post("/api/auth/signup", async (req: any, res) => {
    try {
      const clientIp = req.ip || req.connection.remoteAddress || 'unknown';

      // Check rate limit for signup (3 attempts per 15 minutes)
      const rateLimitCheck = checkRateLimit('signup', clientIp);
      if (!rateLimitCheck.allowed) {
        const retryAfterSeconds = Math.ceil((rateLimitCheck.retryAfterMs || 0) / 1000);
        return res.status(429).json({
          error: "Too many signup attempts. Please try again later.",
          retryAfter: retryAfterSeconds
        });
      }

      // Validate and normalize email
      let { email, password, firstName, lastName } = req.body;
      email = email?.trim().toLowerCase();
      
      if (!EMAIL_REGEX.test(email)) {
        recordFailedAttempt('signup', clientIp);
        return res.status(400).json({ error: "Invalid email format" });
      }

      if (!PASSWORD_REGEX.test(password)) {
        recordFailedAttempt('signup', clientIp);
        return res.status(400).json({
          error: "Password must be at least 8 characters and include at least one letter and one number"
        });
      }

      // Check if email already exists (using normalized email)
      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        recordFailedAttempt('signup', clientIp, email);
        return res.status(409).json({ error: "Email already registered" });
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

      // Create user
      const newUser = await storage.createUser({
        email,
        firstName,
        lastName,
        phone: null,
        isDriver: false,
        isAdmin: false,
      });

      // Update user with password hash and email verification status
      await db
        .update(users)
        .set({
          passwordHash,
          emailVerified: false, // Will implement email verification later
          lastLoginAt: new Date(),
        })
        .where(eq(users.id, newUser.id));

      // Link any requests this person posted as a guest with the same email
      await db
        .update(totesTable)
        .set({ requesterId: newUser.id })
        .where(and(isNull(totesTable.requesterId), sql`lower(${totesTable.requesterEmail}) = ${email}`));

      // Clear signup attempts on success
      clearAttempts('signup', clientIp);

      // Regenerate session to prevent fixation
      req.session.regenerate((err: any) => {
        if (err) {
          return res.status(500).json({ error: "Session error" });
        }

        // Set session data
        req.session.userId = newUser.id;
        req.session.userEmail = email;
        req.session.isDriver = false;
        req.session.isAdmin = false;
        req.session.authMethod = 'email';

        // Save session before responding
        req.session.save((saveErr: any) => {
          if (saveErr) {
            return res.status(500).json({ error: "Session save error" });
          }

          // Return user (without sensitive fields)
          res.status(201).json({
            id: newUser.id,
            email: newUser.email,
            firstName: newUser.firstName,
            lastName: newUser.lastName,
            isDriver: newUser.isDriver,
            isAdmin: newUser.isAdmin,
            emailVerified: false,
          });
        });
      });
    } catch (error: any) {
      console.error("Signup error:", error);
      res.status(500).json({ error: "Signup failed" });
    }
  });

  // User login route
  app.post("/api/auth/login", async (req: any, res) => {
    try {
      const clientIp = req.ip || req.connection.remoteAddress || 'unknown';
      let { email, password } = req.body;

      // Normalize email
      email = email?.trim().toLowerCase();

      // Check rate limit for login (5 attempts per 15 minutes)
      const rateLimitCheck = checkRateLimit('login', clientIp, email);
      if (!rateLimitCheck.allowed) {
        const retryAfterSeconds = Math.ceil((rateLimitCheck.retryAfterMs || 0) / 1000);
        return res.status(429).json({
          error: "Too many login attempts. Please try again later.",
          retryAfter: retryAfterSeconds
        });
      }

      // Validate email format
      if (!email || !EMAIL_REGEX.test(email)) {
        recordFailedAttempt('login', clientIp, email);
        return res.status(401).json({ error: "Invalid credentials" });
      }

      // Get user by email (using normalized email)
      const user = await storage.getUserByEmail(email);
      if (!user || !user.passwordHash) {
        recordFailedAttempt('login', clientIp, email);
        return res.status(401).json({ error: "Invalid credentials" });
      }

      // Verify password
      const passwordMatch = await bcrypt.compare(password, user.passwordHash);
      if (!passwordMatch) {
        recordFailedAttempt('login', clientIp, email);
        return res.status(401).json({ error: "Invalid credentials" });
      }

      // Update last login timestamp
      await db
        .update(users)
        .set({ lastLoginAt: new Date() })
        .where(eq(users.id, user.id));

      // Clear login attempts on success
      clearAttempts('login', clientIp, email);

      // Regenerate session to prevent fixation
      req.session.regenerate((err: any) => {
        if (err) {
          return res.status(500).json({ error: "Session error" });
        }

        // Set session data
        req.session.userId = user.id;
        req.session.userEmail = user.email;
        req.session.isDriver = user.isDriver;
        req.session.isAdmin = user.isAdmin;
        req.session.authMethod = 'email';

        // Save session before responding
        req.session.save((saveErr: any) => {
          if (saveErr) {
            return res.status(500).json({ error: "Session save error" });
          }

          // Return user (without sensitive fields)
          res.json({
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            isDriver: user.isDriver,
            isAdmin: user.isAdmin,
            emailVerified: user.emailVerified,
          });
        });
      });
    } catch (error: any) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  // User logout route
  app.post("/api/auth/logout", async (req: any, res) => {
    try {
      req.session.destroy((err: any) => {
        if (err) {
          return res.status(500).json({ error: "Logout failed" });
        }
        res.json({ success: true, message: "Logged out successfully" });
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Check user session status
  app.get("/api/auth/session", async (req: any, res) => {
    try {
      // Check for email/password auth session
      if (req.session.userId) {
        const user = await storage.getUser(req.session.userId);
        if (user) {
          return res.json({
            isAuthenticated: true,
            viewingAs: Boolean(req.session.viewingAs),
            user: {
              id: user.id,
              email: user.email,
              firstName: user.firstName,
              lastName: user.lastName,
              isDriver: user.isDriver,
              isAdmin: user.isAdmin,
              emailVerified: user.emailVerified,
            },
            authMethod: req.session.authMethod || 'email',
          });
        }
      }

      // Not authenticated
      res.json({
        isAuthenticated: false,
        user: null,
        authMethod: null,
      });
    } catch (error: any) {
      console.error("Session check error:", error);
      res.status(500).json({ error: "Session check failed" });
    }
  });

  // Location search endpoint (public - no auth required for ease of use)
  app.get("/api/locations/search", async (req, res) => {
    try {
      // Validate request
      const requestData = locationSearchRequestSchema.parse({
        query: req.query.q,
        limit: req.query.limit ? parseInt(req.query.limit as string) : 10,
        boundingBox: req.query.bbox ? JSON.parse(req.query.bbox as string) : undefined,
      });

      // Search locations with Nevada-first strategy
      const results = await searchLocations(requestData.query, {
        limit: requestData.limit,
        boundingBox: requestData.boundingBox,
      });

      res.json(results);
    } catch (error: any) {
      console.error("Location search error:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ error: "Invalid request parameters" });
      }
      res.status(500).json({ error: "Location search failed" });
    }
  });

  // Admin routes - protected with isAdmin middleware
  app.get("/api/admin/totes", isAdmin, async (req, res) => {
    try {
      const filters: { status?: string; startDate?: Date; endDate?: Date } = {};
      
      if (req.query.status) {
        filters.status = req.query.status as string;
      }
      if (req.query.startDate) {
        filters.startDate = new Date(req.query.startDate as string);
      }
      if (req.query.endDate) {
        filters.endDate = new Date(req.query.endDate as string);
      }
      
      const totes = await storage.getAllTotes(filters);
      res.json(await Promise.all(totes.map(withAdminDisplay)));
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/totes/:id", isAdmin, async (req, res) => {
    try {
      const tote = await storage.getTote(req.params.id);
      if (!tote) {
        return res.status(404).json({ error: "Tote not found" });
      }
      res.json(await withAdminDisplay(tote));
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/admin/totes/:id", isAdmin, async (req, res) => {
    try {
      // Validate request body - only allow status updates
      const validatedData = adminToteUpdateSchema.parse(req.body);
      
      const updated = await storage.updateTote(req.params.id, validatedData);
      if (!updated) {
        return res.status(404).json({ error: "Tote not found" });
      }
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/admin/driver/:id", isAdmin, async (req, res) => {
    try {
      const driver = (await storage.getDriverProfileById(req.params.id)) || (await storage.getDriverProfile(req.params.id));
      if (!driver) {
        return res.status(404).json({ error: "Driver not found" });
      }
      res.json(driver);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/disputes", isAdmin, async (req, res) => {
    try {
      const disputes = await storage.getAllDisputes();
      res.json(disputes);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/admin/disputes/:id", isAdmin, async (req, res) => {
    try {
      // Validate request body - only allow admin-relevant dispute updates
      const validatedData = adminDisputeUpdateSchema.parse(req.body);
      
      const updated = await storage.updateDispute(req.params.id, validatedData);
      if (!updated) {
        return res.status(404).json({ error: "Dispute not found" });
      }
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // ====== Messaging Routes (authenticated users) ======
  
  // GET /api/totes/:toteId/messages - get all messages for a tote
  app.get("/api/totes/:toteId/messages", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const toteId = req.params.toteId;
      
      // Verify user is part of the tote (requester or driver)
      const tote = await storage.getDeliveryRequest(toteId);
      if (!tote) {
        return res.status(404).json({ error: "Tote not found" });
      }
      
      // Check if user is the requester
      const isRequester = tote.requesterId === userId;
      
      // Check if user is the driver
      let isDriver = false;
      if (tote.driverId) {
        const driverProfile = await storage.getDriverProfileById(tote.driverId);
        isDriver = driverProfile?.userId === userId;
      }
      
      if (!isRequester && !isDriver) {
        return res.status(403).json({ error: "Forbidden: You are not part of this tote" });
      }
      
      const messages = await storage.getMessagesForTote(toteId);
      res.json(messages);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // POST /api/totes/:toteId/messages - send message
  app.post("/api/totes/:toteId/messages", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const toteId = req.params.toteId;
      const { content, recipientId } = req.body;
      
      // Verify tote exists
      const tote = await storage.getDeliveryRequest(toteId);
      if (!tote) {
        return res.status(404).json({ error: "Tote not found" });
      }
      
      // Check if user is the requester
      const isRequester = tote.requesterId === userId;
      
      // Check if user is the driver
      let isDriver = false;
      if (tote.driverId) {
        const driverProfile = await storage.getDriverProfileById(tote.driverId);
        isDriver = driverProfile?.userId === userId;
      }
      
      if (!isRequester && !isDriver) {
        return res.status(403).json({ error: "Forbidden: You are not part of this tote" });
      }
      
      // Validate and create message
      const message = insertMessageSchema.parse({
        toteId,
        senderId: userId,
        recipientId,
        content
      });
      
      const newMessage = await storage.createMessage(message);
      res.json(newMessage);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // PATCH /api/messages/:id/read - mark message as read
  app.patch("/api/messages/:id/read", isAuthenticated, async (req: any, res) => {
    try {
      await storage.markMessageAsRead(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // ====== Grievance Routes ======
  
  // POST /api/grievances - file grievance (authenticated, can file anytime)
  app.post("/api/grievances", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const grievance = insertGrievanceSchema.parse({
        ...req.body,
        reportedBy: userId
      });
      
      const newGrievance = await storage.createGrievance(grievance);
      res.json(newGrievance);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // GET /api/grievances/me - get user's grievances
  app.get("/api/grievances/me", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const grievances = await storage.getGrievancesForUser(userId);
      res.json(grievances);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // GET /api/admin/grievances - get all grievances (admin only)
  app.get("/api/admin/grievances", isAdmin, async (req, res) => {
    try {
      const grievances = await storage.getAllGrievances();
      res.json(grievances);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // GET /api/admin/grievances/:id - get single grievance (admin only)
  app.get("/api/admin/grievances/:id", isAdmin, async (req, res) => {
    try {
      const grievance = await storage.getGrievance(req.params.id);
      if (!grievance) {
        return res.status(404).json({ error: "Grievance not found" });
      }
      res.json(grievance);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // PATCH /api/admin/grievances/:id - update grievance status/resolution (admin only)
  app.patch("/api/admin/grievances/:id", isAdmin, async (req, res) => {
    try {
      const updated = await storage.updateGrievance(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Grievance not found" });
      }
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // ====== Appeal Routes ======
  
  // POST /api/appeals - file appeal
  app.post("/api/appeals", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { disputeId, grievanceId, grounds, description } = req.body;
      
      // Validate that either disputeId or grievanceId is provided
      if (!disputeId && !grievanceId) {
        return res.status(400).json({ error: "Either disputeId or grievanceId is required" });
      }
      
      const appeal = insertAppealSchema.parse({
        disputeId: disputeId || null,
        grievanceId: grievanceId || null,
        appealedBy: userId,
        grounds,
        description
      });
      
      const newAppeal = await storage.createAppeal(appeal);
      res.json(newAppeal);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // GET /api/disputes/:disputeId/appeals - get appeals for dispute
  app.get("/api/disputes/:disputeId/appeals", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      
      const dispute = await storage.getDispute(req.params.disputeId);
      if (!dispute) {
        return res.status(404).json({ error: "Dispute not found" });
      }
      
      // Only participants or admins can view appeals
      if (!user.isAdmin && dispute.reportedBy !== userId && dispute.reportedAgainst !== userId) {
        return res.status(403).json({ error: "Forbidden: You are not a participant in this dispute" });
      }
      
      const appeals = await storage.getAppealsForDispute(req.params.disputeId);
      res.json(appeals);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // GET /api/grievances/:grievanceId/appeals - get appeals for grievance
  app.get("/api/grievances/:grievanceId/appeals", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      
      const grievance = await storage.getGrievance(req.params.grievanceId);
      if (!grievance) {
        return res.status(404).json({ error: "Grievance not found" });
      }
      
      // Only participants or admins can view appeals
      if (!user.isAdmin && grievance.reportedBy !== userId && grievance.reportedAgainst !== userId) {
        return res.status(403).json({ error: "Forbidden: You are not a participant in this grievance" });
      }
      
      const appeals = await storage.getAppealsForGrievance(req.params.grievanceId);
      res.json(appeals);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // PATCH /api/admin/appeals/:id - update appeal decision (admin only)
  app.patch("/api/admin/appeals/:id", isAdmin, async (req, res) => {
    try {
      const updated = await storage.updateAppeal(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Appeal not found" });
      }
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // ====== Evidence Routes ======
  
  // POST /api/evidence - upload evidence
  app.post("/api/evidence", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      
      const evidence = insertEvidenceAttachmentSchema.parse({
        ...req.body,
        uploadedBy: userId
      });
      
      // Require exactly one case reference
      const caseRefCount = [evidence.disputeId, evidence.grievanceId, evidence.appealId].filter(Boolean).length;
      if (caseRefCount === 0) {
        return res.status(400).json({ error: "Must provide disputeId, grievanceId, or appealId" });
      }
      if (caseRefCount > 1) {
        return res.status(400).json({ error: "Provide only one case reference" });
      }
      
      // Verify user is authorized to upload evidence for this case
      if (evidence.disputeId) {
        const dispute = await storage.getDispute(evidence.disputeId);
        if (!dispute) {
          return res.status(404).json({ error: "Dispute not found" });
        }
        if (!user.isAdmin && dispute.reportedBy !== userId && dispute.reportedAgainst !== userId) {
          return res.status(403).json({ error: "Forbidden: You are not a participant in this dispute" });
        }
      } else if (evidence.grievanceId) {
        const grievance = await storage.getGrievance(evidence.grievanceId);
        if (!grievance) {
          return res.status(404).json({ error: "Grievance not found" });
        }
        if (!user.isAdmin && grievance.reportedBy !== userId && grievance.reportedAgainst !== userId) {
          return res.status(403).json({ error: "Forbidden: You are not a participant in this grievance" });
        }
      } else if (evidence.appealId) {
        const appeal = await storage.getAppeal(evidence.appealId);
        if (!appeal) {
          return res.status(404).json({ error: "Appeal not found" });
        }
        if (!user.isAdmin && appeal.appealedBy !== userId) {
          return res.status(403).json({ error: "Forbidden: You are not the appellant" });
        }
        
        // Also verify user is participant in the parent case
        if (appeal.disputeId) {
          const dispute = await storage.getDispute(appeal.disputeId);
          if (!dispute) {
            return res.status(404).json({ error: "Parent dispute not found" });
          }
          if (!user.isAdmin && dispute.reportedBy !== userId && dispute.reportedAgainst !== userId) {
            return res.status(403).json({ error: "Forbidden: You are not a participant in the parent dispute" });
          }
        } else if (appeal.grievanceId) {
          const grievance = await storage.getGrievance(appeal.grievanceId);
          if (!grievance) {
            return res.status(404).json({ error: "Parent grievance not found" });
          }
          if (!user.isAdmin && grievance.reportedBy !== userId && grievance.reportedAgainst !== userId) {
            return res.status(403).json({ error: "Forbidden: You are not a participant in the parent grievance" });
          }
        }
      }
      
      const newEvidence = await storage.createEvidenceAttachment(evidence);
      res.json(newEvidence);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // GET /api/disputes/:disputeId/evidence - get evidence for dispute
  app.get("/api/disputes/:disputeId/evidence", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      
      const dispute = await storage.getDispute(req.params.disputeId);
      if (!dispute) {
        return res.status(404).json({ error: "Dispute not found" });
      }
      
      // Only participants or admins can view evidence
      if (!user.isAdmin && dispute.reportedBy !== userId && dispute.reportedAgainst !== userId) {
        return res.status(403).json({ error: "Forbidden: You are not a participant in this dispute" });
      }
      
      const evidence = await storage.getEvidenceForDispute(req.params.disputeId);
      res.json(evidence);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // GET /api/grievances/:grievanceId/evidence - get evidence for grievance
  app.get("/api/grievances/:grievanceId/evidence", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      
      const grievance = await storage.getGrievance(req.params.grievanceId);
      if (!grievance) {
        return res.status(404).json({ error: "Grievance not found" });
      }
      
      // Only participants or admins can view evidence
      if (!user.isAdmin && grievance.reportedBy !== userId && grievance.reportedAgainst !== userId) {
        return res.status(403).json({ error: "Forbidden: You are not a participant in this grievance" });
      }
      
      const evidence = await storage.getEvidenceForGrievance(req.params.grievanceId);
      res.json(evidence);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // ====== Admin Messaging Routes ======
  
  // POST /api/admin/messages - send message to party (admin only)
  app.post("/api/admin/messages", isAdmin, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const adminMessage = insertAdminMessageSchema.parse({
        ...req.body,
        sentBy: userId
      });
      
      const newMessage = await storage.createAdminMessage(adminMessage);
      res.json(newMessage);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });
  
  // GET /api/admin/messages/dispute/:disputeId - get messages for dispute (admin only)
  app.get("/api/admin/messages/dispute/:disputeId", isAdmin, async (req, res) => {
    try {
      const messages = await storage.getAdminMessagesForDispute(req.params.disputeId);
      res.json(messages);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // GET /api/admin/messages/grievance/:grievanceId - get messages for grievance (admin only)
  app.get("/api/admin/messages/grievance/:grievanceId", isAdmin, async (req, res) => {
    try {
      const messages = await storage.getAdminMessagesForGrievance(req.params.grievanceId);
      res.json(messages);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // GET /api/messages/admin/me - get admin messages for current user
  app.get("/api/messages/admin/me", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const messages = await storage.getAdminMessagesForUser(userId);
      res.json(messages);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
  
  // PATCH /api/admin/messages/:id/read - mark as read
  app.patch("/api/admin/messages/:id/read", isAuthenticated, async (req, res) => {
    try {
      await storage.markAdminMessageAsRead(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Dispute reporting - authenticated users can report disputes
  app.post("/api/totes/:toteId/dispute", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { reason, reportedAgainst } = req.body;
      
      const dispute = insertDisputeSchema.parse({
        toteId: req.params.toteId,
        reportedBy: userId,
        reportedAgainst: reportedAgainst || null,
        reason,
        status: "open"
      });
      
      const newDispute = await storage.createDispute(dispute);
      res.json(newDispute);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  // ====== Delivery Verification Photo Upload System ======

  // Create verification event with GPS/EXIF validation
  app.post("/api/verification/events", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { toteId, eventType, photoUrl, notes } = req.body;

      // Validate required fields
      if (!toteId || !eventType || !photoUrl) {
        return res.status(400).json({ 
          error: "Missing required fields: toteId, eventType, photoUrl" 
        });
      }

      // Get the tote to access expected location
      const tote = await storage.getDeliveryRequest(toteId);
      if (!tote) {
        return res.status(404).json({ error: "Tote not found" });
      }

      // Authorization check: Only tote participants (driver or requester) can create verification events
      const isRequester = tote.requesterId === userId;
      const isDriver = tote.driverId ? await (async () => {
        const driverProfile = await storage.getDriverProfileById(tote.driverId!);
        return driverProfile?.userId === userId;
      })() : false;

      if (!isRequester && !isDriver) {
        return res.status(403).json({ 
          error: "Unauthorized: Only the tote driver or requester can create verification events" 
        });
      }

      const photoId = idFromUrl(photoUrl);
      const photoMeta = photoId ? await getMeta(photoId) : null;
      if (!photoId || !photoMeta) {
        return res.status(400).json({ error: "Photo not found. Please upload it again." });
      }
      if (photoMeta.owner && photoMeta.owner !== userId) {
        return res.status(403).json({ error: "You can only attach photos you uploaded" });
      }
      const normalizedPhotoPath = URL_PREFIX + photoId;
      const photoBuffer = await readFileBuffer(photoId);

      // Extract EXIF data including GPS and timestamp
      let exifData: any = {};
      let gpsData: { latitude?: number; longitude?: number } = {};
      let exifParseSuccess = false;
      
      // EXIF is best-effort: many phones and browsers strip it, so missing data is recorded, not rejected.
      try {
        exifData = (await exifr.parse(photoBuffer)) || {};
        exifParseSuccess = true;
        try {
          gpsData = (await exifr.gps(photoBuffer)) || {};
        } catch {
          /* no GPS */
        }
      } catch (exifError) {
        console.warn("EXIF parsing failed:", exifError);
      }
      const photoTimestamp: Date = exifData?.DateTimeOriginal || exifData?.CreateDate || new Date();

      const photoLat = gpsData.latitude || null;
      const photoLng = gpsData.longitude || null;
      const deviceMake = exifData?.Make || null;
      const deviceModel = exifData?.Model || null;

      // GPS validation: check if photo location is within reasonable distance of delivery location
      let gpsValidated = false;
      let gpsDistanceMiles: number | null = null;

      if (photoLat && photoLng && tote.dropoffLat && tote.dropoffLng) {
        gpsDistanceMiles = calculateDistance(
          photoLat,
          photoLng,
          tote.dropoffLat,
          tote.dropoffLng
        );
        
        // Consider GPS validated if within 0.5 miles of delivery location
        gpsValidated = gpsDistanceMiles <= 0.5;
      }

      await setMeta({ ...photoMeta, visibility: "private", toteId });

      // Create verification event in database
      const verificationEvent = {
        id: crypto.randomUUID(),
        toteId,
        userId,
        eventType,
        photoUrl: normalizedPhotoPath,
        photoTimestamp,
        photoLat,
        photoLng,
        gpsValidated,
        gpsDistanceMiles,
        deviceMake,
        deviceModel,
        notes: notes || null,
        createdAt: new Date(),
      };

      const [newEvent] = await db.insert(verificationEvents).values(verificationEvent).returning();

      res.json({
        ...newEvent,
        gpsValidationStatus: gpsValidated ? "validated" : photoLat ? "failed" : "no_gps_data",
      });
    } catch (error: any) {
      console.error("Error creating verification event:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Serve uploaded photos. Public photos are open; private ones need a tote participant, the uploader or an admin.
  app.get("/objects/uploads/:id", async (req: any, res) => {
    const meta = await getMeta(req.params.id);
    if (!meta) return res.sendStatus(404);
    if (meta.visibility !== "public") {
      const userId = req.session?.userId;
      let allowed = Boolean(req.session?.isAdminAuthenticated) || (userId && meta.owner === userId);
      if (!allowed && userId) {
        const user = await storage.getUser(userId);
        if (user?.isAdmin) allowed = true;
        else if (meta.toteId) {
          const tote = await storage.getDeliveryRequest(meta.toteId);
          if (tote?.requesterId === userId) allowed = true;
          else if (tote?.driverId) {
            const dp = await storage.getDriverProfileById(tote.driverId);
            if (dp?.userId === userId) allowed = true;
          }
        }
      }
      if (!allowed) return res.sendStatus(userId ? 403 : 401);
    }
    res.setHeader("Content-Type", meta.mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", meta.visibility === "public" ? "public, max-age=86400" : "private, max-age=3600");
    res.sendFile(filePath(meta.id));
  });

  // GET /api/totes/search - Search and filter totes with advanced criteria
  app.get("/api/totes/search", async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub || null;
      
      // Parse query parameters
      const {
        searchQuery,
        maxDistanceToPickup,
        maxDeliveryDistance,
        urgency,
        pickupWithinHours,
        minPayment,
        maxPayment,
        packageSizes,
        allowFragile,
        maxDetourMiles,
        onMyRoute,
        driverLat,
        driverLng,
        sortBy = 'distance', // distance, payment, urgency, createdAt
        sortOrder = 'asc',
      } = req.query;

      // Get all open delivery requests
      let requests = await storage.getOpenDeliveryRequests();
      
      // Apply text search if provided
      if (searchQuery) {
        const query = searchQuery.toString().toLowerCase();
        requests = requests.filter(r => 
          r.itemDescription?.toLowerCase().includes(query) ||
          r.pickupCity?.toLowerCase().includes(query) ||
          r.dropoffCity?.toLowerCase().includes(query)
        );
      }

      // Filter by urgency
      if (urgency) {
        const urgencyArray = Array.isArray(urgency) ? urgency : [urgency];
        requests = requests.filter(r => r.urgency && urgencyArray.includes(r.urgency));
      }

      // Filter by payment range
      if (minPayment) {
        const min = parseFloat(minPayment.toString());
        requests = requests.filter(r => r.paymentAmount && r.paymentAmount >= min);
      }
      if (maxPayment) {
        const max = parseFloat(maxPayment.toString());
        requests = requests.filter(r => r.paymentAmount && r.paymentAmount <= max);
      }

      // Filter by package size
      if (packageSizes) {
        const sizeArray = Array.isArray(packageSizes) ? packageSizes : [packageSizes];
        requests = requests.filter(r => r.packageSize && sizeArray.includes(r.packageSize));
      }

      // Filter fragile items
      if (allowFragile === 'false' || allowFragile === false) {
        requests = requests.filter(r => !r.isFragile);
      }

      // Filter by pickup time window
      if (pickupWithinHours) {
        const hours = parseInt(pickupWithinHours.toString());
        const cutoffTime = new Date(Date.now() + hours * 60 * 60 * 1000);
        requests = requests.filter(r => {
          const pickupTime = r.pickupWindowStart || r.pickupTimeStart;
          return pickupTime && new Date(pickupTime) <= cutoffTime;
        });
      }

      // Calculate distances if driver location provided
      let requestsWithDistances = requests.map(r => ({ ...r, distanceToPickup: undefined as number | undefined }));
      
      if (driverLat && driverLng) {
        const lat = parseFloat(driverLat.toString());
        const lng = parseFloat(driverLng.toString());
        
        requestsWithDistances = requests.map(r => {
          const distance = r.pickupLat && r.pickupLng
            ? calculateDistance(lat, lng, r.pickupLat, r.pickupLng)
            : undefined;
          return { ...r, distanceToPickup: distance };
        });

        // Filter by max distance to pickup
        if (maxDistanceToPickup) {
          const maxDist = parseFloat(maxDistanceToPickup.toString());
          requestsWithDistances = requestsWithDistances.filter(r => 
            r.distanceToPickup !== undefined && r.distanceToPickup <= maxDist
          );
        }
      }

      // Filter by max delivery distance
      if (maxDeliveryDistance) {
        const maxDist = parseFloat(maxDeliveryDistance.toString());
        requestsWithDistances = requestsWithDistances.filter(r => 
          !r.roadDistanceMiles || r.roadDistanceMiles <= maxDist
        );
      }

      // Sort results
      requestsWithDistances.sort((a, b) => {
        let aVal: any, bVal: any;
        
        switch (sortBy) {
          case 'distance':
            aVal = a.distanceToPickup ?? Infinity;
            bVal = b.distanceToPickup ?? Infinity;
            break;
          case 'payment':
            aVal = a.paymentAmount ?? 0;
            bVal = b.paymentAmount ?? 0;
            break;
          case 'urgency':
            const urgencyOrder: Record<string, number> = { 'same-day': 1, 'urgent': 2, 'standard': 3 };
            aVal = urgencyOrder[a.urgency || 'standard'] ?? 3;
            bVal = urgencyOrder[b.urgency || 'standard'] ?? 3;
            break;
          case 'createdAt':
            aVal = new Date(a.createdAt || 0).getTime();
            bVal = new Date(b.createdAt || 0).getTime();
            break;
          default:
            aVal = 0;
            bVal = 0;
        }

        return sortOrder === 'desc' ? bVal - aVal : aVal - bVal;
      });

      // Apply location privacy to each request
      const filteredRequests = await Promise.all(
        requestsWithDistances.map(request => applyLocationPrivacy(request, userId, false))
      );
      
      res.json(filteredRequests);
    } catch (error: any) {
      console.error("Error searching totes:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/totes - Fetch all totes (alias for delivery requests)
  app.get("/api/totes", async (req: any, res) => {
    try {
      const requests = await storage.getOpenDeliveryRequests();
      const userId = req.user?.claims?.sub || null;
      
      // Apply location privacy to each request
      const filteredRequests = await Promise.all(
        requests.map(request => applyLocationPrivacy(request, userId, false))
      );
      
      res.json(filteredRequests);
    } catch (error: any) {
      console.error("Error fetching totes:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/mapbox/route - Get route geometry from Mapbox for visualization
  app.get("/api/mapbox/route", async (req, res) => {
    try {
      const { startLat, startLng, endLat, endLng, overview } = req.query;
      
      if (!startLat || !startLng || !endLat || !endLng) {
        return res.status(400).json({ error: "Missing coordinates" });
      }

      // Validate and parse query parameters as numbers
      const startLatNum = parseFloat(startLat as string);
      const startLngNum = parseFloat(startLng as string);
      const endLatNum = parseFloat(endLat as string);
      const endLngNum = parseFloat(endLng as string);
      
      // Check for NaN or invalid values
      if (isNaN(startLatNum) || isNaN(startLngNum) || isNaN(endLatNum) || isNaN(endLngNum)) {
        return res.status(400).json({ error: "Invalid coordinate parameters - must be numeric values" });
      }
      
      // Validate coordinates using batch validation to check ranges and detect swaps
      const inputCoords = [[startLatNum, startLngNum], [endLatNum, endLngNum]];
      const validatedInputs = validateAndNormalizeCoordinates(inputCoords);
      
      if (validatedInputs.length < 2) {
        return res.status(400).json({ error: "Coordinates out of valid range (lat: -90 to 90, lng: -180 to 180)" });
      }
      
      // Use validated coordinates
      const [validatedStart, validatedEnd] = validatedInputs;
      const [startLatValid, startLngValid] = validatedStart;
      const [endLatValid, endLngValid] = validatedEnd;

      // Parse overview parameter (defaults to 'full' for backward compatibility)
      const overviewParam = (overview === 'simplified' ? 'simplified' : 'full') as 'full' | 'simplified';

      const routeInfo = await calculateRoute(
        startLatValid,
        startLngValid,
        endLatValid,
        endLngValid,
        'driving',
        overviewParam
      );

      if (!routeInfo) {
        // Fallback to straight line using already-validated coordinates
        return res.json({
          coordinates: [validatedStart, validatedEnd],
          fallback: true
        });
      }

      // Return coordinates in Leaflet [lat, lng] format (already validated by calculateRoute)
      res.json({
        coordinates: routeInfo.polyline || [],
        distanceMiles: routeInfo.distanceMiles,
        durationMinutes: routeInfo.durationMinutes
      });
    } catch (error: any) {
      console.error("Error fetching route geometry:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // GeoJSON-style directions used by the map pages: { routes: [{ geometry: { type, coordinates: [[lng, lat], ...] } }] }
  app.get("/api/mapbox/directions", async (req, res) => {
    const nums = ["startLat", "startLng", "endLat", "endLng"].map((k) => parseFloat(req.query[k] as string));
    if (nums.some((n) => !Number.isFinite(n))) {
      return res.status(400).json({ error: "Missing or invalid coordinates" });
    }
    const [sLat, sLng, eLat, eLng] = nums;
    const info = await calculateRoute(sLat, sLng, eLat, eLng, "driving", "full").catch(() => null);
    const latLngs: [number, number][] = info?.polyline?.length ? (info.polyline as any) : [[sLat, sLng], [eLat, eLng]];
    res.json({
      routes: [
        {
          geometry: { type: "LineString", coordinates: latLngs.map(([lat, lng]) => [lng, lat]) },
          distanceMiles: info?.distanceMiles ?? null,
          durationMinutes: info?.durationMinutes ?? null,
        },
      ],
      fallback: !info,
    });
  });

  // POST /api/totes/:id/accept - Accept a tote (alias for delivery request)
  app.post("/api/totes/:id/accept", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const toteId = req.params.id;
      const tote = await storage.getDeliveryRequest(toteId);
      
      if (!tote) {
        return res.status(404).json({ error: "Request not found" });
      }

      if (tote.toteStatus !== "requested") {
        return res.status(400).json({ error: "Request already accepted or completed" });
      }

      // Get driver profile
      const driverProfile = await storage.getDriverProfile(userId);
      if (!driverProfile) {
        return res.status(400).json({ error: "Driver profile not found" });
      }
      if (!driverProfile.licensePhotoFrontUrl || !driverProfile.verificationPhotoUrl) {
        return res.status(403).json({ error: "Finish your ID check (license photo and selfie) on your driver dashboard before accepting totes" });
      }

      // Update tote status to driver_accepted
      await storage.updateDeliveryRequest(toteId, {
        toteStatus: "driver_accepted",
        driverId: driverProfile.id,
        acceptedAt: new Date(),
      });

      res.json({ success: true, message: "Request accepted successfully" });
    } catch (error: any) {
      console.error("Error accepting tote:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/drivers/presence - Fetch active drivers with location data
  app.get("/api/drivers/presence", async (req, res) => {
    try {
      // Get all available drivers with location data (already includes privacy jitter)
      const drivers = await storage.listAvailableDrivers();
      
      // Batch fetch all vehicles for efficiency
      const driverProfileIds = drivers.map(d => d.driverProfileId);
      const vehiclesByDriver = new Map<string, any>();
      
      for (const driverId of driverProfileIds) {
        const vehicles = await storage.getDriverVehicles(driverId);
        if (vehicles.length > 0) {
          vehiclesByDriver.set(driverId, vehicles[0]);
        }
      }

      // Enrich with vehicle data (no fabricated timestamps)
      const enriched = drivers.map((driver) => {
        const vehicle = vehiclesByDriver.get(driver.driverProfileId) || null;

        return {
          id: driver.driverProfileId,
          driverProfileId: driver.driverProfileId,
          status: driver.status,
          pickupRadiusMiles: driver.pickupRadiusMiles,
          lastHeartbeatAt: driver.lastHeartbeatAt,
          vehicle,
          location: {
            latitude: driver.latitude,
            longitude: driver.longitude,
            timestamp: driver.lastHeartbeatAt,
          },
        };
      });

      res.json(enriched);
    } catch (error: any) {
      console.error("Error fetching driver presence:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // DEV ONLY: Seed Nevada test data
  // The signed-in requester's own totes, with the assigned driver's first name for messaging
  app.get("/api/my/totes", isAuthenticated, async (req: any, res) => {
    const rows = await db
      .select()
      .from(totesTable)
      .where(eq(totesTable.requesterId, req.session.userId))
      .orderBy(desc(totesTable.createdAt));
    const out = await Promise.all(
      rows.map(async (t) => {
        let driverUserId: string | null = null;
        let driverName: string | null = null;
        if (t.driverId) {
          const dp = await storage.getDriverProfileById(t.driverId);
          if (dp) {
            driverUserId = dp.userId;
            const du = await storage.getUser(dp.userId);
            driverName = du?.firstName || "Your driver";
          }
        }
        return { ...t, driverUserId, driverName };
      }),
    );
    res.json(out);
  });

  // Totes this driver has accepted and not yet finished (owner or admin)
  app.get("/api/driver/:profileId/active", async (req: any, res) => {
    if (!(await requireOwnDriverProfile(req, res, req.params.profileId))) return;
    const rows = await db
      .select()
      .from(totesTable)
      .where(and(eq(totesTable.driverId, req.params.profileId), inArray(totesTable.status, ["accepted", "picked_up", "in_transit"])))
      .orderBy(desc(totesTable.createdAt));
    const out = await Promise.all(
      rows.map(async (t) => {
        const ru = t.requesterId ? await storage.getUser(t.requesterId) : null;
        return { ...t, requesterFirstName: ru?.firstName || t.requesterName || null };
      }),
    );
    res.json(out);
  });

  // Driver delivery history (owner or admin)
  app.get("/api/driver/:profileId/history", async (req: any, res) => {
    if (!(await requireOwnDriverProfile(req, res, req.params.profileId))) return;
    const rows = await db
      .select()
      .from(deliveryHistory)
      .where(eq(deliveryHistory.driverId, req.params.profileId))
      .orderBy(desc(deliveryHistory.completedAt));
    res.json(rows);
  });

  // ---- Beta feedback ----
  app.post("/api/feedback", async (req: any, res) => {
    const clientIp = req.ip || "unknown";
    const rl = checkRateLimit("feedback" as any, clientIp);
    if (!rl.allowed) return res.status(429).json({ error: "Thanks! Please wait a few minutes before sending more feedback." });
    const parsed = insertFeedbackSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid feedback" });
    recordFailedAttempt("feedback" as any, clientIp); // counts submissions for the rate limit
    const [row] = await db.insert(feedbackTable).values({
      userId: req.session?.userId || null,
      email: parsed.data.email || null,
      kind: parsed.data.kind,
      message: parsed.data.message,
      pageUrl: parsed.data.pageUrl || null,
      userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
    }).returning();
    res.status(201).json({ id: row.id });
  });

  app.get("/api/admin/feedback", isAdmin, async (_req, res) => {
    res.json(await db.select().from(feedbackTable).orderBy(desc(feedbackTable.createdAt)).limit(500));
  });

  app.patch("/api/admin/feedback/:id", isAdmin, async (req, res) => {
    const status = req.body?.status === "reviewed" ? "reviewed" : "new";
    const [row] = await db.update(feedbackTable).set({ status }).where(eq(feedbackTable.id, req.params.id)).returning();
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json(row);
  });

  // Avatars, public profiles and the driver routes map
  registerAvatarRoute(app);
  app.get("/api/profiles/driver/:id", async (req, res) => {
    const p = await driverPublicProfile(req.params.id);
    if (!p) return res.status(404).json({ error: "Driver not found" });
    res.json(p);
  });
  app.get("/api/profiles/customer/:id", async (req: any, res) => {
    // Customer profiles are for signed-in members (drivers deciding on a tote) and admins.
    if (!req.session?.userId && !req.session?.isAdminAuthenticated) {
      return res.status(401).json({ error: "Please sign in" });
    }
    const p = await customerPublicProfile(req.params.id);
    if (!p) return res.status(404).json({ error: "Member not found" });
    res.json(p);
  });
  app.get("/api/routes-map", async (req, res) => {
    const town = typeof req.query.town === "string" && req.query.town.trim() ? req.query.town.trim() : undefined;
    res.json(await routesMap(town));
  });
  app.get("/api/towns", (_req, res) => {
    res.json(listNevadaTowns());
  });
  // Quick price idea for the tap-through request flow (town to town, by item size).
  app.get("/api/price-estimate", (req, res) => {
    const from = lookupNevadaTown(String(req.query.from || ""));
    const to = lookupNevadaTown(String(req.query.to || ""));
    const size = String(req.query.size || "medium");
    if (!from || !to) return res.json({ ...suggestedPrice(30, size), miles: null });
    const m = miles(from, to);
    res.json({ ...suggestedPrice(m, size), miles: Math.round(m) });
  });

  // Admin "view as": sign in as a test account to see its screens, then come back.
  app.post("/api/admin/view-as", isAdmin, async (req: any, res) => {
    const userId = String(req.body?.userId || "");
    if (!userId.startsWith("sim-")) {
      return res.status(400).json({ error: "You can only view as test accounts" });
    }
    const u = await storage.getUser(userId);
    if (!u) return res.status(404).json({ error: "Test account not found. Run the test simulation first." });
    req.session.userId = u.id;
    req.session.viewingAs = true;
    req.session.save(() => res.json({ success: true, redirect: u.isDriver ? "/driver/dashboard" : "/my-totes" }));
  });
  app.post("/api/admin/view-as/stop", async (req: any, res) => {
    if (req.session?.viewingAs) {
      delete req.session.userId;
      delete req.session.viewingAs;
    }
    req.session.save(() => res.json({ success: true, redirect: "/admin/b3x" }));
  });

  // Matching: drivers whose routes fit a request, and requests that fit a driver's routes
  app.get("/api/totes/:id/matches", async (req: any, res) => {
    if (!req.session?.userId && !req.session?.isAdminAuthenticated) {
      return res.status(401).json({ error: "Please sign in" });
    }
    const tote = await storage.getDeliveryRequest(req.params.id);
    if (!tote) return res.status(404).json({ error: "Tote not found" });
    if (!(await isToteParticipant(req, tote))) return res.status(403).json({ error: "Not your tote" });
    const result = await matchDriversForTote(req.params.id);
    if (!result) return res.json({ tote: null, drivers: [] });
    res.json(result);
  });
  app.get("/api/driver/:profileId/matches", async (req: any, res) => {
    const profile = await requireOwnDriverProfile(req, res, req.params.profileId);
    if (!profile) return;
    res.json(await matchRequestsForDriver(profile.id));
  });
  app.get("/api/admin/matches", isAdmin, async (_req, res) => {
    res.json(await allMatches());
  });

  // Beta test simulation: test accounts plus trips at every stage
  app.get("/api/admin/simulation", isAdmin, async (_req, res) => {
    res.json(await simulationStatus());
  });
  app.post("/api/admin/simulation", isAdmin, async (_req, res) => {
    const result = await runSimulation();
    res.json({ success: true, result });
  });
  app.delete("/api/admin/simulation", isAdmin, async (_req, res) => {
    await clearSimulation();
    res.json({ success: true });
  });

  // Load demo data (development, or an admin on the beta site)
  app.post("/api/dev/seed-nevada", async (req: any, res) => {
    if (process.env.NODE_ENV !== "development" && !(await isAdminRequest(req))) {
      return res.status(403).json({ error: "Admins only" });
    }

    try {
      const result = await seedNevadaTestData();
      res.json({ success: true, result });
    } catch (error: any) {
      console.error("Error seeding Nevada data:", error);
      res.status(500).json({ error: error.message });
    }
  });

  const httpServer = createServer(app);
  
  const sessionMiddleware = getSession();
  setupDriverPresenceWs(httpServer, sessionMiddleware);

  return httpServer;
}

