import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Generate a random 6 character alphanumeric code
const generateInviteCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

export const createSquad = async (req: Request, res: Response) => {
  try {
    const { name } = req.body;
    const userId = req.user?.id;

    if (!userId || !name) {
      return res.status(400).json({ error: 'Missing user ID or squad name' });
    }

    // Generate a unique invite code
    let inviteCode = generateInviteCode();
    let isUnique = false;
    while (!isUnique) {
      const existing = await prisma.squad.findUnique({ where: { inviteCode } });
      if (!existing) {
        isUnique = true;
      } else {
        inviteCode = generateInviteCode();
      }
    }

    const squad = await prisma.squad.create({
      data: {
        name,
        inviteCode,
        members: {
          create: {
            userId,
            role: 'owner',
          },
        },
      },
      include: {
        members: {
          include: {
            user: true,
          },
        },
      },
    });

    res.json(squad);
  } catch (error) {
    console.error('Error creating squad:', error);
    res.status(500).json({ error: 'Failed to create squad' });
  }
};

export const joinSquad = async (req: Request, res: Response) => {
  try {
    const { inviteCode } = req.body;
    const userId = req.user?.id;

    if (!userId || !inviteCode) {
      return res.status(400).json({ error: 'Missing user ID or invite code' });
    }

    const squad = await prisma.squad.findUnique({
      where: { inviteCode },
    });

    if (!squad) {
      return res.status(404).json({ error: 'Squad not found' });
    }

    const existingMember = await prisma.squadMember.findUnique({
      where: {
        squadId_userId: {
          squadId: squad.id,
          userId,
        },
      },
    });

    if (existingMember) {
      return res.status(400).json({ error: 'You are already in this squad' });
    }

    const newMember = await prisma.squadMember.create({
      data: {
        squadId: squad.id,
        userId,
        role: 'member',
      },
      include: {
        squad: true,
      },
    });

    res.json(newMember);
  } catch (error) {
    console.error('Error joining squad:', error);
    res.status(500).json({ error: 'Failed to join squad' });
  }
};

export const getUserSquads = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const squads = await prisma.squad.findMany({
      where: {
        members: {
          some: {
            userId,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
              }
            }
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json(squads);
  } catch (error) {
    console.error('Error fetching squads:', error);
    res.status(500).json({ error: 'Failed to fetch squads' });
  }
};

export const getSquadLeaderboard = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Ensure the user is a member of this squad
    const isMember = await prisma.squadMember.findUnique({
      where: {
        squadId_userId: {
          squadId: id,
          userId,
        },
      },
    });

    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this squad' });
    }

    // Fetch all members' transactions from the last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const squad = await prisma.squad.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: {
              include: {
                transactions: {
                  where: {
                    date: {
                      gte: thirtyDaysAgo,
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!squad) {
      return res.status(404).json({ error: 'Squad not found' });
    }

    // Calculate leaderboard metrics
    const leaderboard = squad.members.map((member) => {
      const expenses = member.user.transactions.filter((t) => t.type === 'expense');
      const income = member.user.transactions.filter((t) => t.type === 'income');

      const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);
      const totalIncome = income.reduce((sum, t) => sum + t.amount, 0);
      const foodSpend = expenses
        .filter((t) => t.category.toLowerCase().includes('food') || t.category.toLowerCase().includes('dining'))
        .reduce((sum, t) => sum + t.amount, 0);

      // Determine 'savings streak' (days since last expense)
      let streak = 0;
      if (expenses.length > 0) {
        const sortedExpenses = [...expenses].sort((a, b) => b.date.getTime() - a.date.getTime());
        const lastExpenseDate = sortedExpenses[0].date;
        const diffTime = Math.abs(new Date().getTime() - lastExpenseDate.getTime());
        streak = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      } else {
        streak = 30; // Max streak if no expenses in 30 days
      }

      // Savings rate = 100 - (expense / income * 100) (cap at 100, min 0)
      let savingsRate = 0;
      if (totalIncome > 0) {
        savingsRate = 100 - (totalExpense / totalIncome) * 100;
        savingsRate = Math.max(0, Math.min(100, savingsRate));
      }

      return {
        userId: member.user.id,
        name: member.user.name,
        role: member.role,
        totalExpense,
        foodSpend,
        streak,
        savingsRate,
      };
    });

    // Sort to determine titleholders
    // Best Saver (Highest Savings Rate)
    const bestSaver = [...leaderboard].sort((a, b) => b.savingsRate - a.savingsRate)[0];
    
    // Food Addict (Highest Food Spend)
    const foodAddict = [...leaderboard].sort((a, b) => b.foodSpend - a.foodSpend)[0];

    // Iron Will (Highest Streak)
    const longestStreak = [...leaderboard].sort((a, b) => b.streak - a.streak)[0];

    res.json({
      squadId: squad.id,
      name: squad.name,
      inviteCode: squad.inviteCode,
      leaderboard,
      titles: {
        bestSaver: bestSaver?.userId,
        foodAddict: foodAddict?.userId,
        longestStreak: longestStreak?.userId,
      }
    });

  } catch (error) {
    console.error('Error fetching squad leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
};
