import { Buffer } from 'buffer';
import { Readable } from 'stream';
import fetch from 'node-fetch';

export const send = async url => {
  const response = await fetch(url);
  return Readable.from(Buffer.from(await response.arrayBuffer()));
};
