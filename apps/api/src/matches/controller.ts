import {Controller,Get,Inject,Param,Query,BadRequestException,NotFoundException} from '@nestjs/common';
import {Store} from '../database/store';
import {sequence} from './query';
@Controller('api/matches')
export class Matches {
 constructor(@Inject(Store) private db:Store){}
 @Get() async matches(){return {matches:[await this.db.snapshot()]}}
 @Get(':id/balls')async deliveries(@Param('id') id:string,@Query('since') value:unknown){
  if(id!=='demo')throw new NotFoundException('Unknown match');
  const since=sequence(value);
  if(since<0)throw new BadRequestException('Invalid sequence');
  return {balls:await this.db.after(since,await this.db.head())};
 }
}
