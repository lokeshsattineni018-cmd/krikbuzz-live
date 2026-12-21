import { Controller, Get } from '@nestjs/common';
@Controller('api')
export class Health {
  @Get('health') health() {
    return { status: 'ok' };
  }
}
