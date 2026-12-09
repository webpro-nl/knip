import type { Plugin, RegisterCompilers } from '../../types/config.ts';
import { vueAutoImportCompiler } from '../_vue/auto-import.ts';

// https://github.com/unplugin/unplugin-vue-components

const title = 'unplugin-vue-components';

const enablers = ['unplugin-vue-components'];

const registerCompilers: RegisterCompilers = ({ hasDependency, registerCompiler }) => {
  if (hasDependency('unplugin-vue-components'))
    registerCompiler({ extension: '.vue', compiler: vueAutoImportCompiler });
};

const plugin: Plugin = {
  title,
  enablers,
  registerCompilers,
};

export default plugin;
