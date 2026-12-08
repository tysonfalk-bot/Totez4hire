import { 
  type User, 
  type InsertUser,
  type UpsertUser,
  type DriverProfile,
  type DriverVehicle,
  type InsertDriverVehicle,
  type UpdateDriverVehicle,
  type DeliveryRequest, 
  type DriverRoute,
  type TermsAcceptance,
  type InsertTermsAcceptance,
  type Dispute,
  type InsertDispute,
  type Grievance,
  type InsertGrievance,
  type Appeal,
  type InsertAppeal,
  type Message,
  type InsertMessage,
  type EvidenceAttachment,
  type InsertEvidenceAttachment,
  type AdminMessage,
  type InsertAdminMessage,
  type DriverPresence,
  type InsertDriverPresence,
  type UpdateDriverPresence,
  type DriverLocationSnapshot,
  type InsertDriverLocationSnapshot,
  type PublicDriverPin,
  DRIVER_HEARTBEAT_TIMEOUT_MS,
  LOCATION_PRIVACY_JITTER_DEGREES
} from "@shared/schema";
import { randomUUID } from "crypto";

// Email normalization helper - ensures consistent email storage and lookups
function normalizeEmail(email: string | null | undefined): string | null {
  return email?.trim().toLowerCase() ?? null;
}

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  // User operations (required for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  upsertUser(user: UpsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;
  
  // Driver Profile methods
  getDriverProfile(userId: string): Promise<DriverProfile | undefined>;
  getDriverProfileById(driverProfileId: string): Promise<DriverProfile | undefined>;
  createDriverProfile(profile: any): Promise<DriverProfile>;
  updateDriverProfile(id: string, updates: Partial<DriverProfile>): Promise<DriverProfile | undefined>;
  
  // Driver Vehicle methods
  getDriverVehicle(id: string): Promise<DriverVehicle | undefined>;
  getDriverVehicles(driverProfileId: string): Promise<DriverVehicle[]>;
  createDriverVehicle(vehicle: InsertDriverVehicle): Promise<DriverVehicle>;
  updateDriverVehicle(id: string, updates: UpdateDriverVehicle): Promise<DriverVehicle | undefined>;
  deleteDriverVehicle(id: string): Promise<boolean>;
  setPrimaryVehicle(driverProfileId: string, vehicleId: string): Promise<void>;
  
  // Driver Onboarding (atomic profile + vehicles creation)
  createDriverOnboarding(profile: any, vehicles: any[]): Promise<{ profile: DriverProfile; vehicles: DriverVehicle[] }>;
  
  // Delivery Request methods
  getDeliveryRequest(id: string): Promise<DeliveryRequest | undefined>;
  getOpenDeliveryRequests(): Promise<DeliveryRequest[]>;
  createDeliveryRequest(request: any): Promise<DeliveryRequest>;
  updateDeliveryRequest(id: string, updates: Partial<DeliveryRequest>): Promise<DeliveryRequest | undefined>;
  
  // Driver Route methods
  getDriverRoute(id: string): Promise<DriverRoute | undefined>;
  getActiveDriverRoutes(driverId: string): Promise<DriverRoute[]>;
  createDriverRoute(route: any): Promise<DriverRoute>;
  updateDriverRoute(id: string, updates: Partial<DriverRoute>): Promise<DriverRoute | undefined>;
  
  // Terms Acceptance methods
  createTermsAcceptance(acceptance: InsertTermsAcceptance): Promise<TermsAcceptance>;
  getUserTermsAcceptances(userId: string): Promise<TermsAcceptance[]>;
  
  // Admin methods - Totes
  getAllTotes(filters?: { status?: string; startDate?: Date; endDate?: Date }): Promise<DeliveryRequest[]>;
  getTote(id: string): Promise<DeliveryRequest | undefined>;
  updateTote(id: string, data: Partial<DeliveryRequest>): Promise<DeliveryRequest | undefined>;
  
  // Admin methods - Disputes
  getAllDisputes(): Promise<Dispute[]>;
  getDispute(id: string): Promise<Dispute | undefined>;
  createDispute(dispute: InsertDispute): Promise<Dispute>;
  updateDispute(id: string, updates: Partial<Dispute>): Promise<Dispute | undefined>;
  getDisputesForTote(toteId: string): Promise<Dispute[]>;
  
  // Messaging methods
  getMessagesForTote(toteId: string): Promise<Message[]>;
  createMessage(message: InsertMessage): Promise<Message>;
  markMessageAsRead(messageId: string): Promise<void>;
  
  // Grievance methods
  getAllGrievances(): Promise<Grievance[]>;
  getGrievance(id: string): Promise<Grievance | undefined>;
  createGrievance(grievance: InsertGrievance): Promise<Grievance>;
  updateGrievance(id: string, updates: Partial<Grievance>): Promise<Grievance | undefined>;
  getGrievancesForUser(userId: string): Promise<Grievance[]>;
  
  // Appeal methods
  getAppeal(id: string): Promise<Appeal | undefined>;
  createAppeal(appeal: InsertAppeal): Promise<Appeal>;
  updateAppeal(id: string, updates: Partial<Appeal>): Promise<Appeal | undefined>;
  getAppealsForDispute(disputeId: string): Promise<Appeal[]>;
  getAppealsForGrievance(grievanceId: string): Promise<Appeal[]>;
  
  // Evidence methods
  createEvidenceAttachment(evidence: InsertEvidenceAttachment): Promise<EvidenceAttachment>;
  getEvidenceForDispute(disputeId: string): Promise<EvidenceAttachment[]>;
  getEvidenceForGrievance(grievanceId: string): Promise<EvidenceAttachment[]>;
  getEvidenceForAppeal(appealId: string): Promise<EvidenceAttachment[]>;
  
  // Admin messaging methods
  createAdminMessage(message: InsertAdminMessage): Promise<AdminMessage>;
  getAdminMessagesForDispute(disputeId: string): Promise<AdminMessage[]>;
  getAdminMessagesForGrievance(grievanceId: string): Promise<AdminMessage[]>;
  getAdminMessagesForUser(userId: string): Promise<AdminMessage[]>;
  markAdminMessageAsRead(messageId: string): Promise<void>;
  
  // Real-time GPS tracking - Driver presence methods
  getDriverPresence(driverProfileId: string): Promise<DriverPresence | undefined>;
  // Atomically updates driver_presence (upsert status/radius) + driver_profiles.lastOnlineAt + lastHeartbeatAt
  updateDriverStatus(driverProfileId: string, data: UpdateDriverPresence): Promise<DriverPresence>;
  
  // Real-time GPS tracking - Driver location methods
  getDriverLocation(driverProfileId: string): Promise<DriverLocationSnapshot | undefined>;
  // Atomically upserts driver_location_snapshots + updates driver_presence.lastHeartbeatAt + driver_profiles.lastOnlineAt
  updateDriverLocation(driverProfileId: string, location: InsertDriverLocationSnapshot): Promise<void>;
  
  // Real-time GPS tracking - Query methods
  // Returns privacy-jittered driver pins filtered by heartbeat timeout (DRIVER_HEARTBEAT_TIMEOUT_MS)
  // Joins driver_presence + driver_location_snapshots with optional status/bounds filters
  listAvailableDrivers(filters?: { status?: string; bounds?: { north: number; south: number; east: number; west: number } }): Promise<PublicDriverPin[]>;
}


