import express from "express";
import multer from "multer";
import { createSplit, getSplits, markMemberPaid, ocrReceipt, saveAndNotifySplit, verifyPhoneNumber } from "../controllers/splitController";
import { protect } from "../middleware/auth";

const router = express.Router();
const storage = multer.memoryStorage();
const upload = multer({ storage });

router.route("/").post(protect, createSplit).get(protect, getSplits);
router.post("/ocr", protect, upload.single("receipt"), ocrReceipt);
router.post("/notify", protect, saveAndNotifySplit);
router.post("/verify", protect, verifyPhoneNumber);
router.put("/members/:id/pay", protect, markMemberPaid);

export default router;
