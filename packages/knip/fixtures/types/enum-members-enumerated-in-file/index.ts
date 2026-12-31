import { Color, getColorNames } from './color';
import { getLevelName, Level } from './level';
import { getSecondRankName, Rank } from './rank';
import { isRole, Role } from './role';
import { getKeys, getNames, getValue, Shape } from './shape';
import { getDefaultSize, Size } from './size';

Color.Red;
Level.Debug;
Rank.Gold;
Role.Admin;
Shape.Circle;
Size.Small;

getColorNames();
getLevelName(1);
getSecondRankName();
isRole('admin');
getKeys({});
getValue({}, 'circle');
getNames({});
getDefaultSize();
