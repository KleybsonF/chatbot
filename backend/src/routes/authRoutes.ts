import { Router } from 'express';
import { z } from 'zod';
import { getDatabase } from '../database/index.js';
import { AuthService } from '../services/authService.js';
import { requireAdmin, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';

export const authRoutes = Router();

const loginLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15 });

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(4, 'Informe sua senha.'),
});

authRoutes.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const authService = new AuthService(getDatabase());
    const result = await authService.login(parsed.email, parsed.password);
    if (!result) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRoutes.get('/me', requireAdmin, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.adminUser });
});
