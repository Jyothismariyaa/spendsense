import express from "express";
import { twilioWebhook } from "../controllers/webhookController";

const router = express.Router();

// Public webhook, no auth middleware
router.post("/twilio", twilioWebhook);

export default router;
