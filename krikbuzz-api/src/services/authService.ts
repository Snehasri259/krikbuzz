import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PublicUser, Role, UserRecord } from '../domain/types';
import { AppStore, StoreError } from '../lib/store';

export const BCRYPT_ROUNDS = 10;

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  name: string;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role
  };
}

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export class AuthService {
  constructor(
    private readonly store: AppStore,
    private readonly jwtSecret: string
  ) {}

  signToken(user: PublicUser): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name
    };
    return jwt.sign(payload, this.jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });
  }

  verifyToken(token: string): JwtPayload {
    try {
      const decoded = jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] });
      if (
        typeof decoded !== 'object' ||
        decoded === null ||
        typeof decoded.sub !== 'string' ||
        typeof decoded.email !== 'string' ||
        (decoded.role !== 'fan' && decoded.role !== 'admin')
      ) {
        throw new AuthError('Invalid token payload.', 401);
      }
      return decoded as JwtPayload;
    } catch {
      throw new AuthError('Invalid or expired token.', 401);
    }
  }

  async signup(input: { email: string; password: string; name: string }): Promise<{
    token: string;
    user: PublicUser;
  }> {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    try {
      // Signup ALWAYS creates fans only; roles are strictly enforced server-side.
      const user = await this.store.createUser({
        email,
        name,
        passwordHash,
        role: 'fan'
      });
      const publicUser = toPublicUser(user);
      return { token: this.signToken(publicUser), user: publicUser };
    } catch (err) {
      if (err instanceof StoreError && err.code === 'UNIQUE_VIOLATION') {
        throw new AuthError('An account with that email already exists.', 409);
      }
      throw err;
    }
  }

  async login(input: { email: string; password: string }): Promise<{
    token: string;
    user: PublicUser;
  }> {
    const email = input.email.trim().toLowerCase();
    const user = await this.store.findUserByEmail(email);
    if (!user) {
      throw new AuthError('Invalid email or password.', 401);
    }
    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
      throw new AuthError('Invalid email or password.', 401);
    }
    const publicUser = toPublicUser(user);
    return { token: this.signToken(publicUser), user: publicUser };
  }

  async seedAdminIfConfigured(adminEmail: string, adminPassword: string): Promise<void> {
    if (!adminEmail || !adminPassword) return;
    const hash = await bcrypt.hash(adminPassword, BCRYPT_ROUNDS);
    await this.store.ensureAdminUser(adminEmail, hash);
  }

  async updateProfileName(userId: string, name: string): Promise<PublicUser> {
    const updated = await this.store.updateUserName(userId, name.trim());
    return toPublicUser(updated);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.store.findUserById(userId);
    if (!user) throw new AuthError('User not found.', 404);
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new AuthError('Current password is incorrect.', 401);
    const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.store.updateUserPassword(userId, hash);
  }
}
