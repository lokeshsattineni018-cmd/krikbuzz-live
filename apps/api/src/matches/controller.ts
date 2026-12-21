import {
  Controller,
  Header,
  Get,
  Inject,
  Param,
  Query,
  BadRequestException,
  NotFoundException,
  Res,
} from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { once } from 'node:events';
import { nextWindow } from '../../../../packages/shared';
import { Store } from '../database/store';
import { sequence } from './query';

@Controller('api/matches')
export class Matches {
  constructor(@Inject(Store) private db: Store) {}
  @Get() @Header('Cache-Control', 'no-store') async matches() {
    const score = await this.db.snapshot();
    return { matches: [{ ...score, nextPrediction: nextWindow(score) }] };
  }
  @Get(':id/balls') async deliveries(
    @Param('id') id: string,
    @Query('since') value: unknown,
    @Res() response: ServerResponse,
  ) {
    if (id !== 'demo') throw new NotFoundException('Unknown match');
    const since = sequence(value);
    if (since < 0) throw new BadRequestException('Invalid sequence');
    // Freeze this request's boundary. Deliver one JSON object in small chunks.
    const high = await this.db.head();
    const cancel = new AbortController();
    response.once('close', () => cancel.abort());
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.write('{"balls":[');
    let cursor = since;
    try {
      while (cursor < high && !response.destroyed) {
        const page = await this.db.after(cursor, high, 128);
        if (!page.length || page[0].seq !== cursor + 1) throw Error('Incomplete history');
        if (response.destroyed) return;
        const chunk = (cursor === since ? '' : ',') + JSON.stringify(page).slice(1, -1);
        if (!response.write(chunk)) await once(response, 'drain', { signal: cancel.signal });
        cursor = page[page.length - 1].seq;
      }
      response.end(']}');
    } catch {
      response.destroy();
    }
  }
}
