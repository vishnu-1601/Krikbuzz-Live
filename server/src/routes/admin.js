import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const stepSchema = z.object({
  outcome: z.enum(['SIX', 'WICKET']).optional(),
});

const speedSchema = z.object({
  intervalMs: z.number().int().min(1000).max(5000),
});

export function createAdminRouter({ simulator }) {
  const router = Router();

  router.use(requireAuth, requireAdmin);

  router.post('/simulator/start', async (_req, res) => {
    try {
      const scoreboard = await simulator.setRunning(true);
      return res.json({ status: 'started', scoreboard });
    } catch (err) {
      console.error('[admin] start error:', err);
      return res.status(500).json({ error: 'Failed to start simulator' });
    }
  });

  router.post('/simulator/pause', async (_req, res) => {
    try {
      const scoreboard = await simulator.setRunning(false);
      return res.json({ status: 'paused', scoreboard });
    } catch (err) {
      console.error('[admin] pause error:', err);
      return res.status(500).json({ error: 'Failed to pause simulator' });
    }
  });

  router.post('/simulator/reset', async (_req, res) => {
    try {
      const scoreboard = await simulator.resetMatch();
      return res.json({ status: 'reset', scoreboard });
    } catch (err) {
      console.error('[admin] reset error:', err);
      return res.status(500).json({ error: 'Failed to reset match' });
    }
  });

  router.post('/simulator/step', async (req, res) => {
    const parsed = stepSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid step outcome (must be SIX or WICKET)' });
    }
    try {
      const result = await simulator.tick(true, parsed.data.outcome || null);
      return res.json({ status: 'stepped', result });
    } catch (err) {
      console.error('[admin] step error:', err);
      return res.status(500).json({ error: 'Failed to step simulator' });
    }
  });

  router.post('/simulator/speed', (req, res) => {
    const parsed = speedSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'intervalMs must be between 1000 and 5000' });
    }
    const intervalMs = simulator.setSpeed(parsed.data.intervalMs);
    return res.json({ status: 'speed_updated', intervalMs });
  });

  return router;
}
