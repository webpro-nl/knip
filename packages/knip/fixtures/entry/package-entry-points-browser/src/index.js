import { encode } from './encode.js';
import { send } from './platform/node.js';

export const get = url => send(encode(url));
