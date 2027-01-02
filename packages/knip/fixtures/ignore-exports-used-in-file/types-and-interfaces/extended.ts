export class BaseShape {
  size = 0;
}

export interface NamedShape extends BaseShape {
  name: string;
}
