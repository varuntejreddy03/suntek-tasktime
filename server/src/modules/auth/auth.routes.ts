import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../../middleware";
import { login, logout, me, signup } from "./auth.controller";

const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, try again in a few minutes" },
});

export const authRoutes = Router()
  .post("/signup", credentialLimiter, signup)
  .post("/login", credentialLimiter, login)
  .post("/logout", logout)
  .get("/me", requireAuth, me);
