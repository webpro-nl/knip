import { send } from './partial-module';

jest.mock('./partial-module', () => ({
  ...(jest.requireActual('./partial-module') as object),
  send: jest.fn(),
}));

send();
