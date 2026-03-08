import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";
import { broadcastEvent } from "./eventController";

// @desc    Get all transactions for logged in user
// @route   GET /api/transactions
// @access  Private
export const getTransactions = async (req: AuthRequest, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "desc" },
    });
    res.json(transactions);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Add a manual transaction
// @route   POST /api/transactions
// @access  Private
export const addTransaction = async (req: AuthRequest, res: Response) => {
  try {
    const { amount, category, description, merchant, type, paymentMethod, date } = req.body;

    if (!amount || !category) {
      return res.status(400).json({ error: "Amount and category are required" });
    }

    const transaction = await prisma.transaction.create({
      data: {
        userId: req.user.id,
        amount: parseFloat(amount),
        category,
        description: description || "",
        merchant: merchant || "",
        type: type || "expense",
        paymentMethod: paymentMethod || "UPI",
        source: "manual",
        date: date ? new Date(date) : new Date(),
      },
    });

    // Broadcast event so Radar and local dashboards auto-update
    broadcastEvent("new_transaction", transaction);

    res.status(201).json(transaction);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Delete a transaction
// @route   DELETE /api/transactions/:id
// @access  Private
export const deleteTransaction = async (req: AuthRequest, res: Response) => {
  try {
    const transaction = await prisma.transaction.findUnique({
      where: { id: req.params.id as string },
    });

    if (!transaction) {
      return res.status(404).json({ error: "Transaction not found" });
    }

    // Make sure user owns the transaction
    if (transaction.userId !== req.user.id) {
      return res.status(401).json({ error: "Not authorized" });
    }

    await prisma.transaction.delete({
      where: { id: req.params.id as string },
    });

    res.json({ id: req.params.id });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Get Fraud / Anomaly Alerts
// @route   GET /api/transactions/fraud
// @access  Private
export const getFraudAlerts = async (req: AuthRequest, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id, type: "expense" },
      orderBy: { date: "desc" },
      take: 50,
    });

    const alerts: string[] = [];

    // 1. Check for duplicates (same amount, same merchant, within 24 hours)
    for (let i = 0; i < transactions.length; i++) {
      for (let j = i + 1; j < transactions.length; j++) {
        const tx1 = transactions[i];
        const tx2 = transactions[j];

        // Break early if the time gap is more than 24 hours (array is sorted desc)
        const timeDiff = Math.abs(tx1.date.getTime() - tx2.date.getTime());
        if (timeDiff > 24 * 60 * 60 * 1000) break;

        if (tx1.amount === tx2.amount && tx1.merchant && tx2.merchant && tx1.merchant.toLowerCase() === tx2.merchant.toLowerCase()) {
          alerts.push(`Duplicate payment detected: ₹${tx1.amount} to ${tx1.merchant} within 24 hours.`);
          break;
        }
      }
    }

    // 2. Check for suspicious high amounts
    for (const tx of transactions) {
      if (tx.amount > 20000) {
        alerts.push(`Suspicious payment request: ₹${tx.amount} to ${tx.merchant} is unusually high.`);
      }
    }

    const uniqueAlerts = [...new Set(alerts)];
    res.json({ alerts: uniqueAlerts });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
