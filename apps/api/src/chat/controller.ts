import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  Inject,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { Accounts } from '../auth/accounts';
import { ChatService } from './service';
import { chatCursor, chatText, idempotencyKey } from './input';
import { ChatRateLimited } from './rate-limit';

@Controller('api/matches/:id/chat')
export class ChatController {
  constructor(
    @Inject(Accounts) private accounts: Accounts,
    @Inject(ChatService) private chat: ChatService,
  ) {}
  @Get()
  history(
    @Param('id') id: string,
    @Query('before') rawBefore: unknown,
    @Query('limit') rawLimit: unknown,
  ) {
    const before = chatCursor(rawBefore);
    const limit = rawLimit === undefined ? 50 : chatCursor(rawLimit);
    if (before === null || (rawLimit !== undefined && (limit === null || limit === undefined || limit > 100)))
      throw new BadRequestException('Invalid chat history cursor or limit.');
    return this.chat.history(id, before, limit ?? 50);
  }
  @Post()
  async send(
    @Param('id') id: string,
    @Headers('authorization') bearer: string | undefined,
    @Headers('idempotency-key') rawKey: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    const user = await this.accounts.require(bearer);
    const text = chatText(body);
    const requestId = idempotencyKey(rawKey);
    if (!text || !requestId)
      throw new BadRequestException('Provide a valid message of at most 500 characters and an Idempotency-Key UUID.');
    try {
      return await this.chat.send(id, user, text, requestId);
    } catch (error) {
      if (error instanceof ChatRateLimited) {
        response.setHeader('Retry-After', String(error.retryAfterSeconds));
        throw new HttpException({
          statusCode: 429,
          message: 'You can send at most five messages every ten seconds.',
          retryAfter: error.retryAfterSeconds,
        }, 429);
      }
      throw error;
    }
  }
}
