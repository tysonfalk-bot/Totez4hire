// Beta test simulation: creates sign-in-able test customers and drivers and a
// set of trips at every stage (open, accepted, picked up, delivered, confirmed,
// cancelled), with chat messages, delivery history and ratings.
// Everything it creates uses ids starting with "sim-", so it can be re-run or
// cleared without touching real beta users.
import bcrypt from "bcrypt";
import { sql } from "drizzle-orm";
import { db } from "./db";
import {
  users,
  driverProfiles,
  driverVehicles,
  driverRoutes,
  totes,
  messages,
  ratings,
  deliveryHistory,
} from "@shared/schema";
import { lookupNevadaTown } from "./nevadaTowns";
import { avatarUrl } from "./avatars";

export const SIM_PASSWORD = "BetaTest2026";

const customers = [
  { id: "sim-customer-1", firstName: "Rosa", lastName: "Alvarez", email: "customer1@sim.totes4hire.test", city: "Fallon, NV" },
  { id: "sim-customer-2", firstName: "Dale", lastName: "Peterson", email: "customer2@sim.totes4hire.test", city: "Winnemucca, NV" },
  { id: "sim-customer-3", firstName: "Grace", lastName: "Kim", email: "customer3@sim.totes4hire.test", city: "Elko, NV" },
  { id: "sim-customer-4", firstName: "Marcus", lastName: "Reed", email: "customer4@sim.totes4hire.test", city: "Tonopah, NV" },
];

const drivers = [
  { id: "sim-driver-1", firstName: "Hank", lastName: "Morales", email: "driver1@sim.totes4hire.test", home: "Reno, NV", route: ["Reno, NV", "Fallon, NV"], vehicle: { make: "Ford", model: "F-150", year: 2019, vehicleType: "pickup" as const, color: "White" } },
  { id: "sim-driver-2", firstName: "Jenna", lastName: "Brooks", email: "driver2@sim.totes4hire.test", home: "Winnemucca, NV", route: ["Winnemucca, NV", "Reno, NV"], vehicle: { make: "Subaru", model: "Outback", year: 2021, vehicleType: "suv" as const, color: "Green" } },
  { id: "sim-driver-3", firstName: "Tom", lastName: "Nakamura", email: "driver3@sim.totes4hire.test", home: "Elko, NV", route: ["Elko, NV", "Reno, NV"], vehicle: { make: "Toyota", model: "Camry", year: 2018, vehicleType: "sedan" as const, color: "Silver" } },
  { id: "sim-driver-4", firstName: "Lena", lastName: "Ortiz", email: "driver4@sim.totes4hire.test", home: "Las Vegas, NV", route: ["Las Vegas, NV", "Tonopah, NV"], vehicle: { make: "Chevrolet", model: "Silverado", year: 2020, vehicleType: "pickup" as const, color: "Black" } },
  { id: "sim-driver-5", firstName: "Carlos", lastName: "Vega", email: "driver5@sim.totes4hire.test", home: "Carson City, NV", route: ["Carson City, NV", "Reno, NV"], vehicle: { make: "Honda", model: "CR-V", year: 2022, vehicleType: "suv" as const, color: "Blue" } },
  { id: "sim-driver-6", firstName: "Maya", lastName: "Patel", email: "driver6@sim.totes4hire.test", home: "Fernley, NV", route: ["Fernley, NV", "Reno, NV"], vehicle: { make: "Toyota", model: "RAV4", year: 2020, vehicleType: "suv" as const, color: "Red" } },
  { id: "sim-driver-7", firstName: "Bill", lastName: "Harper", email: "driver7@sim.totes4hire.test", home: "Ely, NV", route: ["Ely, NV", "Las Vegas, NV"], vehicle: { make: "Ram", model: "2500", year: 2017, vehicleType: "pickup" as const, color: "Gray" } },
  { id: "sim-driver-8", firstName: "Sofia", lastName: "Reyes", email: "driver8@sim.totes4hire.test", home: "Pahrump, NV", route: ["Pahrump, NV", "Las Vegas, NV"], vehicle: { make: "Nissan", model: "Rogue", year: 2021, vehicleType: "suv" as const, color: "White" } },
  { id: "sim-driver-9", firstName: "Gary", lastName: "Lund", email: "driver9@sim.totes4hire.test", home: "Hawthorne, NV", route: ["Hawthorne, NV", "Carson City, NV"], vehicle: { make: "Ford", model: "Ranger", year: 2019, vehicleType: "pickup" as const, color: "Tan" } },
  { id: "sim-driver-10", firstName: "Aisha", lastName: "Grant", email: "driver10@sim.totes4hire.test", home: "Mesquite, NV", route: ["Mesquite, NV", "Las Vegas, NV"], vehicle: { make: "Kia", model: "Telluride", year: 2023, vehicleType: "suv" as const, color: "Black" } },
  { id: "sim-driver-11", firstName: "Wes", lastName: "Dalton", email: "driver11@sim.totes4hire.test", home: "Battle Mountain, NV", route: ["Battle Mountain, NV", "Elko, NV"], vehicle: { make: "GMC", model: "Sierra", year: 2018, vehicleType: "pickup" as const, color: "Silver" } },
  { id: "sim-driver-12", firstName: "Nora", lastName: "Quinn", email: "driver12@sim.totes4hire.test", home: "Yerington, NV", route: ["Yerington, NV", "Reno, NV"], vehicle: { make: "Ford", model: "Escape", year: 2016, vehicleType: "suv" as const, color: "Green" } },
];

