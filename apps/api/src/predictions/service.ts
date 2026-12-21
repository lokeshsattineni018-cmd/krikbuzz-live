import { BadRequestException, ConflictException } from '@nestjs/common';
import { Schema, type ClientSession } from 'mongoose';
import { z } from 'zod';
import {
  buckets,
  OVERS,
  nextWindow,
  type Ball,
  type Bucket,
  type State,
  type User,
  type Leaderboard,
  type Standing,
  type PickRecord,
} from '../../../../packages/shared';
import type { Store } from '../database/store';
import { duplicate } from '../auth/accounts';

const input = z
  .object({
    innings: z.union([z.literal(1), z.literal(2)]),
    over: z.number().int().min(1).max(OVERS),
    bucket: z.enum(buckets),
  })
  .strict();
type Ticket = PickRecord & {
  matchId: 'demo';
  userId: string;
  name: string;
  submittedSeq: number;
  settledSeq?: number;
};
const tickets = new Schema<Ticket>(
  {
    matchId: { type: String, required: true },
    cycle: { type: Number, required: true },
    userId: { type: String, required: true },
    name: { type: String, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    bucket: { type: String, enum: [...buckets], required: true },
    status: { type: String, enum: ['pending', 'scored', 'void'], required: true },
    points: { type: Number, default: null },
    runs: { type: Number, default: null },
    submittedSeq: { type: Number, required: true },
    settledSeq: Number,
  },
  { versionKey: false, strict: 'throw' },
);
tickets.index({ matchId: 1, cycle: 1, innings: 1, over: 1, userId: 1 }, { unique: true });
tickets.index({ matchId: 1, cycle: 1, status: 1, settledSeq: 1 });
tickets.index({ matchId: 1, userId: 1, cycle: -1 });
export function bucketFor(runs: number): Bucket {
  return runs < 6 ? '0-5' : runs < 11 ? '6-10' : '11+';
}
export function points(predicted: Bucket, runs: number): number {
  return [10, 3, 0][Math.abs(buckets.indexOf(predicted) - buckets.indexOf(bucketFor(runs)))];
}
export class Predictions {
  readonly tickets;
  constructor(private db: Store) {
    this.tickets = db.conn.model<Ticket>('Prediction', tickets);
  }
  async submit(user: User, body: unknown, cycleHeader?: string): Promise<PickRecord> {
    const parsed = input.safeParse(body);
    if (!parsed.success || (cycleHeader !== undefined && !/^[1-9]\d*$/.test(cycleHeader)))
      throw new BadRequestException('Use innings 1 or 2, over 1–5 and bucket 0-5, 6-10 or 11+.');
    const { innings, over, bucket } = parsed.data;
    try {
      return await this.db.conn.transaction(
        async (session) => {
          // Both the producer and a submission write this same document. MongoDB must
          // serialize the two operations. A retry re-evaluates the window after a race.
          const match = await this.db.matches
            .findOneAndUpdate(
              { matchId: 'demo' },
              { $inc: { predictionVersion: 1 } },
              { session, returnDocument: 'after' },
            )
            .lean()
            .orFail();
          const target = nextWindow(match.score as State);
          if (
            innings !== target.innings ||
            over !== target.over ||
            (cycleHeader !== undefined && Number(cycleHeader) !== target.cycle)
          ) {
            throw new ConflictException('Predictions are open only for the next over.');
          }
          const pick: PickRecord = { ...target, bucket, status: 'pending', runs: null, points: null };
          await this.tickets.create(
            [{ matchId: 'demo', userId: user.id, name: user.name, submittedSeq: match.seq, ...pick }],
            { session },
          );
          return pick;
        },
        { writeConcern: { w: 'majority' } },
      );
    } catch (e) {
      if (duplicate(e)) throw new ConflictException('You already predicted this over.');
      throw e;
    }
  }
  async settle(ball: Ball, session: ClientSession) {
    const { matchId, cycle, innings, over, score } = ball;
    const pending = { matchId, cycle, innings, status: 'pending' } as const;
    if (ball.legal && ball.ball === 6) {
      // Update exactly the still-pending tickets in the transaction that inserts ball six.
      const branches = buckets.map((bucket) => ({
        case: { $eq: ['$bucket', bucket] },
        then: points(bucket, score.overRuns),
      }));
      await this.tickets.updateMany(
        { ...pending, over },
        [
          {
            $set: {
              status: 'scored',
              points: { $switch: { branches, default: 0 } },
              runs: score.overRuns,
              settledSeq: ball.seq,
            },
          },
        ],
        { session, updatePipeline: true },
      );
    }
    if (score.status !== 'playing') {
      // An early chase can leave both a partial over and a future over open.
      await this.tickets.updateMany(
        pending,
        { $set: { status: 'void', settledSeq: ball.seq } },
        { session },
      );
    }
  }
  async mine(user: User) {
    const { cycle } = await this.db.snapshot();
    const predictions = await this.tickets
      .find(
        { matchId: 'demo', userId: user.id, cycle: { $gte: cycle - 1, $lte: cycle + 1 } },
        {
          _id: 0,
          cycle: 1,
          innings: 1,
          over: 1,
          bucket: 1,
          status: 1,
          points: 1,
          runs: 1,
          settledSeq: 1,
        },
      )
      .sort({ submittedSeq: -1 })
      .lean();
    return { predictions };
  }
  async board(state?: State): Promise<Leaderboard> {
    const { cycle, seq } = state ?? (await this.db.snapshot());
    const rows = await this.tickets.aggregate<Omit<Standing, 'rank'>>([
      { $match: { matchId: 'demo', cycle, status: 'scored', settledSeq: { $lte: seq } } },
      {
        $group: {
          _id: '$userId',
          name: { $first: '$name' },
          points: { $sum: '$points' },
          correct: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
          played: { $sum: 1 },
        },
      },
      { $sort: { points: -1, correct: -1, _id: 1 } },
      { $project: { _id: 0, userId: '$_id', name: 1, points: 1, correct: 1, played: 1 } },
    ]);
    return { matchId: 'demo', cycle, seq, leaderboard: rows.map((row, i) => ({ ...row, rank: i + 1 })) };
  }
}
