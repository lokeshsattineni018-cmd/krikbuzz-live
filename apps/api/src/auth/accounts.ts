import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { type Connection, Schema } from 'mongoose';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { User } from '../../../../packages/shared';

const loginInput = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(8)
    .max(256)
    .refine((v) => v.trim().length > 0),
});
const signupInput = loginInput.extend({
  name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[^\u0000-\u001f\u007f]+$/u),
});
const users = new Schema(
  {
    email: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    role: { type: String, enum: ['fan', 'admin'], required: true, default: 'fan' },
    secret: { type: String, required: true, select: false },
  },
  { versionKey: false, timestamps: true, strict: 'throw' },
);
const sessions = new Schema(
  {
    digest: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { versionKey: false, strict: 'throw' },
);
const hash = (input: string) => createHash('sha256').update(input).digest('hex');
const SESSION_MS = 12 * 60 * 60 * 1000;

async function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, key) =>
      e ? reject(e) : resolve(key),
    ),
  );
}
async function encode(password: string) {
  const salt = randomBytes(16);
  return ['scrypt-v1', salt.toString('hex'), (await derive(password, salt)).toString('hex')].join('$');
}
async function matches(password: string, secret?: string) {
  const [, salt, expected] = secret?.split('$') ?? [];
  const computed = await derive(password, salt ? Buffer.from(salt, 'hex') : Buffer.alloc(16));
  return (
    timingSafeEqual(computed, expected ? Buffer.from(expected, 'hex') : Buffer.alloc(64)) && !!secret
  );
}
export function duplicate(error: unknown) {
  return !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
}
function safe(u: { _id: unknown; email: string; name: string; role: 'fan' | 'admin' }): User {
  return { id: String(u._id), email: u.email, name: u.name, role: u.role };
}
const rateScript = `
local count=redis.call('INCR',KEYS[1])
if count==1 then redis.call('EXPIRE',KEYS[1],60) end
return count`;

export class Accounts {
  readonly users;
  readonly sessions;
  private deriving = 0;
  constructor(
    conn: Connection,
    private redis?: Redis,
    private namespace = 'krikbuzz',
  ) {
    this.users = conn.model('User', users);
    this.sessions = conn.model('Session', sessions);
  }
  async index() {
    await this.users.createIndexes();
    await this.sessions.createIndexes();
  }
  private async throttle(email: string, ip: string) {
    if (!this.redis) throw new ServiceUnavailableException();
    const count = (name: string, id: string) =>
      this.redis!.eval(
        rateScript,
        1,
        this.namespace + ':auth:' + name + ':' + hash(id),
      ) as Promise<number>;
    let limits: number[];
    try {
      limits = await Promise.all([count('address', ip), count('email', email)]);
    } catch {
      throw new ServiceUnavailableException('Sign-in temporarily unavailable');
    }
    if (limits[0] > 120 || limits[1] > 12 || this.deriving >= 4)
      throw new HttpException('Please try again shortly.', 429);
  }
  private async create(input: unknown, role: User['role']) {
    const data = signupInput.safeParse(input);
    if (!data.success)
      throw new BadRequestException('Enter a name, email and a password of 8–256 characters.');
    const { email, name, password } = data.data;
    const secret = await encode(password);
    try {
      return safe(await this.users.create({ email, name, secret, role }));
    } catch (error) {
      if (duplicate(error)) throw new ConflictException('Email already registered.');
      throw error;
    }
  }
  // Called only by the server operator's CLI. Never promotes an existing account.
  async provision(input: unknown) {
    return this.create(input, 'admin');
  }
  async authenticate(mode: 'signup' | 'login', body: unknown, ip: string) {
    const parsed = loginInput.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Enter a valid email and a password of 8–256 characters.');
    const { email, password } = parsed.data;
    await this.throttle(email, ip);
    let user: User;
    this.deriving++;
    try {
      if (mode === 'signup') user = await this.create(body, 'fan');
      else {
        const row = await this.users.findOne({ email }).select('+secret').lean();
        if (!(await matches(password, row?.secret)) || !row)
          throw new UnauthorizedException('Incorrect email or password.');
        user = safe(row);
      }
    } finally {
      this.deriving--;
    }
    const token = randomBytes(32).toString('base64url');
    await this.sessions.create({
      digest: hash(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_MS),
    });
    return { token, user };
  }
  private digest(header?: string) {
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(header ?? '')?.[1];
    if (!token) throw new UnauthorizedException('Sign in to continue.');
    return hash(token);
  }
  async require(header?: string, admin = false): Promise<User> {
    const session = await this.sessions
      .findOne({ digest: this.digest(header), expiresAt: { $gt: new Date() } })
      .lean();
    const account = session && (await this.users.findById(session.userId).lean());
    if (!account) throw new UnauthorizedException('Please sign in again.');
    if (admin && account.role !== 'admin') throw new ForbiddenException('Admin access required.');
    return safe(account);
  }
  async logout(header?: string) {
    await this.sessions.deleteOne({ digest: this.digest(header) });
  }
}
