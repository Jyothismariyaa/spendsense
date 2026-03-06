import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";
import { extractTextFromImage } from "../ocr/tesseract";
import { parseTransactionText } from "../ai/openai";

// @desc    Upload screenshot and auto-log transaction
// @route   POST /api/upload/screenshot
// @access  Private
export const uploadScreenshot = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Please upload an image file" });
    }

    // 1. Extract text via Tesseract
    const extractedText = await extractTextFromImage(req.file.buffer);
    
    // 2. Parse text via OpenAI
    const aiData = await parseTransactionText(extractedText);

    if (!aiData.amount || !aiData.category) {
      return res.status(400).json({ error: "Could not clearly parse transaction from image" });
    }

    // 3. Save to database
    const transaction = await prisma.transaction.create({
      data: {
        userId: req.user.id,
        merchant: aiData.merchant || "Unknown",
        amount: parseFloat(aiData.amount),
        category: aiData.category || "Others",
        type: aiData.type || "expense",
        source: "screenshot",
        date: new Date(),
        description: "Auto-generated from screenshot",
      },
    });

    res.status(201).json({
      message: "Transaction logged successfully",
      transaction,
      rawTextFound: extractedText.substring(0, 100) + "..."
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Quick text add via AI
// @route   POST /api/upload/text
// @access  Private
export const quickAddText = async (req: AuthRequest, res: Response) => {
  try {
    const { text } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: "Please provide transaction text" });
    }

    // 1. Parse text via OpenAI
    const aiData = await parseTransactionText(text);

    if (!aiData.amount || !aiData.category) {
      return res.status(400).json({ error: "Could not clearly parse transaction details" });
    }

    // 2. Save to database
    const transaction = await prisma.transaction.create({
      data: {
        userId: req.user.id,
        merchant: aiData.merchant || "Unknown",
        amount: parseFloat(aiData.amount),
        category: aiData.category || "Others",
        type: aiData.type || "expense",
        source: "manual-ai",
        date: new Date(),
        description: text,
      },
    });

    res.status(201).json(transaction);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
