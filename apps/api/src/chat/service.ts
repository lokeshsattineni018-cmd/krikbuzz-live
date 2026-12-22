import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ChatMessage, User } from '../../../../packages/shared';
import { Store, DuplicateChatRequest } from '../database/store';
import { ChatRateLimited, ChatRateLimiter, RateStoreUnavailable } from './rate-limit';

export interface ChatModerator {
  check(matchId: string, text: string): Promise<'allow' | 'reject'>;
}

export class ChatService {
  constructor(
    private db: Store,
    private limiter: ChatRateLimiter,
    private moderator: ChatModerator,
    private publish: (message: ChatMessage) => void,
  ) {}
  async history(matchId: string, before: number | undefined, limit: number) {
    if (matchId !== 'demo') throw new NotFoundException('Unknown match');
    return this.db.chatPage(matchId, before, limit);
  }
  async send(matchId: string, user: User, text: string, requestId: string) {
    if (matchId !== 'demo') throw new NotFoundException('Unknown match');
    try {
      await this.limiter.consume(user.id);
    } catch (error) {
      if (error instanceof ChatRateLimited) throw error;
      if (error instanceof RateStoreUnavailable)
        throw new ServiceUnavailableException('Chat is temporarily unavailable. Try again shortly.');
      throw error;
    }

    const previous = await this.db.chatByRequest(matchId, user.id, requestId);
    if (previous) {
      if (previous.text !== text) throw new ConflictException('Idempotency key was used for different text.');
      return { message: previous };
    }

    let verdict: 'allow' | 'reject';
    try {
      verdict = await this.moderator.check(matchId, text);
    } catch {
      throw new ServiceUnavailableException('Moderation is temporarily unavailable. Try again shortly.');
    }
    if (verdict !== 'allow' && verdict !== 'reject')
      throw new ServiceUnavailableException('Moderation could not safely review this message.');
    if (verdict === 'reject')
      throw new UnprocessableEntityException('This message does not meet the chat guidelines.');

    try {
      const result = await this.db.createChat({
        id: randomUUID(),
        matchId,
        userId: user.id,
        authorName: user.name,
        requestId,
        text,
      });
      if (result.inserted) this.publish(result.message);
      return { message: result.message };
    } catch (error) {
      if (error instanceof DuplicateChatRequest)
        throw new ConflictException('Idempotency key was used for different text.');
      throw error;
    }
  }
}
