import { z } from 'zod';
import { Tier } from './barrel';
import { Color, Currency, Plan, Role, Shape, Status as State } from './enums';
import { Level, level, parseSize, Size, Unit, unit } from './level';

Color.Red;
Currency.Euro;
Level.Low;
Plan.Free;
Role.Admin;
Size.Small;
State.Active;
Unit.pixel;

z.nativeEnum(Role);
z.nativeEnum(State);
z.nativeEnum(Tier);
z.literal(Shape.Circle);

const toSchemas = (enums: Record<string, string>[]) => enums.map(e => z.nativeEnum(e));

const parseColor = (Color: Record<string, string>) => z.nativeEnum(Color);

toSchemas([Currency]);
parseColor({});
parseSize({});
level.parse('low');
unit.parse('px');