type Stage = "open" | "accepted" | "picked_up" | "in_transit" | "delivered" | "confirmed" | "cancelled";

const stageToEnum: Record<Stage, string> = {
  open: "requested",
  accepted: "driver_accepted",
  picked_up: "picked_up",
  in_transit: "en_route_dropoff",
  delivered: "awaiting_verification",
  confirmed: "verified",
  cancelled: "cancelled",
};

// [customer index, driver index or null, stage, pickup, dropoff, item, size, payment, days ago]
const trips: Array<[number, number | null, Stage, string, string, string, string, number, number]> = [
  [0, 0, "confirmed", "Reno, NV", "Fallon, NV", "Box of auto parts from NAPA", "medium", 25, 9],
  [0, 0, "confirmed", "Sparks, NV", "Fallon, NV", "Prescription pickup (sealed bag)", "small", 15, 6],
  [1, 1, "confirmed", "Reno, NV", "Winnemucca, NV", "Kitchen chairs (set of 4)", "large", 45, 8],
  [2, 2, "confirmed", "Reno, NV", "Elko, NV", "Laptop returned from repair shop", "small", 30, 5],
  [3, 3, "confirmed", "Las Vegas, NV", "Tonopah, NV", "Feed and garden supplies", "bulky", 60, 4],
  [1, 1, "delivered", "Reno, NV", "Winnemucca, NV", "Costco grocery run", "medium", 35, 1],
  [2, 2, "delivered", "Carson City, NV", "Elko, NV", "Court documents (sealed envelope)", "small", 20, 1],
  [0, 0, "in_transit", "Reno, NV", "Fallon, NV", "New tires (2)", "large", 40, 0],
  [3, 3, "picked_up", "Las Vegas, NV", "Tonopah, NV", "Hardware store order", "medium", 35, 0],
  [2, 2, "accepted", "Reno, NV", "Elko, NV", "Birthday cake (keep cool)", "medium", 30, 0],
  [1, 1, "accepted", "Reno, NV", "Winnemucca, NV", "Printer from Best Buy", "medium", 30, 0],
  [0, null, "open", "Carson City, NV", "Fallon, NV", "Mattress topper", "large", 35, 0],
  [1, null, "open", "Reno, NV", "Lovelock, NV", "Pet food (3 bags)", "bulky", 30, 0],
  [2, null, "open", "Reno, NV", "Elko, NV", "Phone from the carrier store", "small", 20, 0],
  [3, null, "open", "Las Vegas, NV", "Beatty, NV", "Small bookshelf", "large", 40, 0],
  [3, 3, "cancelled", "Las Vegas, NV", "Tonopah, NV", "Couch (changed plans)", "bulky", 70, 3],
  // More open requests along common routes, ready to be matched
  [0, null, "open", "Reno, NV", "Fernley, NV", "Space heater from Home Depot", "medium", 20, 0],
  [1, null, "open", "Reno, NV", "Carson City, NV", "Eyeglasses from the optometrist", "small", 15, 0],
  [2, null, "open", "Reno, NV", "Battle Mountain, NV", "Truck battery", "medium", 40, 0],
  [3, null, "open", "Las Vegas, NV", "Pahrump, NV", "Window AC unit", "large", 35, 0],
  [3, null, "open", "Las Vegas, NV", "Ely, NV", "Generator (sealed box)", "bulky", 75, 0],
  [0, null, "open", "Carson City, NV", "Hawthorne, NV", "Vet prescription for a dog", "small", 25, 0],
  [1, null, "open", "Las Vegas, NV", "Mesquite, NV", "Two car seats", "medium", 30, 0],
  [2, null, "open", "Elko, NV", "Battle Mountain, NV", "Box of school books", "medium", 20, 0],
  [0, null, "open", "Reno, NV", "Yerington, NV", "Irrigation parts", "medium", 30, 0],
  [1, null, "open", "Sparks, NV", "Fallon, NV", "Amazon locker pickup (2 boxes)", "medium", 25, 0],
  [3, null, "open", "Henderson, NV", "Tonopah, NV", "Solar panel (1)", "large", 60, 0],
  [2, null, "open", "Reno, NV", "Elko, NV", "Desktop computer", "medium", 45, 0],
  [0, null, "open", "Carson City, NV", "Reno, NV", "Return package to the UPS store", "small", 0, 0],
  // Past trips so every driver has reviews
  [0, 4, "confirmed", "Reno, NV", "Carson City, NV", "Office chair", "large", 25, 12],
  [1, 5, "confirmed", "Reno, NV", "Fernley, NV", "Groceries from WinCo", "medium", 20, 10],
  [2, 6, "confirmed", "Las Vegas, NV", "Ely, NV", "Replacement tractor part", "medium", 70, 14],
  [3, 7, "confirmed", "Las Vegas, NV", "Pahrump, NV", "Baby crib (boxed)", "large", 35, 7],
  [0, 8, "confirmed", "Carson City, NV", "Hawthorne, NV", "Medical supplies", "small", 30, 11],
  [1, 9, "confirmed", "Las Vegas, NV", "Mesquite, NV", "Flat-screen TV", "large", 40, 9],
  [2, 10, "confirmed", "Elko, NV", "Battle Mountain, NV", "Work boots and gear", "medium", 20, 13],
  [3, 11, "confirmed", "Reno, NV", "Yerington, NV", "Chicken feed (4 bags)", "bulky", 35, 8],
  [1, 4, "confirmed", "Carson City, NV", "Reno, NV", "Passport documents (sealed)", "small", 15, 5],
  [2, 6, "confirmed", "Ely, NV", "Las Vegas, NV", "Return to Costco", "medium", 50, 6],
  [3, null, "open", "Las Vegas, NV", "Caliente, NV", "Water heater", "bulky", 0, 0],
];

