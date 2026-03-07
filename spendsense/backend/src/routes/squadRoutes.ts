import express from 'express';
import { createSquad, joinSquad, getUserSquads, getSquadLeaderboard } from '../controllers/squadController';
import { protect } from '../middleware/auth';

const router = express.Router();

router.post('/', protect, createSquad);
router.post('/join', protect, joinSquad);
router.get('/', protect, getUserSquads);
router.get('/:id/leaderboard', protect, getSquadLeaderboard);

export default router;
