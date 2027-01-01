const greeting = 'żółw 🐢';

export class CatsService {
  names = [greeting];

  private secret = 1;

  /** @public */
  tagged() {}

  ignored() {}

  onModuleDestroy() {}

  'quoted-name'() {}

  get unusedAccessor() {
    return 1;
  }

  set unusedAccessor(value: number) {}

  overloaded(value: string): void;
  overloaded(value: number): void;
  overloaded(value: unknown) {}
}
