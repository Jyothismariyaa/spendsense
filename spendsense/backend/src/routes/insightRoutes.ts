import express from "express";
import { generateInsights, getInsights, generateGoalPlan, getLifeEvents, getPassiveTracking, evaluateRadarSpend } from "../controllers/insightController";
import { protect } from "../middleware/auth";

const router = express.Router();

router.get("/", protect, getInsights);
router.post("/generate", protect, generateInsights);
router.post("/goal-plan", protect, generateGoalPlan);
router.get("/life-events", protect, getLifeEvents);
router.get("/passive-tracking", protect, getPassiveTracking);
router.post("/radar", protect, evaluateRadarSpend);

export default router;
