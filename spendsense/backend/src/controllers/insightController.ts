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
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const profileContext = user?.profileType ? `The user falls into the '${user.profileType}' demographic. Tailor the specific "Money Personality" and behavioral patterns to this.` : "";

    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id },
      orderBy: { date: "asc" },
    });

    if (transactions.length === 0) {
      return res.status(400).json({ error: "Not enough data to generate insights." });
    }

    // Calculate Mathematical Projections
    let totalSpent = 0;
    const firstTxDate = new Date(transactions[0].date);
    const lastTxDate = new Date(transactions[transactions.length - 1].date);
    let daysDiff = (lastTxDate.getTime() - firstTxDate.getTime()) / (1000 * 3600 * 24);
    if (daysDiff < 1) daysDiff = 1; // Prevent infinity

    for (const t of transactions) {
      if (t.type === "expense") totalSpent += t.amount;
    }

    const dailyRunRate = totalSpent / daysDiff;
    const yearlyPrediction = dailyRunRate * 365;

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
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are a fun, cynical Gen-Z financial advisor. Analyze the user's spending data.
${profileContext}
1. Assign them a hilarious "Money Personality" (e.g., Midnight Swiggy Warrior, Cafe Hopper, Subscription Zombie, Budget Ninja).
2. Roast them in 1 short, punchy sentence. No pleasantries.
3. Give a data-driven behavioral insight (e.g., "You spend 42% of your money on food"). Do the math yourself based on the totals provided.
Return ONLY valid JSON: { "personality": "...", "roast": "...", "behavior": "..." }`
        },
        { 
          role: "user", 
          content: `My spending totals over the last ${Math.ceil(daysDiff)} days: ${summaryText}. Total spent: ₹${totalSpent}.` 
        }
      ],
      temperature: 0.8,
    });

    const aiResult = JSON.parse(response.choices[0].message?.content || "{}");

    // Save to DB
    const newInsight = await prisma.insight.create({
      data: {
        userId: req.user.id,
        type: "personality",
        content: JSON.stringify({
          personality: aiResult.personality || "Undefined",
          roast: aiResult.roast,
          behavior: aiResult.behavior,
          yearlyPrediction,
          totalSpent,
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

// @desc    Generate an AI saving plan for a specific goal
// @route   POST /api/insights/goal-plan
// @access  Private
export const generateGoalPlan = async (req: AuthRequest, res: Response) => {
  try {
    const { goalName, targetAmount, months } = req.body;

    if (!goalName || !targetAmount || !months) {
      return res.status(400).json({ error: "Please provide goalName, targetAmount, and months." });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const profileContext = user?.profileType ? `The user is a ${user.profileType}. Suggest exactly what they should do based on that profile (e.g. cut subscriptions, limit campus food deliveries, get more freelance clients).` : "";

    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id, type: "expense" },
      orderBy: { date: "desc" },
      take: 100,
    });

    const categoryTotals = transactions.reduce((acc: any, t) => {
      acc[t.category] = (acc[t.category] || 0) + t.amount;
      return acc;
    }, {});

    const summaryText = Object.entries(categoryTotals)
      .map(([cat, amount]) => `${cat}: ₹${amount}`)
      .join(", ");

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are a strict but helpful Gen-Z financial planner. 
          The user wants to save up for a specific goal.
          ${profileContext}
          Based on their recent category spending, give them exactly 3 actionable, specific steps to reach their goal.
          Return ONLY valid JSON in this format: 
          { 
            "monthlyTarget": "Number, how much they need to save per month",
            "steps": ["Step 1", "Step 2", "Step 3"] 
          }`
        },
        { 
          role: "user", 
          content: `My Goal: Buy ${goalName} costing ₹${targetAmount} in ${months} months.
          My recent spending: ${summaryText || "No data yet."}` 
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
    });

    const aiResult = JSON.parse(response.choices[0].message?.content || "{}");
    
    res.json(aiResult);
  } catch (error: any) {
    console.error("Goal Plan error", error);
    res.status(500).json({ error: error.message });
  }
};

