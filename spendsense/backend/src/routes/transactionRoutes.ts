import express from "express";
import { getTransactions, addTransaction, deleteTransaction, getFraudAlerts } from "../controllers/transactionController";
import { protect } from "../middleware/auth";

const router = express.Router();

router.route("/").get(protect, getTransactions).post(protect, addTransaction);
router.get("/fraud", protect, getFraudAlerts);
router.route("/:id").delete(protect, deleteTransaction);

export default router;
