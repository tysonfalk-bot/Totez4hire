import { db } from "./db";
import { users, driverProfiles, driverVehicles, totes, driverRoutes, driverPresence, driverLocationSnapshots } from "@shared/schema";
import { sql } from "drizzle-orm";
import { fileURLToPath } from "url";

// Nevada-relevant historical figures and celebrities for test data
const nevadaNames = [
  { firstName: "Mark", lastName: "Twain", email: "mark.twain@nevada.test" },
  { firstName: "Kit", lastName: "Carson", email: "kit.carson@nevada.test" },
  { firstName: "John", lastName: "Frémont", email: "john.fremont@nevada.test" },
  { firstName: "Sarah", lastName: "Winnemucca", email: "sarah.winnemucca@nevada.test" },
  { firstName: "Wyatt", lastName: "Earp", email: "wyatt.earp@nevada.test" },
  { firstName: "Roy", lastName: "Horn", email: "roy.horn@nevada.test" },
  { firstName: "Abraham", lastName: "Lincoln", email: "abe.lincoln@nevada.test" },
  { firstName: "Andre", lastName: "Agassi", email: "andre.agassi@nevada.test" },
  { firstName: "Howard", lastName: "Hughes", email: "howard.hughes@nevada.test" },
  { firstName: "William", lastName: "Stewart", email: "william.stewart@nevada.test" },
];

