import { greet } from '../../shared/greet.ts';

export const onRequestGet = () => new Response(greet());
