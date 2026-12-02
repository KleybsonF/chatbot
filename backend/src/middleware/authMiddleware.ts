import type { NextFunction, Request, Response } from 'express';
import { verifyToken, type AuthTokenPayload } from '../utils/security.js';

export interface AuthenticatedRequest extends Request {
  adminUser?: AuthTokenPayload;
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação administrativa necessária.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }

  req.adminUser = payload;
  next();
}
