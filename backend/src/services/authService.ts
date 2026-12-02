import type { DatabaseRepository } from '../database/repository.js';
import { signToken, verifyPassword } from '../utils/security.js';

export interface LoginResult {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: 'admin';
  };
}

export class AuthService {
  constructor(private readonly db: DatabaseRepository) {}

  async login(email: string, password: string): Promise<LoginResult | null> {
    const user = await this.db.findUserByEmail(email.trim().toLowerCase());
    if (!user || user.role !== 'admin' || !user.passwordHash || !user.email) {
      return null;
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) return null;

    const token = signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: 'admin',
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'admin',
      },
    };
  }
}
