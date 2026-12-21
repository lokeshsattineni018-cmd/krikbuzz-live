import mongoose, { Schema } from 'mongoose';
import { INTERVAL, type Ball, type State } from '../../../../packages/shared';
import { deliver, fresh } from '../scoreboard/engine';
import { choose } from '../simulator/outcome';
import { Predictions } from '../predictions/service';
const matches = new Schema<{
  predictionVersion: number;
  matchId: string;
  seq: number;
  score: State;
  nextAt: number;
}>(
  {
    matchId: { type: String, required: true, unique: true },
    predictionVersion: { type: Number, default: 0 },
    seq: { type: Number, required: true },
    nextAt: { type: Number, required: true },
    score: { type: Schema.Types.Mixed, required: true },
  },
  { versionKey: false, strict: 'throw' },
);
const deliveries = new Schema<Ball>(
  {
    matchId: { type: String, required: true },
    cycle: Number,
    seq: { type: Number, required: true },
    innings: Number,
    over: Number,
    ball: Number,
    type: String,
    batter: String,
    bowler: String,
    extras: Number,
    extraType: String,
    totalRuns: Number,
    runs: Number,
    legal: Boolean,
    wicket: Boolean,
    dismissal: String,
    outcome: String,
    timestamp: Number,
    score: { type: Schema.Types.Mixed, required: true },
    commentaryStatus: String,
  },
  { versionKey: false, strict: 'throw' },
);
deliveries.index({ matchId: 1, seq: 1 }, { unique: true });
deliveries.index({ matchId: 1, cycle: 1, innings: 1, over: 1, seq: 1 });

export class Store {
  readonly conn = mongoose.createConnection();
  readonly matches = this.conn.model('Match', matches);
  readonly balls = this.conn.model('Ball', deliveries);
  readonly predictions = new Predictions(this);
  async open(uri: string) {
    await this.conn.openUri(uri, { serverSelectionTimeoutMS: 4000, maxPoolSize: 32, autoIndex: false });
    await this.matches.createIndexes();
    await this.balls.createIndexes();
    await this.predictions.tickets.createIndexes();
    await this.matches.updateOne(
      { matchId: 'demo' },
      { $setOnInsert: { seq: 0, score: fresh(), nextAt: 0 } },
      { upsert: true },
    );
    // One-time compatibility repair for a Phase 1 score, guarded by its cursor.
    const current = await this.snapshot();
    if (current.openedOver === undefined) {
      const last = current.seq ? (await this.after(current.seq - 1, current.seq))[0] : undefined;
      const openedOver = last?.over ?? 0;
      const history = await this.balls
        .find({
          matchId: 'demo',
          cycle: current.cycle,
          innings: current.innings,
          over: openedOver,
          seq: { $lte: current.seq },
        })
        .select({ totalRuns: 1 })
        .lean();
      await this.matches.updateOne(
        { matchId: 'demo', seq: current.seq },
        {
          $set: {
            'score.openedOver': openedOver,
            'score.overRuns': history.reduce((v, b) => v + b.totalRuns, 0),
            'score.boardRevision': current.seq,
          },
        },
      );
    }
  }
  async head() {
    return (
      await this.matches.findOne({ matchId: 'demo' }).select({ seq: 1, nextAt: 1 }).lean().orFail()
    ).seq;
  }
  async snapshot() {
    return (await this.matches.findOne({ matchId: 'demo' }).lean().orFail()).score as State;
  }
  async after(seq: number, through = Number.MAX_SAFE_INTEGER, limit = 0): Promise<Ball[]> {
    return (await this.balls
      .find({ matchId: 'demo', seq: { $gt: seq, $lte: through } }, { _id: 0 })
      .sort({ seq: 1 })
      .limit(limit)
      .lean()) as Ball[];
  }
  // MongoDB's sequence and due-time check fences a delayed producer after a lease change.
  async append(seed: number, now = Date.now(), manual = false): Promise<Ball | undefined> {
    const due = manual ? {} : { nextAt: { $lte: now } };
    const eligible = manual || (await this.matches.exists({ matchId: 'demo', ...due }));
    if (!eligible) return;
    return this.conn.transaction(
      async (session) => {
        const before = await this.matches
          .findOne({ matchId: 'demo', ...due })
          .session(session)
          .lean();
        if (!before) return;
        const event = deliver(
          before.score as State,
          choose(seed, before.seq + 1),
          Math.max(now, before.score.updatedAt),
        );
        const updated = await this.matches.updateOne(
          { matchId: 'demo', seq: before.seq, ...due },
          { $set: { score: event.score, seq: event.seq, nextAt: event.timestamp + INTERVAL } },
          { session },
        );
        if (!updated.modifiedCount) return;
        await this.balls.create([event], { session });
        await this.predictions.settle(event, session);
        return event;
      },
      { readPreference: 'primary', writeConcern: { w: 'majority' } },
    );
  }
  async close() {
    await this.conn.close();
  }
}
