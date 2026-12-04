import { formatItem } from '../shared.ts';

export const onRequestGet = () => new Response(formatItem('item'));
