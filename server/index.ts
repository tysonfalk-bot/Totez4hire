import "express-async-errors";
import express, { type Request, Response, NextFunction } from "express";
import compression from "compression";
import helmet from "helmet";
import path from "path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { db, pool } from "./db";
import { ensureUploadDir } from "./fileStorage";

const app = express();
app.disable("x-powered-by");
app.use(
  helmet({
    // The SPA loads map tiles and images from third-party hosts; a strict CSP would break them.
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

app.get("/healthz", async (_req, res) => {
  try {
    await pool.query("select 1");
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    if (req.path.startsWith("/api")) {
      log(`${req.method} ${req.path} ${res.statusCode} in ${Date.now() - start}ms`);
    }
  });
  next();
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
});

(async () => {
  if (process.env.SKIP_MIGRATIONS !== "true") {
    const migrationsFolder = path.resolve(process.cwd(), "migrations");
    log(`running database migrations from ${migrationsFolder}`);
    await migrate(db, { migrationsFolder });
  }
  await ensureUploadDir();

  const server = await registerRoutes(app);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    console.error(err);
    if (res.headersSent) return;
    res.status(status).json({ message: status >= 500 ? "Something went wrong. Please try again." : err.message });
  });

  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen({ port, host: "0.0.0.0" }, () => {
    log(`serving on port ${port}`);
  });
})().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
