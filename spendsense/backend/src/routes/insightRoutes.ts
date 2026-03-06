import express from "express";
import { generateInsights, getInsights } from "../controllers/insightController";
import { protect } from "../middleware/auth";

const router = express.Router();

router.get("/", protect, getInsights);
router.post("/generate", protect, generateInsights);

export default router;
