import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
  locale: param => (param === 'de' || param === 'en' ? param : undefined),
});
