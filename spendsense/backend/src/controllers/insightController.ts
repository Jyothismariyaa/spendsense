import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";
import { OpenAI } from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// @desc    Generate new insights and personality based on transactions
// @route   POST /api/insights/generate
// @access  Private
export const generateInsights = async (req: AuthRequest, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "asc" },
    });

    if (transactions.length === 0) {
      return res.status(400).json({ error: "Not enough data to generate insights." });
    }

    // Summarize category totals
    const categoryTotals = transactions.reduce((acc: any, t) => {
      if (t.type === "expense") {
        acc[t.category] = (acc[t.category] || 0) + t.amount;
      }
      return acc;
    }, {});

    const summaryText = Object.entries(categoryTotals)
      .map(([cat, amount]) => `${cat}: ₹${amount}`)
      .join(", ");

    // AI Prompt
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: `You are a fun, Gen-Z financial advisor. Analyze the user's spending data and assign them a "Money Personality" (e.g., Midnight Swiggy Warrior, Cafe Hopper, Impulse Shopper, Financial Monk). 
          Also provide a 2 sentence insight on their spending habit.
          Return ONLY valid JSON like: { "personality": "...", "insight": "..." }`
        },
        { 
          role: "user", 
          content: `My spending totals: ${summaryText}` 
        }
      ],
      temperature: 0.7,
    });

    const aiResult = JSON.parse(response.choices[0].message?.content || "{}");

    // Save to DB
    const newInsight = await prisma.insight.create({
      data: {
        userId: req.user.id,
        type: "personality",
        content: JSON.stringify({
          personality: aiResult.personality || "Undefined",
          insight: aiResult.insight || "Keep tracking to learn your habits!",
          categoryTotals,
        }),
      },
    });

    res.status(201).json(newInsight);
  } catch (error: any) {
    console.error("Insight generation error", error);
    res.status(500).json({ error: error.message });
  }
};

// @desc    Get latest insights
// @route   GET /api/insights
// @access  Private
export const getInsights = async (req: AuthRequest, res: Response) => {
  try {
    const latestInsight = await prisma.insight.findFirst({
      where: { userId: req.user.id, type: "personality" },
      orderBy: { createdAt: "desc" },
    });

    res.json(latestInsight);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
