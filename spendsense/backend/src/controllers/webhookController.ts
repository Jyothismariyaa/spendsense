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
    
    // In Twilio, `From` could be "whatsapp:+1234567890" or just "+1234567890" for SMS
    if (!Body || !From) {
      return res.status(400).send("Missing WhatsApp or SMS payload");
    }

    const isWhatsApp = From.includes("whatsapp:");
    const phone = From.replace("whatsapp:", "").trim();

    // Attempt to find the user by their phone number. 
    // In a hackathon demo, either hardcode a fallback user or ensure the DB user has the phone number populated.
    let user = await prisma.user.findFirst({
      where: {
        phone: {
          contains: phone,
        }
      }
    });

    if (!user) {
      console.log(`Unregistered phone: ${phone}. Falling back to recent user for demo purposes.`);
      // DEMO ONLY: fallback to the first created user
      user = await prisma.user.findFirst();
      if (!user) {
         return res.status(404).send("User not found");
      }
    }

    // 1. Attempt Local Parsing (Regex & Keywords) to save OpenAI API costs
    let parsedAmount = null;
    let parsedMerchant = isWhatsApp ? "WhatsApp" : "SMS Log";
    let parsedCategory = "Others";
    let parsedType = "expense";
    
    const textLower = Body.toLowerCase();

    // Type detection (Income vs Expense)
    if (textLower.includes("freelance") || textLower.includes("salary") || textLower.includes("credited") || textLower.includes("received") || textLower.includes("earned") || textLower.includes("income") || textLower.includes("deposit")) {
      parsedType = "income";
    }

    // Amount extraction (Robust for Indian Bank SMS)
    // Matches: Rs. 100, INR 100, ₹100, 100 Rs, 100 INR, 100.50, debited by 100
    const amountRegex = /(?:rs\.?|inr|₹|\$)\s*(\d+(?:,\d+)*(?:\.\d+)?)|(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rs|inr|rupees|dollars)/i;
    const amountMatch = Body.match(amountRegex);
    
    if (amountMatch) {
      parsedAmount = amountMatch[1] || amountMatch[2];
    } else {
      // Look for debit/credit patterns: "debited by 500", "spent 500", "sent 500"
      const actionMatch = textLower.match(/(?:debited|credited|spent|sent|paid|received)(?:\s+by|\s+for|\s+an amount of)?\s*(?:rs\.?|inr|₹|\$)?\s*(\d+(?:,\d+)*(?:\.\d+)?)/i);
      if (actionMatch) {
         parsedAmount = actionMatch[1];
      }
      // Removed the excessive fallback regex so non-transactional messages fall back to AI
    }

    // Clean comma from amount if present
    if (parsedAmount) {
      parsedAmount = parsedAmount.replace(/,/g, '');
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

    // 2. Fallback to OpenAI if local parser failed to find an amount, OR to strictly validate conversational messages
    if (!parsedAmount) {
      console.log("Local Regex failed. Falling back to OpenAI Cost Parsing...");
      aiData = await parseTransactionText(Body);
      
      if (aiData.isTransaction === false || !aiData.amount) {
        const replyMsg = aiData.reply || "Sorry, I didn't catch an expense there. Give me something like 'Spent 500 on Food' to log it!";
        return res.status(200).send(`<Response><Message>${replyMsg}</Message></Response>`);
      }
    } else {
       console.log("Locally parsed successfully, saved AI costs:", aiData);
    }

    // 3. Save to database
    const newTx = await prisma.transaction.create({
      data: {
        userId: user.id,
        merchant: aiData.merchant || (isWhatsApp ? "WhatsApp" : "SMS Tracker"),
        amount: parseFloat(aiData.amount),
        category: aiData.category || "Others",
        type: aiData.type || "expense",
        source: isWhatsApp ? "whatsapp" : "sms",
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
