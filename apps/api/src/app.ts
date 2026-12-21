import 'reflect-metadata';
import { Accounts } from './auth/accounts';
import { AuthController } from './auth/controller';
import { PlayController, ADD_BALL } from './predictions/controller';
import { INTERVAL, type Ball } from '../../../packages/shared';
import { Module, Logger, ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Config } from './config/env';
import { Store } from './database/store';
import { Bus } from './redis/bus';
import { Hub } from './websocket/hub';
import { Matches } from './matches/controller';
import { Health } from './health/health';

export async function start(
  conf: Config,
  options: { namespace?: string; simulate?: boolean; quiet?: boolean } = {},
) {
  const db = new Store();
  const bus = new Bus(conf.REDIS_URL, options.namespace ?? 'krikbuzz:demo');
  const log = new Logger('Match');
  const warn = (error: unknown) => log.warn(error instanceof Error ? error.name : 'Service unavailable');
  const onCount = (n: number) => {
    void bus.seen(n).catch(warn);
  };
  const hub = new Hub(db, onCount);
  const accounts = new Accounts(db.conn, bus.client, options.namespace);
  function announce(event: Ball) {
    const raw = JSON.stringify(event);
    hub.broadcast(raw);
    void bus.publish(raw).catch(warn);
  }
  async function manual() {
    const event = await db.append(conf.SEED, Date.now(), true);
    if (!event) throw new Error('Could not commit manual delivery');
    announce(event);
    return event;
  }
  @Module({
    controllers: [Health, Matches, AuthController, PlayController],
    providers: [
      { provide: Store, useValue: db },
      { provide: Accounts, useValue: accounts },
      { provide: ADD_BALL, useValue: manual },
    ],
  })
  class Api {}
  const app = await NestFactory.create(Api, {
    abortOnError: false,
    logger: options.quiet ? false : new ConsoleLogger({ json: true }),
  });
  const timers: NodeJS.Timeout[] = [];
  let stopped = false;
  let inFlight: Promise<void> | undefined;
  let lastClaim = 0,
    owner = false,
    due = 0;
  async function tick() {
    const now = Date.now();
    if (now - lastClaim > 360) {
      // During Redis disruption MongoDB still serializes due deliveries.
      // Any contender that loses the transaction observes the new nextAt.
      try {
        owner = await bus.claim();
      } catch {
        owner = true;
      }
      lastClaim = now;
    }
    if (!owner || now < due || stopped) return;
    // The database decides eligibility even after a stale read or an expired lease.
    const event = await db.append(conf.SEED, now);
    if (!event) {
      due = (await db.snapshot()).updatedAt + INTERVAL;
      return;
    }
    due = event.timestamp + INTERVAL;
    announce(event);
  }
  async function close() {
    if (stopped) return;
    stopped = true;
    timers.forEach(clearInterval);
    await inFlight;
    hub.close();
    await app.close();
    await Promise.allSettled([bus.close(), db.close()]);
  }
  try {
    await db.open(conf.MONGODB_URI);
    await accounts.index();
    await bus.open((raw) => hub.broadcast(raw));
    app.enableCors({ origin: conf.WEB_ORIGINS });
    hub.attach(app.getHttpServer(), conf.WEB_ORIGINS);
    await app.listen(conf.PORT, '0.0.0.0');
    timers.push(
      setInterval(() => {
        void hub.reconcile().catch(warn);
      }, 400),
      setInterval(() => onCount(hub.size), 2000),
    );
    if (options.simulate !== false)
      timers.push(
        setInterval(() => {
          if (!inFlight && !stopped)
            inFlight = tick()
              .catch(warn)
              .finally(() => {
                inFlight = undefined;
              });
        }, 50),
      );
    return { app, db, hub, bus, accounts, close };
  } catch (err) {
    await close();
    throw err;
  }
}
