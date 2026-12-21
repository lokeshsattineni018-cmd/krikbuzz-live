import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { Accounts } from '../auth/accounts';
import { Store } from '../database/store';
import type { Ball } from '../../../../packages/shared';

export const ADD_BALL = Symbol('manual-delivery');
function requireMatch(id: string) {
  if (id !== 'demo') throw new NotFoundException('Unknown match');
}
@Controller('api/matches/:id')
export class PlayController {
  constructor(
    @Inject(Accounts) private accounts: Accounts,
    @Inject(Store) private db: Store,
    @Inject(ADD_BALL) private add: () => Promise<Ball>,
  ) {}
  @Post('predictions')
  async predict(
    @Param('id') id: string,
    @Headers('authorization') authorization: string,
    @Body() body: unknown,
    @Headers('x-match-cycle') cycle?: string,
  ) {
    requireMatch(id);
    const user = await this.accounts.require(authorization);
    return this.db.predictions.submit(user, body, cycle);
  }
  @Get('predictions')
  @Header('Cache-Control', 'private, no-store')
  async history(@Param('id') id: string, @Headers('authorization') authorization: string) {
    requireMatch(id);
    return this.db.predictions.mine(await this.accounts.require(authorization));
  }
  @Get('leaderboard')
  @Header('Cache-Control', 'no-store')
  standings(@Param('id') id: string) {
    requireMatch(id);
    return this.db.predictions.board();
  }
  @Post('simulate')
  @HttpCode(200)
  async simulate(@Param('id') id: string, @Headers('authorization') authorization: string) {
    await this.accounts.require(authorization, true);
    requireMatch(id);
    return this.add();
  }
}
