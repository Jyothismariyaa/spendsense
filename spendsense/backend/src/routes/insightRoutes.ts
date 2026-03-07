import express from "express";
import { generateInsights, getInsights, generateGoalPlan } from "../controllers/insightController";
import { protect } from "../middleware/auth";

const router = express.Router();

router.get("/", protect, getInsights);
router.post("/generate", protect, generateInsights);
router.post("/goal-plan", protect, generateGoalPlan);

export default router;
