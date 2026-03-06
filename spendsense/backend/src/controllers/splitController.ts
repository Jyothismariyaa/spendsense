import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import prisma from "../config/db";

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
