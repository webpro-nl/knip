import * as NS from './my-module.js';
import local = require('./local.js');
import external = require('external');
import utils = require('./utils.js');
import something = NS.something;
utils.format(1);
local;
external;
something;
