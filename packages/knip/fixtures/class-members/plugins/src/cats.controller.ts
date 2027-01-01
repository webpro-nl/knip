import { Controller, Get as Route, type OnModuleInit } from '@nestjs/common';
import type { CatsService } from './cats.service';
import { Log } from './log';

@Controller('cats')
export class CatsController implements OnModuleInit {
  constructor(private readonly cats: CatsService) {}

  onModuleInit() {}

  @Route()
  findAll() {
    const { names } = this.cats;
    return names;
  }

  @Log()
  logged() {}
}
