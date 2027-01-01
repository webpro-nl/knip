export interface Runner {
  start(): void;
}

export class BaseRunner {
  start() {}

  stop() {}

  reset() {}

  pause() {}
}

export class FastRunner extends BaseRunner implements Runner {
  override reset() {}

  override pause() {}
}
