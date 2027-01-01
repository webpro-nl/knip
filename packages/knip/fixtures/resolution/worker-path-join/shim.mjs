import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const viewerRequest = { entry: path.join(__dirname, 'lambda/viewer-request.ts') };