// @desc    Predict Life Events from transactions
// @route   GET /api/insights/life-events
// @access  Private
export const getLifeEvents = async (req: AuthRequest, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id, type: "expense" },
      orderBy: { date: "desc" },
      take: 100,
    });

    if (transactions.length < 5) {
      return res.json({ events: [] });
    }

    const txContext = transactions.map(t => 
      `[${t.date.toISOString().split("T")[0]}] ${t.merchant}: ₹${t.amount} (${t.category})`
    ).join("\n");

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are an AI that predicts upcoming life events (like trips, festivals, exams, shifting houses) based on recent transaction behaviors.
          Analyze these transactions. Look for clues (e.g., flight/train tickets usually mean an upcoming trip, textbook purchases mean exams).
          If you detect a likely upcoming event, generate a "micro-budget" recommendation for them.
          Return ONLY valid JSON:
          {
            "events": [
              {
                "eventName": "Name of predicted event (e.g. Goa Trip)",
                "clue": "Which transactions gave it away",
                "recommendedBudget": "Suggested amount to save (number)",
                "advice": "1 short sentence of advice"
              }
            ]
          }`
        },
        { 
          role: "user", 
          content: txContext
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
    });

    const aiResult = JSON.parse(response.choices[0].message?.content || "{\"events\":[]}");
    res.json(aiResult);
  } catch (error: any) {
    console.error("Life Events error", error);
    res.status(500).json({ error: error.message });
  }
};

// @desc    Passive Tracking Detector
// @route   GET /api/insights/passive-tracking
// @access  Private
export const getPassiveTracking = async (req: AuthRequest, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id, type: "expense" },
      orderBy: { date: "desc" },
      take: 200,
    });

    if (transactions.length < 5) {
      return res.json({ subscriptions: [], unusual: [] });
    }

    const txContext = transactions.map(t => 
      `[${t.date.toISOString().split("T")[0]}] ${t.merchant}: ₹${t.amount} (Source: ${t.source || 'unknown'})`
    ).join("\n");

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are a "Invisible Expense Detector" AI. Look through all these transactions spanning multiple sources (SMS, WhatsApp, Manual).
          Your job is to:
          1. Detect likely "subscriptions": recurring same amounts to the same merchant.
          2. Detect "unusual" anomalies: a huge random spike or a duplicate charge.
          Return ONLY valid JSON:
          {
            "subscriptions": [
              { "merchant": "Merchant Name", "amount": Number, "frequency": "Monthly/Yearly/Weekly" }
            ],
            "unusual": [
              { "merchant": "Merchant Name", "amount": Number, "reason": "Why it looks suspicious" }
            ]
          }`
        },
        { 
          role: "user", 
          content: txContext
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
    });

    const aiResult = JSON.parse(response.choices[0].message?.content || "{\"subscriptions\":[],\"unusual\":[]}");
    res.json(aiResult);
  } catch (error: any) {
    console.error("Passive Tracking error", error);
    res.status(500).json({ error: error.message });
  }
};

// @desc    Evaluate Real-Time Purchase (Smart Spend Radar)
// @route   POST /api/insights/radar
// @access  Private
export const evaluateRadarSpend = async (req: AuthRequest, res: Response) => {
  try {
    const { location, plannedAmount } = req.body;

    if (!location || !plannedAmount) {
      return res.status(400).json({ error: "Missing location or plannedAmount." });
    }

    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.id, type: "expense" },
      orderBy: { date: "desc" },
    });

    let totalSpent = 0;
    transactions.forEach(t => totalSpent += t.amount);

    // Mock Budget calculation: Total spent + 5000 is the limit for this month
    const monthlyLimit = totalSpent + 5000; 
    const remainingBudget = monthlyLimit - totalSpent;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are a "Smart Spend Radar", a real-time financial decision assistant.
          The user is currently at a: ${location}.
          They are about to impulse-spend: ₹${plannedAmount}.
          Their remaining budget for the month is: ₹${remainingBudget}.
          
          Evaluate this purchase. Look at how it affects their remaining budget.
          Provide a strict, blunt, but helpful evaluation.
          Return ONLY valid JSON with exactly these keys:
          {
            "riskAlert": "Instant Spend Risk Alert – 1 sentence warning if it breaks budget.",
            "alternative": "Alternative Suggestions – suggests cheaper nearby option.",
            "impactMeter": "Budget Impact Meter – e.g. 'Consumes 20% of remaining balance'",
            "impulseDetection": "Impulse Spending Detection – states if unusual or normal behavior",
            "score": "Smart Spending Score (Number out of 10)"
          }`
        },
        { 
          role: "user", 
          content: `Location: ${location}. Cost: ₹${plannedAmount}. Remaining Budget: ₹${remainingBudget}. Evaluate.` 
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
    });

    const aiResult = JSON.parse(response.choices[0].message?.content || "{}");
    aiResult.remainingBudget = remainingBudget;
    res.json(aiResult);
  } catch (error: any) {
    console.error("Radar Evaluation error", error);
    res.status(500).json({ error: error.message });
  }
};
