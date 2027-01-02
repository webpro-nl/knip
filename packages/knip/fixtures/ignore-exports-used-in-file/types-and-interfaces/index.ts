import { usedFunction } from './imported';
import type { NamedShape } from './extended';

usedFunction({ message: 'Hello, world!' });

const shape: NamedShape = { name: 'square', size: 1 };
shape;
