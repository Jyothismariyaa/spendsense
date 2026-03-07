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
    const { prompt, messages } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: "Missing prompt" });
    }

    // Fetch the user's transactions and profile for context
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    
    let profileContext = "";
    if (user?.profileType) {
      profileContext = `The user is a ${user.profileType}. You MUST tailor your financial advice specifically to their demographic (e.g., mention student loans/dorm life if a student).`;
    } else {
      profileContext = `CRITICAL: The user has NOT set their demographic profile (student, professional, freelancer, adult). Ask them nicely what category describes them so you can better help them.`;
    }

    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "desc" },
      take: 50, // Limit to last 50 for context window efficiency
    });

    const txContext = transactions.map(t => 
      `[${t.date.toISOString().split("T")[0]}] ${t.merchant} - ₹${t.amount} (${t.type}, ${t.category})`
    ).join("\n");

    const systemPrompt = `You are "SpendSense AI", a highly intelligent, Gen-Z financial copilot. Your job is to answer user queries about their money.
${profileContext}

Here are their 50 most recent transactions:
${txContext || "No transactions yet."}

Respond directly, concisely, and use a friendly, slightly colloquial Gen-Z tone (but not overly cringey).
If they ask for calculations (e.g., "how much on food"), calculate the sum from the list and return it. Do not hallucinate transactions.`;

    let chatMessages = messages || [{ role: "user", content: prompt }];
    
    // Prepend system prompt to conversation history
    const finalMessages = [
      { role: "system", content: systemPrompt },
      ...chatMessages.map((m: any) => ({ role: m.role, content: m.content }))
    ];

    const tools = [
      {
        type: "function",
        function: {
          name: "set_user_profile",
          description: "Sets the user's demographic profile type to personalize future advice. Call this ONLY when the user explicitly tells you their demographic (e.g., student, professional, freelancer, adult).",
          parameters: {
            type: "object",
            properties: {
              profileType: {
                type: "string",
                enum: ["student", "professional", "freelancer", "adult"]
              }
            },
            required: ["profileType"]
          }
        }
      }
    ];

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: finalMessages as any,
      tools: tools as any,
      tool_choice: "auto",
      temperature: 0.7,
      max_tokens: 300,
    });

    const responseMessage = response.choices[0].message;

    if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
      const toolCall = responseMessage.tool_calls[0];
      if (toolCall.function.name === "set_user_profile") {
        const args = JSON.parse(toolCall.function.arguments);
        await prisma.user.update({
          where: { id: req.user.id },
          data: { profileType: args.profileType }
        });
        return res.json({ reply: `Got it! I've updated your profile to '${args.profileType}' and will tailor all future advice to you. What do you want to analyze first?` });
      }
    }

    res.json({ reply: responseMessage.content || "Sorry, I couldn't think of a response." });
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
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const profileContext = user?.profileType ? `The user is a ${user.profileType}. Their lifestyle matches this demographic. Incorporate this stereotype strictly into your roast.` : "";

    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "desc" },
      take: 30,
    });

    const txContext = transactions.map(t => 
      `[${t.date.toISOString().split("T")[0]}] ${t.merchant} - ₹${t.amount} (${t.category})`
    ).join("\n");

    const systemPrompt = `You are a ruthless, sarcastic, and hilarious Gen-Z financial advisor. You roast people for their bad spending habits.
${profileContext}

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
