import mongoose, { Schema } from 'mongoose';
import { INTERVAL, type Ball, type ChatMessage, type State } from '../../../../packages/shared';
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

type ChatStored = {
  id: string;
  matchId: string;
  cycle: number;
  cursor: number;
  userId: string;
  authorName: string;
  requestId: string;
  text: string;
  timestamp: Date;
};
const chatMessages = new Schema<ChatStored>(
  {
    id: { type: String, required: true },
    matchId: { type: String, required: true },
    cycle: { type: Number, required: true },
    cursor: { type: Number, required: true },
    userId: { type: String, required: true },
    authorName: { type: String, required: true },
    requestId: { type: String, required: true },
    text: { type: String, required: true },
    timestamp: { type: Date, required: true },
  },
  { versionKey: false, strict: 'throw' },
);
chatMessages.index({ id: 1 }, { unique: true });
chatMessages.index({ matchId: 1, cursor: 1 }, { unique: true });
chatMessages.index({ matchId: 1, userId: 1, requestId: 1 }, { unique: true });
chatMessages.index({ matchId: 1, cycle: 1, cursor: 1 });
const chatCursors = new Schema(
  { matchId: { type: String, required: true }, cursor: { type: Number, required: true, default: 0 } },
  { versionKey: false, strict: 'throw' },
);
chatCursors.index({ matchId: 1 }, { unique: true });

export class DuplicateChatRequest extends Error {}

export class Store {
  readonly conn = mongoose.createConnection();
  readonly matches = this.conn.model('Match', matches);
  readonly balls = this.conn.model('Ball', deliveries);
  readonly chatMessages = this.conn.model<ChatStored>('ChatMessage', chatMessages);
  readonly chatCursors = this.conn.model('ChatCursor', chatCursors);
  readonly predictions = new Predictions(this);
  async open(uri: string) {
    await this.conn.openUri(uri, { serverSelectionTimeoutMS: 4000, maxPoolSize: 32, autoIndex: false });
    await this.matches.createIndexes();
    await this.balls.createIndexes();
    await this.chatMessages.createIndexes();
    await this.chatCursors.createIndexes();
    const latestChat = await this.chatMessages.findOne({ matchId: 'demo' }).sort({ cursor: -1 }).lean();
    await this.chatCursors.updateOne(
      { matchId: 'demo' },
      { $setOnInsert: { cursor: latestChat?.cursor ?? 0 } },
      { upsert: true },
    );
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
  private publicChat(row: ChatStored): ChatMessage {
    return {
      id: row.id,
      matchId: row.matchId as 'demo',
      cycle: row.cycle,
      cursor: row.cursor,
      author: { id: row.userId, name: row.authorName },
      text: row.text,
      timestamp: row.timestamp.toISOString(),
    };
  }
  async chatByRequest(matchId: string, userId: string, requestId: string) {
    const row = await this.chatMessages.findOne({ matchId, userId, requestId }).lean();
    return row ? this.publicChat(row as ChatStored) : undefined;
  }
  async chatHead(matchId: string) {
    return (await this.chatCursors.findOne({ matchId }).select({ cursor: 1 }).lean())?.cursor ?? 0;
  }
  async createChat(input: {
    id: string;
    matchId: 'demo';
    userId: string;
    authorName: string;
    requestId: string;
    text: string;
  }): Promise<{ message: ChatMessage; inserted: boolean }> {
    try {
      let stored: ChatStored | undefined;
      await this.conn.transaction(
        async (session) => {
          const match = await this.matches
            .findOne({ matchId: input.matchId })
            .select({ 'score.cycle': 1 })
            .session(session)
            .lean();
          if (!match) throw new Error('Unknown match');
          const cursor = await this.chatCursors.findOneAndUpdate(
            { matchId: input.matchId },
            { $inc: { cursor: 1 }, $setOnInsert: { matchId: input.matchId } },
            { session, new: true, upsert: true, setDefaultsOnInsert: true },
          );
          if (!cursor) throw new Error('Could not allocate chat cursor');
          const row: ChatStored = {
            ...input,
            cycle: (match.score as State).cycle,
            cursor: cursor.cursor,
            timestamp: new Date(),
          };
          await this.chatMessages.create([row], { session });
          stored = row;
        },
        { readPreference: 'primary', writeConcern: { w: 'majority' } },
      );
      if (!stored) throw new Error('Chat transaction did not persist a message');
      return { message: this.publicChat(stored), inserted: true };
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 11000) throw error;
      const previous = await this.chatByRequest(input.matchId, input.userId, input.requestId);
      if (!previous) throw error;
      if (previous.text !== input.text) throw new DuplicateChatRequest('Idempotency key was used for different text');
      return { message: previous, inserted: false };
    }
  }
  async chatAfter(matchId: string, cursor: number, through: number, limit = 64) {
    const rows = await this.chatMessages
      .find({ matchId, cursor: { $gt: cursor, $lte: through } })
      .sort({ cursor: 1 })
      .limit(limit)
      .lean();
    return rows.map((row) => this.publicChat(row as ChatStored));
  }
  async chatPage(matchId: string, before: number | undefined, limit: number) {
    const head = await this.chatHead(matchId);
    const ceiling = Math.min(head, before === undefined ? head : before - 1);
    const rows = await this.chatMessages
      .find({ matchId, cursor: { $lte: ceiling } })
      .sort({ cursor: -1 })
      .limit(limit + 1)
      .lean();
    const more = rows.length > limit;
    const messages = rows.slice(0, limit).reverse().map((row) => this.publicChat(row as ChatStored));
    return { messages, cursor: head, nextBefore: more ? messages[0]?.cursor ?? null : null };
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