import { db } from "./db";
import { users, driverProfiles, driverVehicles, deliveryRequests, driverRoutes, termsAcceptances, disputes, messages, grievances, appeals, evidenceAttachments, adminMessages, driverPresence, driverLocationSnapshots } from "@shared/schema";
import { eq, and, isNull, gte, lte, gt, sql, asc, or } from "drizzle-orm";

export class DatabaseStorage implements IStorage {
  // User operations (required for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const normalizedEmail = normalizeEmail(email);
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail ?? ""));
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    const normalizedUser = {
      ...user,
      email: normalizeEmail(user.email)
    };
    const [newUser] = await db.insert(users).values(normalizedUser).returning();
    return newUser;
  }

  async upsertUser(user: UpsertUser): Promise<User> {
    const normalizedUser = {
      ...user,
      email: normalizeEmail(user.email)
    };
    const [upsertedUser] = await db
      .insert(users)
      .values(normalizedUser)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...normalizedUser,
          updatedAt: new Date(),
        },
      })
      .returning();
    return upsertedUser;
  }

  async updateUser(id: string, updates: Partial<User>): Promise<User | undefined> {
    const [updatedUser] = await db
      .update(users)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updatedUser;
  }

  // Driver Profile methods
  async getDriverProfile(userId: string): Promise<DriverProfile | undefined> {
    const [profile] = await db.select().from(driverProfiles).where(eq(driverProfiles.userId, userId));
    return profile;
  }

  async getDriverProfileById(driverProfileId: string): Promise<DriverProfile | undefined> {
    const [profile] = await db.select().from(driverProfiles).where(eq(driverProfiles.id, driverProfileId));
    return profile;
  }

  async createDriverProfile(profile: any): Promise<DriverProfile> {
    const [newProfile] = await db.insert(driverProfiles).values(profile).returning();
    return newProfile;
  }

  async updateDriverProfile(id: string, updates: Partial<DriverProfile>): Promise<DriverProfile | undefined> {
    const [updatedProfile] = await db
      .update(driverProfiles)
      .set(updates)
      .where(eq(driverProfiles.id, id))
      .returning();
    return updatedProfile;
  }

  // Driver Vehicle methods
  async getDriverVehicle(id: string): Promise<DriverVehicle | undefined> {
    const [vehicle] = await db.select().from(driverVehicles).where(eq(driverVehicles.id, id));
    return vehicle;
  }

  async getDriverVehicles(driverProfileId: string): Promise<DriverVehicle[]> {
    const { desc } = await import("drizzle-orm");
    return await db.select().from(driverVehicles)
      .where(eq(driverVehicles.driverProfileId, driverProfileId))
      .orderBy(desc(driverVehicles.isPrimary)); // Primary vehicles first
  }

  async createDriverVehicle(vehicle: InsertDriverVehicle): Promise<DriverVehicle> {
    const [newVehicle] = await db.insert(driverVehicles).values(vehicle).returning();
    return newVehicle;
  }

  async updateDriverVehicle(id: string, updates: UpdateDriverVehicle): Promise<DriverVehicle | undefined> {
    const [updatedVehicle] = await db
      .update(driverVehicles)
      .set(updates)
      .where(eq(driverVehicles.id, id))
      .returning();
    return updatedVehicle;
  }

  async deleteDriverVehicle(id: string): Promise<boolean> {
    const result = await db.delete(driverVehicles).where(eq(driverVehicles.id, id));
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async setPrimaryVehicle(driverProfileId: string, vehicleId: string): Promise<void> {
    // First, unset all primary flags for this driver
    await db
      .update(driverVehicles)
      .set({ isPrimary: false })
      .where(eq(driverVehicles.driverProfileId, driverProfileId));
    
    // Then set the specified vehicle as primary
    await db
      .update(driverVehicles)
      .set({ isPrimary: true })
      .where(eq(driverVehicles.id, vehicleId));
  }

  // Delivery Request methods
  async getDeliveryRequest(id: string): Promise<DeliveryRequest | undefined> {
    const [request] = await db.select().from(deliveryRequests).where(eq(deliveryRequests.id, id));
    return request;
  }

  async getOpenDeliveryRequests(): Promise<DeliveryRequest[]> {
    return await db.select().from(deliveryRequests).where(eq(deliveryRequests.status, "open"));
  }

  async createDeliveryRequest(request: any): Promise<DeliveryRequest> {
    const [newRequest] = await db.insert(deliveryRequests).values(request).returning();
    return newRequest;
  }

  async updateDeliveryRequest(id: string, updates: Partial<DeliveryRequest>): Promise<DeliveryRequest | undefined> {
    const [updatedRequest] = await db
      .update(deliveryRequests)
      .set(updates)
      .where(eq(deliveryRequests.id, id))
      .returning();
    return updatedRequest;
  }

  // Driver Route methods
  async getDriverRoute(id: string): Promise<DriverRoute | undefined> {
    const [route] = await db.select().from(driverRoutes).where(eq(driverRoutes.id, id));
    return route;
  }

  async getActiveDriverRoutes(driverId: string): Promise<DriverRoute[]> {
    return await db.select().from(driverRoutes).where(
      and(
        eq(driverRoutes.driverId, driverId),
        eq(driverRoutes.isActive, true)
      )
    );
  }

  async createDriverRoute(route: any): Promise<DriverRoute> {
    const [newRoute] = await db.insert(driverRoutes).values(route).returning();
    return newRoute;
  }

  async updateDriverRoute(id: string, updates: Partial<DriverRoute>): Promise<DriverRoute | undefined> {
    const [updatedRoute] = await db
      .update(driverRoutes)
      .set(updates)
      .where(eq(driverRoutes.id, id))
      .returning();
    return updatedRoute;
  }

  // Terms Acceptance methods
  async createTermsAcceptance(acceptance: InsertTermsAcceptance): Promise<TermsAcceptance> {
    const [newAcceptance] = await db.insert(termsAcceptances).values(acceptance).returning();
    return newAcceptance;
  }

  async getUserTermsAcceptances(userId: string): Promise<TermsAcceptance[]> {
    return await db.select().from(termsAcceptances).where(eq(termsAcceptances.userId, userId));
  }

  // Driver Onboarding (atomic profile + vehicles creation with rollback on failure)
  async createDriverOnboarding(profile: any, vehicles: any[]): Promise<{ profile: DriverProfile; vehicles: DriverVehicle[] }> {
    let createdProfile: DriverProfile | null = null;
    const createdVehicles: DriverVehicle[] = [];
    
    try {
      // Step 1: Create driver profile
      createdProfile = await this.createDriverProfile(profile);
      
      // Step 2: Create all vehicles
      for (const vehicle of vehicles) {
        const vehicleWithProfile = {
          ...vehicle,
          driverProfileId: createdProfile.id,
        };
        const createdVehicle = await this.createDriverVehicle(vehicleWithProfile);
        createdVehicles.push(createdVehicle);
      }

      // Mark the account as a driver
      await db.update(users).set({ isDriver: true }).where(eq(users.id, profile.userId));
      
      return { profile: createdProfile, vehicles: createdVehicles };
    } catch (error) {
      // Rollback: Delete any created vehicles and the profile
      for (const vehicle of createdVehicles) {
        await this.deleteDriverVehicle(vehicle.id);
      }
      
      if (createdProfile) {
        await db.delete(driverProfiles).where(eq(driverProfiles.id, createdProfile.id));
      }
      
      throw error; // Re-throw to let the route handler know it failed
    }
  }

  // Admin methods - Totes
  async getAllTotes(filters?: { status?: string; startDate?: Date; endDate?: Date }): Promise<DeliveryRequest[]> {
    const conditions = [];
    if (filters?.status) {
      conditions.push(eq(deliveryRequests.status, filters.status));
    }
    if (filters?.startDate) {
      conditions.push(gte(deliveryRequests.createdAt, filters.startDate));
    }
    if (filters?.endDate) {
      conditions.push(lte(deliveryRequests.createdAt, filters.endDate));
    }
    
    if (conditions.length > 0) {
      return await db.select().from(deliveryRequests).where(and(...conditions));
    }
    
    return await db.select().from(deliveryRequests);
  }

  async getTote(id: string): Promise<DeliveryRequest | undefined> {
    return this.getDeliveryRequest(id);
  }

  async updateTote(id: string, data: Partial<DeliveryRequest>): Promise<DeliveryRequest | undefined> {
    return this.updateDeliveryRequest(id, data);
  }

  // Admin methods - Disputes
  async getAllDisputes(): Promise<Dispute[]> {
    return await db.select().from(disputes);
  }

  async getDispute(id: string): Promise<Dispute | undefined> {
    const [dispute] = await db.select().from(disputes).where(eq(disputes.id, id));
    return dispute;
  }

  async createDispute(dispute: InsertDispute): Promise<Dispute> {
    const [newDispute] = await db.insert(disputes).values(dispute).returning();
    return newDispute;
  }

  async updateDispute(id: string, updates: Partial<Dispute>): Promise<Dispute | undefined> {
    const [updatedDispute] = await db
      .update(disputes)
      .set(updates)
      .where(eq(disputes.id, id))
      .returning();
    return updatedDispute;
  }

  async getDisputesForTote(toteId: string): Promise<Dispute[]> {
    return await db.select().from(disputes).where(eq(disputes.toteId, toteId));
  }

  // Messaging methods
  async getMessagesForTote(toteId: string): Promise<Message[]> {
    return await db
      .select()
      .from(messages)
      .where(eq(messages.toteId, toteId))
      .orderBy(asc(messages.createdAt));
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const [newMessage] = await db.insert(messages).values(message).returning();
    return newMessage;
  }

  async markMessageAsRead(messageId: string): Promise<void> {
    await db
      .update(messages)
      .set({ read: true, readAt: new Date() })
      .where(eq(messages.id, messageId));
  }

  // Grievance methods
  async getAllGrievances(): Promise<Grievance[]> {
    return await db.select().from(grievances);
  }

  async getGrievance(id: string): Promise<Grievance | undefined> {
    const [grievance] = await db.select().from(grievances).where(eq(grievances.id, id));
    return grievance;
  }

  async createGrievance(grievance: InsertGrievance): Promise<Grievance> {
    const [newGrievance] = await db.insert(grievances).values(grievance).returning();
    return newGrievance;
  }

  async updateGrievance(id: string, updates: Partial<Grievance>): Promise<Grievance | undefined> {
    const [updatedGrievance] = await db
      .update(grievances)
      .set(updates)
      .where(eq(grievances.id, id))
      .returning();
    return updatedGrievance;
  }

  async getGrievancesForUser(userId: string): Promise<Grievance[]> {
    return await db
      .select()
      .from(grievances)
      .where(
        or(
          eq(grievances.reportedBy, userId),
          eq(grievances.reportedAgainst, userId)
        )
      );
  }

  // Appeal methods
  async getAppeal(id: string): Promise<Appeal | undefined> {
    const [appeal] = await db.select().from(appeals).where(eq(appeals.id, id));
    return appeal;
  }

  async createAppeal(appeal: InsertAppeal): Promise<Appeal> {
    const [newAppeal] = await db.insert(appeals).values(appeal).returning();
    return newAppeal;
  }

  async updateAppeal(id: string, updates: Partial<Appeal>): Promise<Appeal | undefined> {
    const [updatedAppeal] = await db
      .update(appeals)
      .set(updates)
      .where(eq(appeals.id, id))
      .returning();
    return updatedAppeal;
  }

  async getAppealsForDispute(disputeId: string): Promise<Appeal[]> {
    return await db.select().from(appeals).where(eq(appeals.disputeId, disputeId));
  }

  async getAppealsForGrievance(grievanceId: string): Promise<Appeal[]> {
    return await db.select().from(appeals).where(eq(appeals.grievanceId, grievanceId));
  }

  // Evidence methods
  async createEvidenceAttachment(evidence: InsertEvidenceAttachment): Promise<EvidenceAttachment> {
    const [newEvidence] = await db.insert(evidenceAttachments).values(evidence).returning();
    return newEvidence;
  }

  async getEvidenceForDispute(disputeId: string): Promise<EvidenceAttachment[]> {
    return await db.select().from(evidenceAttachments).where(eq(evidenceAttachments.disputeId, disputeId));
  }

  async getEvidenceForGrievance(grievanceId: string): Promise<EvidenceAttachment[]> {
    return await db.select().from(evidenceAttachments).where(eq(evidenceAttachments.grievanceId, grievanceId));
  }

  async getEvidenceForAppeal(appealId: string): Promise<EvidenceAttachment[]> {
    return await db.select().from(evidenceAttachments).where(eq(evidenceAttachments.appealId, appealId));
  }

  // Admin message methods
  async createAdminMessage(message: InsertAdminMessage): Promise<AdminMessage> {
    const [newMessage] = await db.insert(adminMessages).values(message).returning();
    return newMessage;
  }

  async getAdminMessagesForDispute(disputeId: string): Promise<AdminMessage[]> {
    return await db.select().from(adminMessages).where(eq(adminMessages.disputeId, disputeId));
  }

  async getAdminMessagesForGrievance(grievanceId: string): Promise<AdminMessage[]> {
    return await db.select().from(adminMessages).where(eq(adminMessages.grievanceId, grievanceId));
  }

  async getAdminMessagesForUser(userId: string): Promise<AdminMessage[]> {
    return await db.select().from(adminMessages).where(eq(adminMessages.recipientId, userId));
  }

  async markAdminMessageAsRead(messageId: string): Promise<void> {
    await db
      .update(adminMessages)
      .set({ read: true, readAt: new Date() })
      .where(eq(adminMessages.id, messageId));
  }

  // Real-time GPS tracking - Driver presence methods
  async getDriverPresence(driverProfileId: string): Promise<DriverPresence | undefined> {
    const [presence] = await db
      .select()
      .from(driverPresence)
      .where(eq(driverPresence.driverProfileId, driverProfileId));
    return presence;
  }

  async updateDriverStatus(driverProfileId: string, data: UpdateDriverPresence): Promise<DriverPresence> {
    const now = new Date();
    
    // Atomically upsert driver_presence and update driver_profiles.lastOnlineAt in a transaction
    return await db.transaction(async (tx) => {
      // Fetch existing presence to preserve values not being updated
      const [existing] = await tx
        .select()
        .from(driverPresence)
        .where(eq(driverPresence.driverProfileId, driverProfileId));

      // Build the conflict update set object with only provided fields
      const conflictSet: any = {
        lastHeartbeatAt: now,
        updatedAt: now,
      };
      
      if (data.status !== undefined) {
        conflictSet.status = data.status;
      }
      
      if (data.pickupRadiusMiles !== undefined) {
        conflictSet.pickupRadiusMiles = data.pickupRadiusMiles;
      }

      // For INSERT, use existing values as defaults, or fallback to sensible defaults
      const [updatedPresence] = await tx
        .insert(driverPresence)
        .values({
          driverProfileId,
          status: data.status ?? existing?.status ?? "offline",
          pickupRadiusMiles: data.pickupRadiusMiles ?? existing?.pickupRadiusMiles ?? 25,
          lastHeartbeatAt: now,
        })
        .onConflictDoUpdate({
          target: driverPresence.driverProfileId,
          set: conflictSet,
        })
        .returning();

      // Update driver_profiles.lastOnlineAt
      await tx
        .update(driverProfiles)
        .set({ lastOnlineAt: now })
        .where(eq(driverProfiles.id, driverProfileId));

      return updatedPresence;
    });
  }

  // Real-time GPS tracking - Driver location methods
  async getDriverLocation(driverProfileId: string): Promise<DriverLocationSnapshot | undefined> {
    const [location] = await db
      .select()
      .from(driverLocationSnapshots)
      .where(eq(driverLocationSnapshots.driverProfileId, driverProfileId));
    return location;
  }

  async updateDriverLocation(driverProfileId: string, location: InsertDriverLocationSnapshot): Promise<void> {
    const now = new Date();
    
    // Atomically upsert location + update heartbeat + update lastOnlineAt in a transaction
    await db.transaction(async (tx) => {
      // Upsert location snapshot
      await tx
        .insert(driverLocationSnapshots)
        .values({
          driverProfileId,
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
          heading: location.heading,
          speed: location.speed,
        })
        .onConflictDoUpdate({
          target: driverLocationSnapshots.driverProfileId,
          set: {
            latitude: location.latitude,
            longitude: location.longitude,
            accuracy: location.accuracy,
            heading: location.heading,
            speed: location.speed,
            updatedAt: now,
          },
        });

      // Update heartbeat in driver_presence
      await tx
        .update(driverPresence)
        .set({ lastHeartbeatAt: now })
        .where(eq(driverPresence.driverProfileId, driverProfileId));

      // Update driver_profiles.lastOnlineAt
      await tx
        .update(driverProfiles)
        .set({ lastOnlineAt: now })
        .where(eq(driverProfiles.id, driverProfileId));
    });
  }

  // Real-time GPS tracking - Query methods
  async listAvailableDrivers(filters?: { status?: string; bounds?: { north: number; south: number; east: number; west: number } }): Promise<PublicDriverPin[]> {
    const heartbeatCutoff = new Date(Date.now() - DRIVER_HEARTBEAT_TIMEOUT_MS);
    
    // Build WHERE conditions array
    const conditions: any[] = [
      gt(driverPresence.lastHeartbeatAt, heartbeatCutoff)
    ];
    
    // Add status filter if provided
    if (filters?.status) {
      conditions.push(eq(driverPresence.status, filters.status as "offline" | "open_for_deliveries" | "actively_driving"));
    }
    
    // Add bounds filter if provided
    if (filters?.bounds) {
      const { north, south, east, west } = filters.bounds;
      conditions.push(
        lte(driverLocationSnapshots.latitude, north),
        gte(driverLocationSnapshots.latitude, south),
        lte(driverLocationSnapshots.longitude, east),
        gte(driverLocationSnapshots.longitude, west)
      );
    }
    
    // Join driver_presence + driver_location_snapshots + driver_profiles + users with single WHERE clause
    const results = await db
      .select({
        driverProfileId: driverPresence.driverProfileId,
        status: driverPresence.status,
        pickupRadiusMiles: driverPresence.pickupRadiusMiles,
        defaultPickupRadiusMiles: driverProfiles.defaultPickupRadiusMiles,
        latitude: driverLocationSnapshots.latitude,
        longitude: driverLocationSnapshots.longitude,
        accuracy: driverLocationSnapshots.accuracy,
        heading: driverLocationSnapshots.heading,
        speed: driverLocationSnapshots.speed,
        lastHeartbeatAt: driverPresence.lastHeartbeatAt,
        firstName: users.firstName,
        vehicleType: sql<string | null>`(
          SELECT vehicle_type 
          FROM driver_vehicles 
          WHERE driver_profile_id = ${driverPresence.driverProfileId} 
          LIMIT 1
        )`,
      })
      .from(driverPresence)
      .innerJoin(
        driverLocationSnapshots,
        eq(driverPresence.driverProfileId, driverLocationSnapshots.driverProfileId)
      )
      .innerJoin(
        driverProfiles,
        eq(driverPresence.driverProfileId, driverProfiles.id)
      )
      .innerJoin(
        users,
        eq(driverProfiles.userId, users.id)
      )
      .where(and(...conditions));

    // Apply privacy jitter to coordinates and coalesce pickupRadiusMiles
    return results.map((driver) => ({
      driverProfileId: driver.driverProfileId,
      status: driver.status,
      pickupRadiusMiles: driver.pickupRadiusMiles ?? driver.defaultPickupRadiusMiles ?? 25,
      latitude: driver.latitude + (Math.random() - 0.5) * 2 * LOCATION_PRIVACY_JITTER_DEGREES,
      longitude: driver.longitude + (Math.random() - 0.5) * 2 * LOCATION_PRIVACY_JITTER_DEGREES,
      accuracy: driver.accuracy,
      heading: driver.heading,
      speed: driver.speed,
      lastHeartbeatAt: driver.lastHeartbeatAt,
      firstName: driver.firstName,
      vehicleType: driver.vehicleType,
    }));
  }
}

export const storage = new DatabaseStorage();

