const register = () => 1;

export class Base {
  overridden() {}
}

class Derived extends Base {
  override overridden() {}
}

export const derived = new Derived();

export class Service {
  used = 1;
  unusedProperty = 1;
  written = 1;
  sideEffect = register();

  /** Removed together with the method */
  unusedMethod() {
    return 1;
  }

  // Keep this comment
  usedMethod() {
    this.written = 2;
  }

  get unusedPair() {
    return 1;
  }

  set unusedPair(value: number) {
    value;
  }

  unusedOverload(value: string): void;
  unusedOverload(value: number): void;
  unusedOverload(value: unknown) {
    value;
  }

  last() {}
}
