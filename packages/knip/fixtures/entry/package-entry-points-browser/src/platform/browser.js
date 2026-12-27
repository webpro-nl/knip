import { Buffer } from 'buffer';
import { Readable } from 'stream';
import { request } from './xhr.js';

export const send = async url => Readable.from(Buffer.from(await request(url)));
