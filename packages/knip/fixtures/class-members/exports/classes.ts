export { Before };

class Before {
  used() {}
  unused() {}
}

class Renamed {
  used() {}
  unused() {}
}

export { Renamed as Alias };

export const Expression = class {
  used() {}
  unused() {}
};

export class Twice {
  used() {}
  unused() {}
}

export { Twice as Again };
