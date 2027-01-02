import type { ExternalConfig } from 'external-types';
import type { Holiday, Schedule, Season } from './shapes.ts';

export function nextHoliday(): Holiday {
  return { date: '' };
}

export function currentSeason(): Season {
  return { name: '' };
}

export function loadConfig(): ExternalConfig {
  return { key: '' };
}

export function getSchedule(): Schedule {
  return { days: 0 };
}

export type { Holiday };
export type { Season } from './shapes.ts';
export type { ExternalConfig };
export type { Schedule };
