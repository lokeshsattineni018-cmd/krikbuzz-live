import mongoose from 'mongoose';
import { Accounts } from './accounts';
import { HttpException } from '@nestjs/common';
import { existsSync } from 'node:fs';

async function main() {
  if (process.env.NODE_ENV !== 'production' && existsSync('.env')) process.loadEnvFile();
  if (!process.env.MONGODB_URI || !process.env.ADMIN_EMAIL || process.stdin.isTTY)
    throw Error('Configuration');
  const chunks: Buffer[] = [];
  for await (const part of process.stdin) chunks.push(part);
  const password = Buffer.concat(chunks)
    .toString()
    .replace(/\r?\n$/, '');
  const db = await mongoose
    .createConnection(process.env.MONGODB_URI, { autoIndex: false, serverSelectionTimeoutMS: 4000 })
    .asPromise();
  try {
    const accounts = new Accounts(db);
    await accounts.index();
    await accounts.provision({
      email: process.env.ADMIN_EMAIL,
      name: process.env.ADMIN_NAME ?? 'Match official',
      password,
    });
    console.log('Admin account created.');
  } finally {
    await db.close();
  }
}
main().catch((e) => {
  console.error(
    e instanceof HttpException
      ? e.message
      : 'Check MONGODB_URI, ADMIN_EMAIL and the password on standard input.',
  );
  process.exitCode = 1;
});
