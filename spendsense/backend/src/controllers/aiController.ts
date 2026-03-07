import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// @desc    Chat with AI Copilot
// @route   POST /api/ai/chat
// @access  Private
export const chatCopilot = async (req: AuthRequest, res: Response) => {
  try {
    const { prompt } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: "Missing prompt" });
    }

    // Fetch the user's transactions for context
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "desc" },
      take: 50, // Limit to last 50 for context window efficiency
    });

    const txContext = transactions.map(t => 
      `[${t.date.toISOString().split("T")[0]}] ${t.merchant} - ₹${t.amount} (${t.type}, ${t.category})`
    ).join("\n");

    const systemPrompt = `You are "SpendSense AI", a highly intelligent, Gen-Z financial copilot. Your job is to answer user queries about their money.
Here are their 50 most recent transactions:
${txContext || "No transactions yet."}

Respond directly, concisely, and use a friendly, slightly colloquial Gen-Z tone (but not overly cringey).
If they ask for calculations (e.g., "how much on food"), calculate the sum from the list and return it. Do not hallucinate transactions.`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 300,
    });

    res.json({ reply: response.choices[0].message?.content || "Sorry, I couldn't think of a response." });
  } catch (error: any) {
    console.error("Chat Copilot Error:", error);
    res.status(500).json({ error: "Failed to process chat query." });
  }
};

// @desc    Get an AI Roast
// @route   GET /api/ai/roast
// @access  Private
export const roastUser = async (req: AuthRequest, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "desc" },
      take: 30,
    });

    const txContext = transactions.map(t => 
      `[${t.date.toISOString().split("T")[0]}] ${t.merchant} - ₹${t.amount} (${t.category})`
    ).join("\n");

    const systemPrompt = `You are a ruthless, sarcastic, and hilarious Gen-Z financial advisor. You roast people for their bad spending habits.
Here are the user's most recent transactions:
${txContext || "They have no transactions. Roast them for being broke or not using the app."}

Analyze their spending patterns. Roast them hard but keep it funny and engaging. Under 3 sentences. Emphasize their most repeated or silliest purchase (like too much Zomato or Starbucks). DO NOT be polite.`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: "Tell me the harsh truth about my spending. Roast me." }
      ],
      temperature: 0.9,
      max_tokens: 200,
    });

    res.json({ roast: response.choices[0].message?.content });
  } catch (error: any) {
    console.error("Roast Error:", error);
    res.status(500).json({ error: "Failed to generate roast." });
  }
};
