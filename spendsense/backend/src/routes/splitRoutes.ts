import express from "express";
import { createSplit, getSplits, markMemberPaid } from "../controllers/splitController";
import { protect } from "../middleware/auth";

const router = express.Router();

router.route("/").post(protect, createSplit).get(protect, getSplits);
router.put("/members/:id/pay", protect, markMemberPaid);

export default router;
