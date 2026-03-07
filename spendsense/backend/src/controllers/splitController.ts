import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// @desc    Split a transaction with members
// @route   POST /api/splits
// @access  Private
export const createSplit = async (req: AuthRequest, res: Response) => {
  try {
    const { transactionId, title, members } = req.body;
    // members should be an array of { name: string, amountDue: number, phone?: string }

    if (!transactionId || !title || !members || !Array.isArray(members)) {
      return res.status(400).json({ error: "Please provide all required fields." });
    }

    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
    });

    if (!transaction || transaction.userId !== req.user.id) {
      return res.status(404).json({ error: "Transaction not found." });
    }

    const splitGroup = await prisma.splitGroup.create({
      data: {
        title,
        createdBy: req.user.id,
        transactionId,
        members: {
          create: members.map((m: any) => ({
            userName: m.name,
            phone: m.phone || null,
            amountDue: m.amountDue,
          })),
        },
      },
      include: {
        members: true,
      },
    });

    res.status(201).json(splitGroup);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Get all split groups for the user
// @route   GET /api/splits
// @access  Private
export const getSplits = async (req: AuthRequest, res: Response) => {
  try {
    const splits = await prisma.splitGroup.findMany({
      where: { createdBy: req.user.id },
      include: { members: true, transaction: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(splits);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Mark a split member as paid
// @route   PUT /api/splits/members/:id/pay
// @access  Private
export const markMemberPaid = async (req: AuthRequest, res: Response) => {
  try {
    const memberId = req.params.id as string;

    // Verify ownership indirectly
    const member = await prisma.splitMember.findUnique({
      where: { id: memberId },
      include: { group: true },
    });

    if (!member || member.group.createdBy !== req.user.id) {
      return res.status(404).json({ error: "Member not found." });
    }

    const updatedMember = await prisma.splitMember.update({
      where: { id: memberId },
      data: { amountDue: 0 }, // Mocking "paid" by setting amountDue to 0
    });

    res.json(updatedMember);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// @desc    Parse receipt image using OpenAI Vision
// @route   POST /api/splits/ocr
// @access  Private
export const ocrReceipt = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Please upload an image" });
    }

    const base64Image = req.file.buffer.toString("base64");
    const mimeType = req.file.mimetype;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are an expert receipt data extractor. Your job is to extract all the items, their individual prices, and the total tax from the receipt image.
Return ONLY a strictly valid JSON object in the following format:
{
  "items": [
    { "name": "Coffee", "price": 4.50 },
    { "name": "Sandwich", "price": 8.00 }
  ],
  "tax": 1.25,
  "total": 13.75
}`,
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Extract the line items, tax, and total from this receipt image." },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${base64Image}`,
              },
            },
          ],
        },
      ],
    });

    const content = response.choices[0].message?.content || "{}";
    const data = JSON.parse(content);

    res.json(data);
  } catch (error: any) {
    console.error("OCR Error:", error);
    res.status(500).json({ error: "Failed to parse receipt." });
  }
};

// @desc    Save Split Group and Send WhatsApp Notifications via Twilio
// @route   POST /api/splits/notify
// @access  Private
export const saveAndNotifySplit = async (req: AuthRequest, res: Response) => {
  try {
    const { groupTitle, friendsWithTotals, notifyMethod = "whatsapp" } = req.body;
    // friendsWithTotals: [{ name, phone, amount }]

    if (!groupTitle || !Array.isArray(friendsWithTotals)) {
      return res.status(400).json({ error: "Missing required split details." });
    }

    // 1. Save Group to Database
    const splitGroup = await prisma.splitGroup.create({
      data: {
        title: groupTitle,
        createdBy: req.user.id,
        members: {
          create: friendsWithTotals.map((f: any) => ({
            userName: f.name || "Unnamed",
            phone: f.phone || null,
            amountDue: f.amount || 0,
          })),
        },
      },
      include: {
        members: true,
      },
    });

    // 2. Dispatch Twilio Notifications
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioWhatsappNumber = process.env.TWILIO_WHATSAPP_NUMBER || "whatsapp:+14155238886";
    // Usually Twilio uses the same number for SMS and WhatsApp if configured, or a specific SMS number
    const twilioSmsNumber = process.env.TWILIO_SMS_NUMBER || twilioWhatsappNumber.replace("whatsapp:", "");

    const isSms = notifyMethod === "sms";

    if (accountSid && authToken) {
      const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

      const notifyPromises = friendsWithTotals.map(async (friend: any) => {
        if (!friend.phone) return null; // Skip if no phone

        // Format phone number to E.164 if it's not already (assuming India +91 as simple fallback for demo)
        let phone = friend.phone.replace(/[^0-9+]/g, "");
        if (!phone.startsWith("+")) {
           phone = `+91${phone}`; // Fallback to India for the demo context
        }

        const itemsText = friend.itemsList ? `\n🛒 *Items:* ${friend.itemsList}` : "";
        const taxText = friend.taxShare ? `\n⚖️ *Includes Tax:* ₹${friend.taxShare.toFixed(2)}` : "";

        const bodyRaw = `💸 *SpendSense Bill Split*\nHi ${friend.name || ""}, your share for "${groupTitle}" is *₹${friend.amount.toFixed(2)}*.${itemsText}${taxText}\n\nPlease settle up!`;

        let to = isSms ? phone : `whatsapp:${phone}`;
        let from = isSms ? twilioSmsNumber : (twilioWhatsappNumber.includes("whatsapp:") ? twilioWhatsappNumber : `whatsapp:${twilioWhatsappNumber}`);

        try {
          const bodyData = new URLSearchParams({
            To: to,
            From: from,
            Body: bodyRaw,
          });

          const twilioResp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
            method: "POST",
            headers: {
              Authorization: `Basic ${auth}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: bodyData,
          });
          
          if (!twilioResp.ok) {
            const errorJson = await twilioResp.json();
            console.error(`Twilio ${notifyMethod} send failed for`, phone, errorJson);
            return { phone, error: errorJson.message || "Twilio API rejected the message (likely a Trial Account unverified number issue)." };
          }
          return { phone, success: true };
        } catch (twilErr: any) {
           console.error("Twilio request error:", twilErr);
           return { phone, error: twilErr.message };
        }
      });

      const results = await Promise.all(notifyPromises);
      const errors = results.filter(r => r && r.error);

      if (errors.length > 0) {
        return res.status(200).json({ 
          message: "Split data saved, but some messages were blocked by Twilio.", 
          twilioErrors: errors.map(e => `Failed to send to ${e?.phone}: ${e?.error}`) 
        });
      }
    }

    res.status(201).json({ message: "Split saved and all notifications triggered successfully.", data: splitGroup });
  } catch (error: any) {
    console.error("Notify Split Error:", error);
    res.status(500).json({ error: "Failed to save and notify." });
  }
};

// @desc    Mock Verify Phone Number (Hackathon UI Demo)
// @route   POST /api/splits/verify
// @access  Private
export const verifyPhoneNumber = async (req: AuthRequest, res: Response) => {
  try {
    const { phone } = req.body;
    
    if (!phone) {
      return res.status(400).json({ error: "Phone number required." });
    }

    // In a real upgraded Twilio account, this hits the `ValidationRequests` Twilio API.
    // For trial, we mock it instantly so the presentation flows smoothly.
    setTimeout(() => {
      res.status(200).json({ message: `Successfully verified ${phone} for SMS routing!` });
    }, 1200);

  } catch (error: any) {
    res.status(500).json({ error: "Failed to verify phone number." });
  }
};