const driverReviews = [
  "Smooth delivery, would use again.",
  "Texted me when they picked it up and when they were close. Item arrived perfect.",
  "Saved me a 3 hour round trip. Friendly and right on time.",
  "Handled my fragile box with care. Highly recommend.",
  "Great communication, dropped it right where I asked.",
  "Was already heading my way and got it to me the same day. Fantastic.",
  "Super reliable. This is my go-to driver now.",
];
const customerReviews = [
  "Easy pickup, clear instructions.",
  "Item was ready and well packed. Pleasant to work with.",
  "Quick to respond and paid right away.",
  "Great directions to the drop-off. Would carry for them again.",
];

const chat: Record<Stage, Array<["c" | "d", string]>> = {
  open: [],
  cancelled: [["c", "Sorry, I have to cancel this one. Plans changed."], ["d", "No problem, thanks for letting me know."]],
  accepted: [["d", "Hi! I accepted your tote. I can grab it this afternoon."], ["c", "Great, thank you! It's ready at the counter under my name."]],
  picked_up: [["d", "Picked it up. Heading your way now."], ["c", "Awesome, thanks!"]],
  in_transit: [["d", "On the road, about an hour out."], ["c", "Perfect, I'll be home."]],
  delivered: [["d", "Dropped off at your front porch. Photo attached in the app."], ["c", "Got the notification, checking now."]],
  confirmed: [["d", "Delivered! Left it by the door as you asked."], ["c", "Got it, everything looks great. Thanks so much!"]],
};

