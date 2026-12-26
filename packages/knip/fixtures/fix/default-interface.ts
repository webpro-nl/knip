export default interface Props {
  name: string;
}

export function greet({ name }: Props) {
  return `Hello, ${name}`;
}
