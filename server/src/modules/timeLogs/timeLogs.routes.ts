import { Router } from "express";
import {
  activeTimer,
  createTimeLog,
  deleteTimeLog,
  listTimeLogs,
  stopTimer,
  updateTimeLog,
} from "./timeLogs.controller";

export const timerRoutes = Router().get("/active", activeTimer).post("/stop", stopTimer);

export const timeLogRoutes = Router()
  .get("/", listTimeLogs)
  .post("/", createTimeLog)
  .patch("/:id", updateTimeLog)
  .delete("/:id", deleteTimeLog);
