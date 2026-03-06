import express from "express";
import multer from "multer";
import { uploadScreenshot, quickAddText } from "../controllers/uploadController";
import { protect } from "../middleware/auth";

const router = express.Router();

// Setup Multer to use memory storage
const storage = multer.memoryStorage();
const upload = multer({ storage });

router.post("/screenshot", protect, upload.single("image"), uploadScreenshot);
router.post("/text", protect, quickAddText);

export default router;
