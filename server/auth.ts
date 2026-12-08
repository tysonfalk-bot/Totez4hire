// Session-based email/password auth (replaces Replit OAuth).
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import MemoryStore from "memorystore";
import type { Express, RequestHandler } from "express";
import { storage } from "./storage";
import { pool } from "./db";

const isProduction = process.env.NODE_ENV === "production";
let sessionMiddleware: RequestHandler | null = null;

export function getSession(): RequestHandler {
  if (sessionMiddleware) return sessionMiddleware;
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week

  const secret = process.env.SESSION_SECRET;
  if (!secret && isProduction) {
    throw new Error("SESSION_SECRET must be set in production");
  }

  let store: session.Store;
  if (process.env.DATABASE_URL) {
    const PgStore = connectPgSimple(session);
    store = new PgStore({ pool: pool as any, tableName: "sessions", createTableIfMissing: true, ttl: sessionTtl / 1000 });
  } else {
    const MemStore = MemoryStore(session);
    store = new MemStore({ checkPeriod: sessionTtl });
  }

  sessionMiddleware = session({
    secret: secret || "dev-only-secret-change-me",
    store,
    resave: false,
    saveUninitialized: false,
    name: "t4h.sid",
    cookie: {
      httpOnly: true,
      secure: isProduction && process.env.COOKIE_SECURE !== "false",
      sameSite: "lax",
      maxAge: sessionTtl,
    },
  });
  return sessionMiddleware;
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  // Expose the signed-in user in the shape older route code expects (req.user.claims.sub).
  app.use((req: any, _res, next) => {
    if (req.session?.userId) {
      req.user = { claims: { sub: req.session.userId }, id: req.session.userId };
    }
    req.isAuthenticated = () => Boolean(req.session?.userId);
    next();
  });
}

export const isAuthenticated: RequestHandler = (req: any, res, next) => {
  if (req.session?.userId) return next();
  return res.status(401).json({ message: "Unauthorized" });
};

export const isAdmin: RequestHandler = async (req: any, res, next) => {
  if (req.session?.isAdminAuthenticated === true) return next();
  if (!req.session?.userId) return res.status(401).json({ message: "Unauthorized" });
  try {
    const dbUser = await storage.getUser(req.session.userId);
    if (!dbUser) return res.status(401).json({ message: "User not found" });
    if (!dbUser.isAdmin) return res.status(403).json({ message: "Forbidden: Admin access required" });
    return next();
  } catch (error) {
    console.error("Admin check error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
