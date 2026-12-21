import { satteri } from '@astrojs/markdown-satteri';
import starlight from '@astrojs/starlight';
import starlightBlog from 'starlight-blog';
import type { ExpressiveCodeTheme } from '@astrojs/starlight/expressive-code';
import { defineConfig } from 'astro/config';
import { fixInternalLinks } from './plugins/fixInternalLinks.ts';
import { transformDirectives } from './plugins/transformDirectives.ts';

declare module 'astro/jsx-runtime' {
  // @ts-expect-error Remove once withastro/astro#19101 is released
  export function Fragment(): any;
}

const setForeground = (theme: ExpressiveCodeTheme, scope: string, value: string) => {
  const settings = theme.settings.find(setting => setting.scope?.includes(scope));
  if (settings) settings.settings.foreground = value;
};

export default defineConfig({
  site: 'https://knip.dev',
  base: '/',
  // @ts-expect-error
  sitemap: false,
  trailingSlash: 'never',
  redirects: {
    '/guides/commonjs': '/guides/working-with-commonjs',
    '/guides/writing-a-plugin': '/writing-a-plugin',
  },
  markdown: {
    processor: satteri({
      features: { directive: true },
      mdastPlugins: [fixInternalLinks, transformDirectives],
    }),
  },
  integrations: [
    starlight({
      title: 'Knip',
      logo: {
        light: './src/assets/title-light.svg',
        dark: './src/assets/title-dark.svg',
        replacesTitle: true,
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/webpro-nl/knip' },
        { icon: 'blueSky', label: 'Bluesky', href: 'https://bsky.app/profile/webpro.nl' },
        { icon: 'npm', label: 'npm', href: 'https://www.npmx.dev/package/knip' },
      ],
      components: {
        Head: './src/components/Head.astro',
        Footer: './src/components/Footer.astro',
      },
      customCss: ['./src/styles/custom.css', './src/fonts/font-face.css'],
      editLink: {
        baseUrl: 'https://github.com/webpro-nl/knip/edit/main/packages/docs/',
      },
      sidebar: [
        {
          label: 'Start here',
          items: [
            'overview/getting-started',
            'explanations/how-knip-works',
            'overview/first-cleanup',
            'overview/configuration',
            'explanations/why-use-knip',
          ],
        },
        {
          label: 'Configuration & discovery',
          items: [
            'explanations/entry-files',
            'explanations/plugins',
            'guides/configuring-project-files',
            'features/production-mode',
            'reference/configuration-hints',
            'features/bulk-suppressions',
            'features/compilers',
            'features/script-parser',
            'features/source-mapping',
            'features/custom-elements',
            'guides/namespace-imports',
            'guides/working-with-commonjs',
          ],
        },
        {
          label: 'Monorepos',
          items: ['features/monorepos-and-workspaces', 'features/integrated-monorepos', 'features/catalogs'],
        },
        {
          label: 'Troubleshooting',
          items: [
            'guides/troubleshooting',
            'guides/handling-issues',
            'reference/known-issues',
            'features/auto-fix',
            'reference/faq',
            'reference/related-tooling',
          ],
        },
        {
          label: 'Integration',
          items: ['guides/adopt-gradually', 'guides/using-knip-in-ci', 'guides/performance', 'reference/integrations'],
        },
        {
          label: 'Reference',
          items: [
            'reference/cli',
            'reference/configuration',
            'reference/dynamic-configuration',
            'reference/issue-types',
            'features/rules-and-filters',
            'reference/jsdoc-tsdoc-tags',
            'features/reporters',
            'reference/plugins',
            'overview/features',
            'explanations/comparison-and-migration',
            'playground',
          ],
        },
        {
          label: 'Contributing',
          items: [
            'guides/contributing',
            'guides/issue-reproduction',
            {
              label: 'Writing A Plugin',
              items: ['writing-a-plugin', 'writing-a-plugin/inputs', 'writing-a-plugin/argument-parsing'],
            },
          ],
        },
      ],
      expressiveCode: {
        emitExternalStylesheet: true,
        styleOverrides: {
          // @ts-expect-error deal with it
          'frm-tooltipSuccessBg': 'var(--sl-color-orange)',
          'frm-tooltipSuccessFg': 'var(--sl-color-white)',
          'frm-edBg': 'var(--sl-color-black)',
          'frm-edActTabBg': 'var(--sl-color-black)',
          'frm-edActTabBrdCol': 'var(--sl-color-black)',
          'frm-edTabBarBg': 'none',
          'frm-edTabBarBrdBtmCol': 'none',
          'frm-frameBoxShdCssVal': 'none',
        },
        frames: {
          showCopyToClipboardButton: true,
        },
        themes: ['min-dark'],
        customizeTheme: theme => {
          setForeground(theme, 'entity.name.tag', '#f68a22');
          setForeground(theme, 'entity.name.type', '#ededed');
          setForeground(theme, 'string', '#ededed');
          return theme;
        },
      },
      plugins: [
        starlightBlog({
          title: 'Blog',
          postCount: 7,
          recentPostCount: 5,
          prevNextLinksOrder: 'chronological',
          authors: {
            lars: {
              name: 'Lars Kappert',
              title: 'Knip it before you ship it',
              picture: '/authors/lars.jpg',
              url: 'https://webpro.nl/',
            },
          },
          metrics: {
            readingTime: true,
            words: 'rounded',
          },
        }),
      ],
    }),
  ],
});
