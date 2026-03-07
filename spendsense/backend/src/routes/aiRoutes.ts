import express from "express";
import { protect } from "../middleware/auth";
import { chatCopilot, roastUser } from "../controllers/aiController";

const router = express.Router();

router.post("/chat", protect, chatCopilot);
router.get("/roast", protect, roastUser); // We'll stub this out for now as well

export default router;
