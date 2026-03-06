import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";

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
      where: { id: req.params.id },
    });

    if (!transaction) {
      return res.status(404).json({ error: "Transaction not found" });
    }

    // Make sure user owns the transaction
    if (transaction.userId !== req.user.id) {
      return res.status(401).json({ error: "Not authorized" });
    }

    await prisma.transaction.delete({
      where: { id: req.params.id },
    });

    res.json({ id: req.params.id });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
