import { login } from '../helpers/login';

export const config = {
  target: 'http://localhost:3000',
  engines: {
    playwright: {},
  },
  phases: [{ duration: 30, arrivalRate: 1 }],
};

export const scenarios = [
  {
    engine: 'playwright',
    testFunction: login,
  },
];
