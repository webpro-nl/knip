import { User } from '@fixtures/api';
import { Session } from './session';

new User().usedByClient;

export const read = (session: Circular<Session>, untyped: any) => {
  const { usedByGlobalType } = session;
  return [usedByGlobalType, untyped.usedByAny];
};

read(new Session(), new Session());