/** Driving now (left 20 to 60 minutes ago), leaving in a few hours, or planned for tomorrow. */
function departureFor(i: number, now: number) {
  const hour = 60 * 60 * 1000;
  if (i % 3 === 0) return new Date(now - (20 + (i * 7) % 40) * 60 * 1000);
  if (i % 3 === 1) return new Date(now + (1 + (i % 4)) * hour);
  return new Date(now + (18 + (i % 5) * 2) * hour);
}

function coords(place: string) {
  return lookupNevadaTown(place) ?? { lat: 39.5296, lng: -119.8138 };
}

/** Removes everything the simulation created. */
export async function clearSimulation() {
  const toteTables = [
    "messages", "ratings", "delivery_history", "location_updates", "photo_uploads",
    "verification_events", "verification_photos", "evidence_attachments", "disputes",
    "grievances", "terms_acceptances",
  ];
  for (const t of toteTables) {
    // Some tables may not have every column; ignore those quietly.
    await db.execute(sql.raw(`DELETE FROM "${t}" WHERE tote_id LIKE 'sim-%'`)).catch(() => {});
  }
  await db.execute(sql`DELETE FROM ratings WHERE rater_id LIKE 'sim-%' OR ratee_id LIKE 'sim-%'`).catch(() => {});
  await db.execute(sql`DELETE FROM messages WHERE sender_id LIKE 'sim-%' OR recipient_id LIKE 'sim-%'`).catch(() => {});
  await db.execute(sql`DELETE FROM totes WHERE id LIKE 'sim-%'`);
  // Real requests a tester accepted while signed in as a test driver go back to open.
  await db.execute(sql`UPDATE totes SET driver_id = NULL, vehicle_id = NULL, status = 'open', tote_status = 'requested' WHERE driver_id LIKE 'sim-%'`);
  await db.execute(sql`DELETE FROM delivery_history WHERE driver_id LIKE 'sim-%'`);
  await db.execute(sql`DELETE FROM location_updates WHERE driver_id LIKE 'sim-%'`);
  await db.execute(sql`DELETE FROM verification_photos WHERE driver_id LIKE 'sim-%'`).catch(() => {});
  await db.execute(sql`DELETE FROM driver_routes WHERE driver_id LIKE 'sim-%'`);
  for (const t of ["driver_presence", "driver_location_snapshots", "driver_filter_preferences"]) {
    await db.execute(sql.raw(`DELETE FROM "${t}" WHERE driver_profile_id LIKE 'sim-%'`));
  }
  await db.execute(sql`DELETE FROM driver_vehicles WHERE driver_profile_id LIKE 'sim-%'`);
  await db.execute(sql`DELETE FROM driver_profiles WHERE id LIKE 'sim-%'`);
  await db.execute(sql`DELETE FROM users WHERE id LIKE 'sim-%'`);
}

