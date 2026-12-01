import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { findUserById } from './store.ts';
import type { PublicUser } from './types.ts';
import { toPublicUser } from './store.ts';

// Runtime-only fallback secret when AUTH_SECRET is not configured in env
const SIGNING_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const revokedTokenIds = new Set<string>();

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  tokenJti?: string;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const expected = Buffer.from(keyHex, 'hex');
  const actual = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface TokenPayload {
  sub: string;
  jti: string;
  exp: number;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function signData(data: string): string {
  return crypto.createHmac('sha256', SIGNING_SECRET).update(data).digest('base64url');
}

export function issueAccessToken(userId: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: userId,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const body = `${header}.${encodedPayload}`;
  const signature = signData(body);
  return `${body}.${signature}`;
}

export function verifyAccessToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payloadB64, sig] = parts;
  const body = `${header}.${payloadB64}`;
  const expectedSig = signData(body);

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!decoded.sub || !decoded.jti || typeof decoded.exp !== 'number') return null;
    if (decoded.exp < Date.now()) return null;
    if (revokedTokenIds.has(decoded.jti)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function revokeToken(jti: string): void {
  revokedTokenIds.add(jti);
}

export function hashResetCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session invalide ou expirée. Veuillez vous reconnecter.' });
    return;
  }

  const user = await findUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Compte introuvable.' });
    return;
  }

  req.authUser = toPublicUser(user);
  req.tokenJti = payload.jti;
  next();
}
