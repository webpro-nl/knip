import { CatsController } from './cats.controller';
import { CatsService } from './cats.service';

new CatsController(new CatsService());