/** Creates (or re-creates) the full simulation. */
export async function runSimulation() {
  await clearSimulation();

  const passwordHash = await bcrypt.hash(SIM_PASSWORD, 10);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const placeholderPhoto = "/favicon.png";

  for (const c of customers) {
    await db.insert(users).values({
      id: c.id, email: c.email, firstName: c.firstName, lastName: c.lastName,
      passwordHash, emailVerified: true, isDriver: false, profileImageUrl: avatarUrl(c.id),
    });
  }

  const profileIds: string[] = [];
  const vehicleIds: string[] = [];
  for (let i = 0; i < drivers.length; i++) {
    const d = drivers[i];
    const userId = `${d.id}-user`;
    const profileId = d.id;
    const vehicleId = `${d.id}-vehicle`;
    await db.insert(users).values({
      id: userId, email: d.email, firstName: d.firstName, lastName: d.lastName,
      passwordHash, emailVerified: true, isDriver: true, profileImageUrl: avatarUrl(profileId),
    });
    await db.insert(driverProfiles).values({
      id: profileId,
      userId,
      vehicleInfo: `${d.vehicle.year} ${d.vehicle.make} ${d.vehicle.model}`,
      phoneNumber: `775-555-01${10 + i}`,
      profilePhotoUrl: avatarUrl(profileId),
      licensePhotoFrontUrl: placeholderPhoto,
      licensePhotoBackUrl: placeholderPhoto,
      verificationPhotoUrl: placeholderPhoto,
      licenseVerified: true,
      insuranceAcknowledged: true,
      insuranceAcknowledgedAt: new Date(),
      motivations: ["help_pay_gas", "help_neighbors"],
      homeCity: d.home,
      routePatternType: "regular_routes",
      regularRoutes: [`${d.route[0]} to ${d.route[1]}`],
      rating: 4.8,
      reviewCount: 0,
      totesCompleted: 0,
    } as any);
    await db.insert(driverVehicles).values({
      id: vehicleId, driverProfileId: profileId, ...d.vehicle,
      hasPickupBed: d.vehicle.vehicleType === "pickup",
    } as any);
    const a = coords(d.route[0]);
    const b = coords(d.route[1]);
    await db.insert(driverRoutes).values({
      id: `${d.id}-route`, driverId: profileId, routeType: "regular", vehicleId,
      startLocation: d.route[0], startLat: a.lat, startLng: a.lng,
      endLocation: d.route[1], endLat: b.lat, endLng: b.lng,
      departureAt: departureFor(i, now), isActive: true,
    } as any);
    // Show every test driver as online, positioned at the start of their route.
    // The heartbeat is set ahead so they stay online for the life of the test data.
    await db.execute(sql`
      INSERT INTO driver_presence (driver_profile_id, status, pickup_radius_miles, last_heartbeat_at)
      VALUES (${profileId}, ${i % 3 === 0 ? "actively_driving" : i % 3 === 1 ? "open_for_deliveries" : "offline"}, 30, now() + interval '30 days')
    `);
    await db.execute(sql`
      INSERT INTO driver_location_snapshots (driver_profile_id, latitude, longitude, updated_at)
      VALUES (${profileId}, ${a.lat + 0.01 * ((i % 5) - 2)}, ${a.lng + 0.01 * ((i % 4) - 1.5)}, now())
    `);
    profileIds.push(profileId);
    vehicleIds.push(vehicleId);
  }

  const counts: Record<string, number> = {};
  const completedByDriver: Record<string, number> = {};

  for (let n = 0; n < trips.length; n++) {
    const [ci, di, stage, pickup, dropoff, item, size, pay, daysAgo] = trips[n];
    const id = `sim-tote-${String(n + 1).padStart(2, "0")}`;
    const c = customers[ci];
    const d = di === null ? null : drivers[di];
    const created = new Date(now - daysAgo * day - 3 * 60 * 60 * 1000);
    const p = coords(pickup);
    const q = coords(dropoff);
    const reached = (s: Stage) => {
      const order: Stage[] = ["open", "accepted", "picked_up", "in_transit", "delivered", "confirmed"];
      return stage !== "cancelled" && order.indexOf(stage) >= order.indexOf(s);
    };
    const t = (hours: number) => new Date(created.getTime() + hours * 60 * 60 * 1000);

    await db.insert(totes).values({
      id,
      requesterId: c.id,
      requesterName: `${c.firstName} ${c.lastName}`,
      requesterEmail: c.email,
      pickupCity: pickup,
      pickupAddress: "Main store counter",
      pickupLat: p.lat, pickupLng: p.lng,
      pickupLocation: pickup,
      dropoffCity: dropoff,
      dropoffAddress: "Front porch",
      dropoffLat: q.lat, dropoffLng: q.lng,
      dropoffLocation: dropoff,
      dropoffExactAddress: `123 Sample St, ${dropoff}`,
      itemDescription: item,
      itemSize: size,
      urgency: "standard",
      pickupTimeRange: "Flexible, today or tomorrow",
      paymentAmount: pay > 0 ? pay : null,
      status: stage,
      toteStatus: stageToEnum[stage],
      driverId: d && stage !== "cancelled" ? d.id : null,
      vehicleId: d && stage !== "cancelled" ? `${d.id}-vehicle` : null,
      acceptedAt: reached("accepted") ? t(1) : null,
      pickedUpAt: reached("picked_up") ? t(2) : null,
      deliveredAt: reached("delivered") ? t(4) : null,
      driverVerifiedAt: reached("delivered") ? t(4) : null,
      requesterAcknowledgedAt: reached("confirmed") ? t(5) : null,
      verificationComplete: reached("confirmed"),
      deliveryPhotoUrl: reached("delivered") ? placeholderPhoto : null,
      deliveryMethod: reached("delivered") ? "unattended_dropoff" : null,
      createdAt: created,
    } as any);
    counts[stage] = (counts[stage] ?? 0) + 1;

    if (d) {
      const driverUserId = `${d.id}-user`;
      const lines = chat[stage];
      for (let k = 0; k < lines.length; k++) {
        const [who, content] = lines[k];
        await db.insert(messages).values({
          toteId: id,
          senderId: who === "c" ? c.id : driverUserId,
          recipientId: who === "c" ? driverUserId : c.id,
          content,
          read: true,
          createdAt: t(1 + k * 0.5),
        });
      }
      if (reached("delivered")) {
        await db.insert(deliveryHistory).values({
          driverId: d.id, toteId: id, completedAt: t(4),
          earnings: pay, miles: 8 + n, minutes: 15 + n * 2,
          rating: reached("confirmed") ? 5 : null,
        });
        completedByDriver[d.id] = (completedByDriver[d.id] ?? 0) + 1;
      }
      if (reached("confirmed")) {
        await db.insert(ratings).values({
          toteId: id, raterId: c.id, rateeId: driverUserId, stars: n % 3 === 0 ? 4 : 5,
          positiveAttributes: [["timely", "friendly"], ["careful", "great communication"], ["on time", "careful", "friendly"]][n % 3],
          comment: driverReviews[n % driverReviews.length], createdAt: t(5),
        });
        await db.insert(ratings).values({
          toteId: id, raterId: driverUserId, rateeId: c.id, stars: 5,
          positiveAttributes: ["responsive"], comment: customerReviews[n % customerReviews.length], createdAt: t(5),
        });
      }
    }
  }

  for (const [profileId, done] of Object.entries(completedByDriver)) {
    await db.execute(sql`UPDATE driver_profiles SET totes_completed = ${done}, review_count = ${done} WHERE id = ${profileId}`);
  }

  return simulationSummary(counts);
}

/** Test account list, plus whether the simulation is currently loaded. */
export async function simulationStatus() {
  const r: any = await db.execute(sql`SELECT status, count(*)::int AS n FROM totes WHERE id LIKE 'sim-%' GROUP BY status`);
  const rows: any[] = r.rows ?? r;
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.status] = row.n;
  return { loaded: rows.length > 0, ...simulationSummary(counts) };
}

function simulationSummary(counts: Record<string, number>) {
  return {
    password: SIM_PASSWORD,
    customers: customers.map((c) => ({ userId: c.id, name: `${c.firstName} ${c.lastName}`, email: c.email, photo: avatarUrl(c.id) })),
    drivers: drivers.map((d) => ({ userId: `${d.id}-user`, profileId: d.id, name: `${d.firstName} ${d.lastName}`, email: d.email, route: d.route.join(" to "), photo: avatarUrl(d.id) })),
    trips: counts,
  };
}
