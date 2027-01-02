import type { Ticket } from './shapes.ts';

export function createTicket(): Ticket {
  return { id: '' };
}

export type { Ticket };
export type { Schedule } from './service.ts';
