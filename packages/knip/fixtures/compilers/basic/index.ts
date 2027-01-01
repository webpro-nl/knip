import identifier from './module.mdx';
import Component from './Component.vue';
import { createApp, defineAsyncComponent } from 'vue';

identifier;
createApp(Component);
defineAsyncComponent(() => import('./Lazy.vue'));
