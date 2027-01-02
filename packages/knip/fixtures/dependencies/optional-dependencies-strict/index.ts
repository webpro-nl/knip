import { format } from 'prettier';
import sharp from 'sharp';

export async function getWatcher() {
  try {
    return await import('fsevents');
  } catch {
    return null;
  }
}

export const resize = (input: string) => sharp(input).resize(200).toBuffer();

export const pretty = (source: string) => format(source, { parser: 'babel' });
