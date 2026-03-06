import express from "express";
import { sseHandler } from "../controllers/eventController";

const router = express.Router();

// Route: GET /api/events
router.get("/", sseHandler);

export default router;
