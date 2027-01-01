export class Keyed {
  name = '';
  method() {}
}

export class Nested {
  label = '';
}

export class Serialized {
  id = 1;
  nested: Nested[] = [];
  toJSON() {
    return this;
  }
  unusedMethod() {}
}

export class Spread {
  value = 1;
  unusedMethod() {}
}

export class Listed {
  value = 1;
}

export class Looped {
  value = 1;
}

export class Literal {
  used = 1;
  unused = 1;
}

export class Assigned {
  written = 1;
  compared = 1;
  returned = 1;
  set setter(value: number) {
    value;
  }
}

export class Runner {
  run() {}
  unused() {}
}
