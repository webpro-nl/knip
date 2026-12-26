import './events.augmentation.js';
import './events.meta-augmentation.js';
import { getDefaults } from './events.js';
import type { EventBusEvents } from './events.js';

export const handled: (keyof EventBusEvents)[] = [];

export const timeout = getDefaults().timeout;
