export interface BaseEntity {
  id: string;
}

export interface EventEnvelope {
  at: number;
}

export interface AuditTrail {
  actor: string;
}

export interface ArchiveMeta {
  reason: string;
}

export interface EventBusEvents {}

export interface EventDefaults {
  retries: number;
}

const defaults: EventDefaults = { retries: 3, timeout: 100 };

export const getDefaults = () => defaults;
