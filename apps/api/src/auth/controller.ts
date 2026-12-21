import { Controller, Body, Post, Inject, HttpCode, Headers, Ip, Header } from '@nestjs/common';
import { Accounts } from './accounts';

@Controller('api/auth')
export class AuthController {
  constructor(@Inject(Accounts) private accounts: Accounts) {}
  @Post('signup')
  @Header('Cache-Control', 'no-store')
  signup(@Body() body: unknown, @Ip() ip: string) {
    return this.accounts.authenticate('signup', body, ip);
  }
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  login(@Body() body: unknown, @Ip() ip: string) {
    return this.accounts.authenticate('login', body, ip);
  }
  @Post('logout')
  @HttpCode(204)
  async logout(@Headers('authorization') bearer?: string) {
    await this.accounts.logout(bearer);
  }
}
