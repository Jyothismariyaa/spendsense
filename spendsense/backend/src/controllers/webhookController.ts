import { Request, Response } from "express";
import prisma from "../config/db";
import { parseTransactionText } from "../ai/openai";
import { broadcastEvent } from "./eventController";

// @desc    Receive Twilio WhatsApp Webhook
// @route   POST /api/webhooks/twilio
// @access  Public (Verification handled by Twilio in prod)
export const twilioWebhook = async (req: Request, res: Response) => {
  try {
    const { Body, From } = req.body;
    
    // In Twilio, `From` looks like "whatsapp:+1234567890"
    if (!Body || !From) {
      return res.status(400).send("Missing WhatsApp payload");
    }

    // Attempt to find the user by their phone number. 
    // In a hackathon demo, either hardcode a fallback user or ensure the DB user has the phone number populated.
    let user = await prisma.user.findFirst({
      where: {
        phone: {
          contains: From.replace("whatsapp:", "").trim(),
        }
      }
    });

    if (!user) {
      console.log(`Unregistered phone: ${From}. Falling back to recent user for demo purposes.`);
      // DEMO ONLY: fallback to the first created user
      user = await prisma.user.findFirst();
      if (!user) {
         return res.status(404).send("User not found");
      }
    }

    // 1. Attempt Local Parsing (Regex & Keywords) to save OpenAI API costs
    let parsedAmount = null;
    let parsedMerchant = "WhatsApp";
    let parsedCategory = "Others";
    let parsedType = "expense";
    
    const textLower = Body.toLowerCase();

    // Type detection (Income vs Expense)
    if (textLower.includes("freelance") || textLower.includes("salary") || textLower.includes("credited") || textLower.includes("received") || textLower.includes("earned") || textLower.includes("income")) {
      parsedType = "income";
    }

    // Amount extraction
    const amountRegex = /(?:rs\.?|inr|₹|\$)\s*(\d+(?:,\d+)*(?:\.\d+)?)|(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rs|inr|rupees|dollars)/i;
    const amountMatch = Body.match(amountRegex);
    
    if (amountMatch) {
      parsedAmount = amountMatch[1] || amountMatch[2];
    } else {
      // Look for any standalone numbers as a fallback for amount
      const fallbackMatch = Body.match(/\b(\d+(?:\.\d{1,2})?)\b/);
      if (fallbackMatch) parsedAmount = fallbackMatch[1];
    }

    // Merchant extraction ("at Starbucks", "on MakeMyTrip")
    const merchantRegex = /(?:at|on|from)\s+([a-zA-Z0-9_-]+)/i;
    const merchantMatch = Body.match(merchantRegex);
    if (merchantMatch && merchantMatch[1]) {
      const parsedWord = merchantMatch[1].toLowerCase();
      if (!["the", "my", "a", "an", "dinner", "lunch", "breakfast"].includes(parsedWord)) {
        // Capitalize first letter of merchant
        parsedMerchant = parsedWord.charAt(0).toUpperCase() + parsedWord.slice(1);
      }
    }

    // Crude keyword categorization
    if (textLower.includes("food") || textLower.includes("dinner") || textLower.includes("lunch") || textLower.includes("zomato") || textLower.includes("swiggy") || textLower.includes("tea") || textLower.includes("coffee") || textLower.includes("starbucks") || textLower.includes("restaurant") || textLower.includes("burger")) {
      parsedCategory = "Food/Dining";
    } else if (textLower.includes("uber") || textLower.includes("ola") || textLower.includes("train") || textLower.includes("flight") || textLower.includes("petrol") || textLower.includes("fuel") || textLower.includes("makemytrip") || textLower.includes("bus")) {
      parsedCategory = "Transport";
    } else if (textLower.includes("grocery") || textLower.includes("blinkit") || textLower.includes("milk") || textLower.includes("supermarket") || textLower.includes("vegetables")) {
      parsedCategory = "Groceries";
    } else if (textLower.includes("movie") || textLower.includes("netflix") || textLower.includes("spotify") || textLower.includes("cinema") || textLower.includes("entertainment")) {
      parsedCategory = "Entertainment";
    }

    let aiData: any = {
      amount: parsedAmount,
      merchant: parsedMerchant,
      category: parsedCategory,
      type: parsedType
    };

    // 2. Fallback to OpenAI if local parser failed to find an amount
    if (!parsedAmount) {
      console.log("Local Regex failed. Falling back to OpenAI Cost Parsing...");
      aiData = await parseTransactionText(Body);
      
      if (!aiData.amount || !aiData.category) {
        return res.status(200).send("<Response><Message>Could not understand the expense details. Please specify an amount.</Message></Response>");
      }
    } else {
       console.log("Locally parsed successfully, saved AI costs:", aiData);
    }

    // 3. Save to database
    const newTx = await prisma.transaction.create({
      data: {
        userId: user.id,
        merchant: aiData.merchant || "WhatsApp",
        amount: parseFloat(aiData.amount),
        category: aiData.category || "Others",
        type: aiData.type || "expense",
        source: "whatsapp",
        date: new Date(),
        description: Body,
      },
    });

    // 4. broadcast real-time event to clients
    broadcastEvent("new_transaction", newTx);

    // 5. Respond with TwiML
    const twiml = `
      <Response>
        <Message>✅ Logged ${aiData.type} of ₹${aiData.amount} for ${aiData.merchant} (${aiData.category}).</Message>
      </Response>
    `;

    res.set("Content-Type", "text/xml");
    res.status(200).send(twiml);
  } catch (error: any) {
    console.error("Twilio Webhook Error:", error);
    res.status(500).send("<Response><Message>Error logging transaction.</Message></Response>");
  }
};
