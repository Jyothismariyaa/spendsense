import express from "express";
import { registerUser, loginUser, updateProfile } from "../controllers/authController";
import { protect } from "../middleware/auth";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.put("/profile", protect, updateProfile);

export default router;
