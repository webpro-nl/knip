export enum Role {
  Admin = 'admin',
  Editor = 'editor',
  Viewer = 'viewer',
}

const roles = new Set<string>(Object.values(Role));

export const isRole = (value: string): value is Role => roles.has(value);
