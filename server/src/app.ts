import express from "express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import path from "node:path";
import { errorHandler, HttpError, requireAuth } from "./middleware";
import { authRoutes } from "./modules/auth/auth.routes";
import { taskRoutes } from "./modules/tasks/tasks.routes";
import { timeLogRoutes, timerRoutes } from "./modules/timeLogs/timeLogs.routes";
import { getSummary } from "./modules/summary/summary.controller";

export const app = express();

app.set("trust proxy", 1); // behind Render's proxy: real client IP for rate limiting
app.use(helmet());
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api/auth", authRoutes);
app.use("/api/tasks", requireAuth, taskRoutes);
app.use("/api/timer", requireAuth, timerRoutes);
app.use("/api/time-logs", requireAuth, timeLogRoutes);
app.get("/api/summary", requireAuth, getSummary);
app.use("/api", () => {
  throw new HttpError(404, "Route not found");
});

// In production the same server hosts the built React app, so cookies stay first-party.
const clientDist = path.resolve(__dirname, "../../client/dist");
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

app.use(errorHandler);
