import { Config } from '@stencil/core';
import { reactOutputTarget } from '@stencil/react-output-target';

export const config: Config = {
  namespace: 'MyApp',
  outputTargets: [reactOutputTarget()],
};
