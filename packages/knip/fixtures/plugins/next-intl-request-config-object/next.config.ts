import createNextIntlPlugin from 'next-intl/plugin';

export default createNextIntlPlugin({ requestConfig: './src/lib/i18n.ts' })({});