export async function seedNevadaTestData() {
  console.log("🎰 Seeding Nevada test data...");

  try {
    // Clear existing driver presence and location snapshots to get fresh timestamps
    await db.delete(driverLocationSnapshots);
    await db.delete(driverPresence);
    console.log("✅ Cleared existing driver presence and location snapshots");

    // Create requester users (10 Nevada-relevant names)
    const requesterUsers = await Promise.all(
      nevadaNames.map(async (person, idx) => {
        const user = {
          id: `nevada-requester-${idx + 1}`,
          email: person.email,
          firstName: person.firstName,
          lastName: person.lastName,
          profileImageUrl: null,
          isDriver: false,
        };
        await db.insert(users).values(user).onConflictDoNothing();
        return user;
      })
    );
    console.log("✅ Created 10 Nevada requester users");

    // Create driver users (12 drivers with different vehicle types)
    const driverUserData = [
      { id: "nv-driver-1", email: "driver1@nevada.test", firstName: "Lucas", lastName: "Martinez", vehicleType: "sedan" },
      { id: "nv-driver-2", email: "driver2@nevada.test", firstName: "Emma", lastName: "Rodriguez", vehicleType: "suv" },
      { id: "nv-driver-3", email: "driver3@nevada.test", firstName: "James", lastName: "Wilson", vehicleType: "pickup" },
      { id: "nv-driver-4", email: "driver4@nevada.test", firstName: "Olivia", lastName: "Chen", vehicleType: "sedan" },
      { id: "nv-driver-5", email: "driver5@nevada.test", firstName: "Noah", lastName: "Thompson", vehicleType: "suv" },
      { id: "nv-driver-6", email: "driver6@nevada.test", firstName: "Sophia", lastName: "Garcia", vehicleType: "pickup" },
      { id: "nv-driver-7", email: "driver7@nevada.test", firstName: "Liam", lastName: "Anderson", vehicleType: "sedan" },
      { id: "nv-driver-8", email: "driver8@nevada.test", firstName: "Ava", lastName: "Taylor", vehicleType: "suv" },
      { id: "nv-driver-9", email: "driver9@nevada.test", firstName: "Ethan", lastName: "Moore", vehicleType: "pickup" },
      { id: "nv-driver-10", email: "driver10@nevada.test", firstName: "Mason", lastName: "Davis", vehicleType: "sedan" },
      { id: "nv-driver-11", email: "driver11@nevada.test", firstName: "Isabella", lastName: "Miller", vehicleType: "suv" },
      { id: "nv-driver-12", email: "driver12@nevada.test", firstName: "Jackson", lastName: "Brown", vehicleType: "pickup" },
    ];

    for (const driver of driverUserData) {
      await db.insert(users).values({
        id: driver.id,
        email: driver.email,
        firstName: driver.firstName,
        lastName: driver.lastName,
        isDriver: true,
      }).onConflictDoNothing();
    }
    console.log("✅ Created 12 driver users");

    // Create driver profiles with multi-vehicle support
    const profilesData = [];
    for (let idx = 0; idx < driverUserData.length; idx++) {
      const driver = driverUserData[idx];
      const profile = {
        id: `nv-profile-${idx + 1}`,
        userId: driver.id,
        vehicleInfo: `${driver.vehicleType} driver`, // Legacy field
        phoneNumber: `775-555-${String(idx + 1).padStart(4, '0')}`,
        profilePhotoUrl: `/test-assets/driver-${idx + 1}.jpg`,
        licensePhotoFrontUrl: `/test-assets/license-front-${idx + 1}.jpg`,
        licensePhotoBackUrl: `/test-assets/license-back-${idx + 1}.jpg`,
        verificationPhotoUrl: `/test-assets/verification-${idx + 1}.jpg`,
        licenseVerified: true,
        insuranceAcknowledged: true,
        rating: 4.5 + (idx * 0.05),
        reviewCount: 10 + (idx * 5),
        totesCompleted: 15 + (idx * 3),
        homeCity: "Reno, NV", // Confidential
        routePatternType: idx < 3 ? ("regular_routes" as const) : ("flexible_frequent" as const),
        geographicScope: "regional" as const,
        defaultStatus: idx < 5 ? ("open_for_deliveries" as const) : ("offline" as const),
        defaultPickupRadiusMiles: 25,
        gpsEnabled: idx < 6,
      };
      await db.insert(driverProfiles).values(profile).onConflictDoNothing();
      profilesData.push({ ...profile, vehicleType: driver.vehicleType });
    }
    console.log("✅ Created 12 driver profiles");

    // Create vehicles for each driver (3 sedans, 3 SUVs, 3 pickups)
    for (let i = 0; i < profilesData.length; i++) {
      const profile = profilesData[i];
      const vehicleData: any = {
        id: `nv-vehicle-${i + 1}`,
        driverProfileId: profile.id,
        make: profile.vehicleType === "sedan" ? "Toyota" : profile.vehicleType === "suv" ? "Honda" : "Ford",
        model: profile.vehicleType === "sedan" ? "Camry" : profile.vehicleType === "suv" ? "CR-V" : "F-150",
        year: 2020 + (i % 4),
        color: ["Silver", "Blue", "Red", "Black", "White"][i % 5],
        vehicleType: profile.vehicleType as any,
        isActive: true,
        isPrimary: true,
      };

      if (profile.vehicleType === "pickup") {
        vehicleData.hasPickupBed = true;
        vehicleData.bedSize = "standard";
        vehicleData.capabilities = ["large_items", "building_materials", "outdoor_equipment"];
      } else if (profile.vehicleType === "suv") {
        vehicleData.capabilities = ["medium_boxes", "large_items", "temperature_sensitive"];
      } else {
        vehicleData.capabilities = ["small_packages", "medium_boxes"];
      }

      await db.insert(driverVehicles).values(vehicleData).onConflictDoNothing();
    }
    console.log("✅ Created 12 vehicles (4 sedans, 4 SUVs, 4 pickups)");

    // Create 10 delivery requests with Nevada locations and relevant items
    const nevadaTotes = [
      {
        id: "nv-tote-1",
        requesterId: requesterUsers[0].id, // Mark Twain
        requesterName: "Mark T.",
        pickupCity: "Virginia City, NV",
        pickupAddress: "Historic Main Street",
        pickupLat: 39.3097,
        pickupLng: -119.6497,
        pickupDisplayName: "Virginia City Historic District",
        dropoffCity: "Carson City, NV",
        dropoffAddress: "Nevada State Capitol",
        dropoffLat: 39.1638,
        dropoffLng: -119.7674,
        dropoffDisplayName: "Nevada State Capitol Building",
        itemDescription: "Antique typewriter for museum donation",
        itemSize: "medium",
        urgency: "standard",
        paymentAmount: 50,
        toteStatus: "requested",
      },
      {
        id: "nv-tote-2",
        requesterId: requesterUsers[1].id, // Kit Carson
        requesterName: "Kit C.",
        pickupCity: "Fallon, NV",
        pickupAddress: "Churchill County Museum",
        pickupLat: 39.4738,
        pickupLng: -118.7773,
        pickupDisplayName: "Churchill County Museum, Fallon",
        dropoffCity: "Reno, NV",
        dropoffAddress: "University of Nevada",
        dropoffLat: 39.5449,
        dropoffLng: -119.8144,
        dropoffDisplayName: "UNR Campus, Reno",
        itemDescription: "Historic saddle and riding gear for exhibition",
        itemSize: "large",
        urgency: "urgent",
        paymentAmount: 100,
        toteStatus: "requested",
      },
      {
        id: "nv-tote-3",
        requesterId: requesterUsers[2].id, // John Frémont
        requesterName: "John F.",
        pickupCity: "Elko, NV",
        pickupAddress: "Western Folklife Center",
        pickupLat: 40.8324,
        pickupLng: -115.7631,
        pickupDisplayName: "Western Folklife Center, Elko",
        dropoffCity: "Las Vegas, NV",
        dropoffAddress: "Fremont Street Experience",
        dropoffLat: 36.1699,
        dropoffLng: -115.1398,
        dropoffDisplayName: "Fremont Street, Las Vegas",
        itemDescription: "Surveying equipment and maps collection",
        itemSize: "medium",
        urgency: "standard",
        paymentAmount: 75,
        toteStatus: "driver_accepted",
        driverId: profilesData[0].id,
        vehicleId: "nv-vehicle-1",
      },
      {
        id: "nv-tote-4",
        requesterId: requesterUsers[3].id, // Sarah Winnemucca
        requesterName: "Sarah W.",
        pickupCity: "Pyramid Lake, NV",
        pickupAddress: "Pyramid Lake Paiute Tribe Museum",
        pickupLat: 40.0588,
        pickupLng: -119.6041,
        pickupDisplayName: "Pyramid Lake Museum",
        dropoffCity: "Reno, NV",
        dropoffAddress: "Nevada Historical Society",
        dropoffLat: 39.5297,
        dropoffLng: -119.8181,
        dropoffDisplayName: "Nevada Historical Society, Reno",
        itemDescription: "Traditional Paiute artifacts and educational materials",
        itemSize: "small",
        urgency: "standard",
        paymentAmount: 45,
        toteStatus: "picked_up",
        driverId: profilesData[1].id,
        vehicleId: "nv-vehicle-2",
      },
      {
        id: "nv-tote-5",
        requesterId: requesterUsers[4].id, // Wyatt Earp
        requesterName: "Wyatt E.",
        pickupCity: "Tonopah, NV",
        pickupAddress: "Mizpah Hotel",
        pickupLat: 38.0672,
        pickupLng: -117.2303,
        pickupDisplayName: "Historic Mizpah Hotel, Tonopah",
        dropoffCity: "Goldfield, NV",
        dropoffAddress: "Goldfield Historical Society",
        dropoffLat: 37.7083,
        dropoffLng: -117.2356,
        dropoffDisplayName: "Goldfield Historical Society",
        itemDescription: "Vintage sheriff badges and western memorabilia",
        itemSize: "small",
        urgency: "standard",
        paymentAmount: 60,
        toteStatus: "requested",
      },
      {
        id: "nv-tote-6",
        requesterId: requesterUsers[5].id, // Roy Horn
        requesterName: "Roy H.",
        pickupCity: "Las Vegas, NV",
        pickupAddress: "The Mirage Hotel",
        pickupLat: 36.1215,
        pickupLng: -115.1744,
        pickupDisplayName: "The Mirage, Las Vegas Strip",
        dropoffCity: "Las Vegas, NV",
        dropoffAddress: "Secret Garden Habitat",
        dropoffLat: 36.1247,
        dropoffLng: -115.1729,
        dropoffDisplayName: "Secret Garden, Las Vegas",
        itemDescription: "Stage props and magic show equipment",
        itemSize: "bulky",
        urgency: "same-day",
        paymentAmount: 120,
        toteStatus: "requested",
      },
      {
        id: "nv-tote-7",
        requesterId: requesterUsers[6].id, // Abraham Lincoln
        requesterName: "Abraham L.",
        pickupCity: "Ely, NV",
        pickupAddress: "Nevada Northern Railway Museum",
        pickupLat: 39.2472,
        pickupLng: -114.8853,
        pickupDisplayName: "Nevada Northern Railway, Ely",
        dropoffCity: "Carson City, NV",
        dropoffAddress: "Nevada State Museum",
        dropoffLat: 39.1549,
        dropoffLng: -119.7665,
        dropoffDisplayName: "Nevada State Museum, Carson City",
        itemDescription: "Historical documents from Nevada Territory era",
        itemSize: "small",
        urgency: "urgent",
        paymentAmount: 85,
        toteStatus: "en_route_dropoff",
        driverId: profilesData[2].id,
        vehicleId: "nv-vehicle-3",
      },
      {
        id: "nv-tote-8",
        requesterId: requesterUsers[7].id, // Andre Agassi
        requesterName: "Andre A.",
        pickupCity: "Las Vegas, NV",
        pickupAddress: "Andre Agassi Prep Academy",
        pickupLat: 36.1699,
        pickupLng: -115.1000,
        pickupDisplayName: "Andre Agassi Prep Academy",
        dropoffCity: "Henderson, NV",
        dropoffAddress: "Tennis Courts Complex",
        dropoffLat: 36.0395,
        dropoffLng: -114.9817,
        dropoffDisplayName: "Henderson Tennis Complex",
        itemDescription: "Tennis equipment and trophies for youth program",
        itemSize: "medium",
        urgency: "standard",
        paymentAmount: 40,
        toteStatus: "requested",
      },
      {
        id: "nv-tote-9",
        requesterId: requesterUsers[8].id, // Howard Hughes
        requesterName: "Howard H.",
        pickupCity: "Las Vegas, NV",
        pickupAddress: "Hughes Center",
        pickupLat: 36.1290,
        pickupLng: -115.1625,
        pickupDisplayName: "Hughes Center, Paradise",
        dropoffCity: "Boulder City, NV",
        dropoffAddress: "Boulder City Airport",
        dropoffLat: 35.9475,
        dropoffLng: -114.8611,
        dropoffDisplayName: "Boulder City Municipal Airport",
        itemDescription: "Aviation blueprints and technical documents",
        itemSize: "medium",
        urgency: "standard",
        paymentAmount: 70,
        toteStatus: "requested",
      },
      {
        id: "nv-tote-10",
        requesterId: requesterUsers[9].id, // William Stewart
        requesterName: "William S.",
        pickupCity: "Austin, NV",
        pickupAddress: "Stokes Castle",
        pickupLat: 39.4933,
        pickupLng: -117.0669,
        pickupDisplayName: "Stokes Castle, Austin",
        dropoffCity: "Virginia City, NV",
        dropoffAddress: "Fourth Ward School Museum",
        dropoffLat: 39.3099,
        dropoffLng: -119.6486,
        dropoffDisplayName: "Fourth Ward School, Virginia City",
        itemDescription: "Nevada silver mining historical records",
        itemSize: "small",
        urgency: "standard",
        paymentAmount: 55,
        toteStatus: "requested",
      },
    ] as const;

    for (const tote of nevadaTotes) {
      await db.insert(totes).values(tote as any).onConflictDoNothing();
    }
    console.log("✅ Created 10 Nevada-themed delivery requests");

    // Create 8 active driver routes with polylines (includes 3 highway routes)
    const routes = [
      {
        id: "nv-route-1",
        driverId: profilesData[0].id,
        vehicleId: "nv-vehicle-1",
        routeType: "one_time_immediate" as const,
        startLocation: "Reno, NV",
        startLat: 39.5296,
        startLng: -119.8138,
        endLocation: "Carson City, NV",
        endLat: 39.1638,
        endLng: -119.7674,
        departureAt: sql`NOW()`,
      },
      {
        id: "nv-route-2",
        driverId: profilesData[1].id,
        vehicleId: "nv-vehicle-2",
        routeType: "one_time_immediate" as const,
        startLocation: "Fallon, NV",
        startLat: 39.4738,
        startLng: -118.7773,
        endLocation: "Reno, NV",
        endLat: 39.5296,
        endLng: -119.8138,
        departureAt: sql`NOW()`,
      },
      {
        id: "nv-route-3",
        driverId: profilesData[2].id,
        vehicleId: "nv-vehicle-3",
        routeType: "regular" as const,
        startLocation: "Elko, NV",
        startLat: 40.8324,
        startLng: -115.7631,
        endLocation: "Ely, NV",
        endLat: 39.2472,
        endLng: -114.8853,
        departureAt: sql`NOW()`,
      },
      {
        id: "nv-route-4",
        driverId: profilesData[3].id,
        vehicleId: "nv-vehicle-4",
        routeType: "one_time_scheduled" as const,
        startLocation: "Las Vegas, NV",
        startLat: 36.1699,
        startLng: -115.1398,
        endLocation: "Henderson, NV",
        endLat: 36.0395,
        endLng: -114.9817,
        departureAt: sql`NOW() + INTERVAL '30 minutes'`,
      },
      {
        id: "nv-route-5",
        driverId: profilesData[4].id,
        vehicleId: "nv-vehicle-5",
        routeType: "one_time_immediate" as const,
        startLocation: "Tonopah, NV",
        startLat: 38.0672,
        startLng: -117.2303,
        endLocation: "Las Vegas, NV",
        endLat: 36.1699,
        endLng: -115.1398,
        departureAt: sql`NOW()`,
      },
      {
        id: "nv-route-6",
        driverId: profilesData[9].id,
        vehicleId: "nv-vehicle-10",
        routeType: "one_time_immediate" as const,
        startLocation: "Fallon, NV",
        startLat: 39.4738,
        startLng: -118.7773,
        endLocation: "Ely, NV",
        endLat: 39.2472,
        endLng: -114.8853,
        departureAt: sql`NOW()`,
      },
      {
        id: "nv-route-7",
        driverId: profilesData[10].id,
        vehicleId: "nv-vehicle-11",
        routeType: "one_time_immediate" as const,
        startLocation: "Wendover, NV",
        startLat: 40.7371,
        startLng: -114.0375,
        endLocation: "Reno, NV",
        endLat: 39.5296,
        endLng: -119.8138,
        departureAt: sql`NOW()`,
      },
      {
        id: "nv-route-8",
        driverId: profilesData[11].id,
        vehicleId: "nv-vehicle-12",
        routeType: "one_time_immediate" as const,
        startLocation: "Carson City, NV",
        startLat: 39.1638,
        startLng: -119.7674,
        endLocation: "Beatty, NV",
        endLat: 36.9085,
        endLng: -116.7592,
        departureAt: sql`NOW()`,
      },
    ];

    for (const route of routes) {
      await db.insert(driverRoutes).values(route as any).onConflictDoNothing();
    }
    console.log("✅ Created 8 active driver routes (including 3 highway routes)");

    // Create driver presence for active drivers (including 3 highway drivers)
    for (let i = 0; i < 6; i++) {
      const profile = profilesData[i];
      const status = i < 3 ? "actively_driving" as const : i < 5 ? "open_for_deliveries" as const : "offline" as const;
      const lat = i < 3 ? 39.5296 + (i * 0.1) : undefined;
      const lng = i < 3 ? -119.8138 + (i * 0.1) : undefined;
      
      await db.insert(driverPresence).values({
        driverProfileId: profile.id,
        status,
        pickupRadiusMiles: 25,
      } as any).onConflictDoNothing();

      // Create location snapshot for actively driving drivers
      if (lat && lng) {
        await db.insert(driverLocationSnapshots).values({
          driverProfileId: profile.id,
          latitude: lat,
          longitude: lng,
          accuracy: 10,
          speed: 55,
          heading: 90,
        } as any).onConflictDoNothing();
      }
    }

    // Add highway drivers with specific positions
    // Driver 10: Highway 50 (Fallon → Ely) - positioned near Austin, NV
    await db.insert(driverPresence).values({
      driverProfileId: profilesData[9].id,
      status: "actively_driving" as const,
      pickupRadiusMiles: 30,
    } as any).onConflictDoNothing();

    await db.insert(driverLocationSnapshots).values({
      driverProfileId: profilesData[9].id,
      latitude: 39.4933,
      longitude: -117.0669,
      accuracy: 10,
      speed: 65,
      heading: 90,
    } as any).onConflictDoNothing();

    // Driver 11: I-80 (Wendover → Reno) - positioned near Winnemucca, NV
    await db.insert(driverPresence).values({
      driverProfileId: profilesData[10].id,
      status: "actively_driving" as const,
      pickupRadiusMiles: 30,
    } as any).onConflictDoNothing();

    await db.insert(driverLocationSnapshots).values({
      driverProfileId: profilesData[10].id,
      latitude: 40.9730,
      longitude: -117.7357,
      accuracy: 10,
      speed: 70,
      heading: 270,
    } as any).onConflictDoNothing();

    // Driver 12: Highway 95 (Carson City → Beatty) - positioned near Tonopah, NV
    await db.insert(driverPresence).values({
      driverProfileId: profilesData[11].id,
      status: "actively_driving" as const,
      pickupRadiusMiles: 30,
    } as any).onConflictDoNothing();

    await db.insert(driverLocationSnapshots).values({
      driverProfileId: profilesData[11].id,
      latitude: 38.0672,
      longitude: -117.2303,
      accuracy: 10,
      speed: 60,
      heading: 180,
    } as any).onConflictDoNothing();

    console.log("✅ Created driver presence for 9 drivers (including 3 highway drivers)");

    console.log("🎰 Nevada test data seeding complete!");
    return {
      requesters: requesterUsers.length,
      drivers: driverUserData.length,
      vehicles: driverUserData.length,
      totes: nevadaTotes.length,
      routes: routes.length,
    };
  } catch (error) {
    console.error("❌ Error seeding Nevada test data:", error);
    throw error;
  }
}

