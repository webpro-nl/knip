import utils from './lib/default-members.cjs';
import reporterUtils from './lib/default-argument.cjs';
import constants from './lib/default-enumerated.cjs';
import theme from './lib/default-object.mjs';
import { palette as tones } from './lib/aliased-named.mjs';

const { createMap } = utils;

utils.isString(createMap());
stub(reporterUtils, 'isBrowser');
Object.keys(constants);
theme.color;
tones.color;
