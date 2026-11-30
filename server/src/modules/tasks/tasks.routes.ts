import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createTask, deleteTask, getTask, listTasks, suggest, updateTask } from "./tasks.controller";
import { startTimer } from "../timeLogs/timeLogs.controller";

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  keyGenerator: (req) => req.userId,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many AI suggestions, wait a minute" },
});

export const taskRoutes = Router()
  .get("/", listTasks)
  .post("/", createTask)
  .post("/suggest", aiLimiter, suggest)
  .get("/:id", getTask)
  .patch("/:id", updateTask)
  .delete("/:id", deleteTask)
  .post("/:id/timer/start", startTimer);
