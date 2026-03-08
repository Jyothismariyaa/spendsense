import { OpenAI } from "openai";

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export const parseTransactionText = async (text: string) => {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: `You are an AI that extracts transaction details from text.
          Extract: merchant, amount (as a number), category (one of: Food, Transport, Shopping, Entertainment, Subscriptions, Bills, Others).
          If it's an expense, type should be "expense". If it's income, "income".
          CRITICAL: If the user's message is just casual conversation (e.g. "My name is jyothis", "Time is 1000", "No", "Okay") or lacks a clear financial amount/merchant, you MUST set "isTransaction" to false. Otherwise, set it to true.
          If "isTransaction" is false, ALWAYS generate a helpful, highly conversational "reply" (string). The reply MUST directly address exactly what the user just said (analyze their message), but it should start with an apology like "Sorry, I only track expenses and income..." or "Sorry, I can't do that...". Keep it brief, in a friendly Gen-Z tone.
          Return ONLY a valid JSON object with keys: isTransaction (boolean), merchant, amount, category, type, reply (optional).`
        },
        { 
          role: "user", 
          content: text 
        }
      ],
      temperature: 0,
    });

    const resultText = response.choices[0].message?.content || "{}";
    return JSON.parse(resultText);
  } catch (error) {
    console.error("OpenAI parse error:", error);
    throw new Error("Failed to parse transaction via AI");
  }
};
