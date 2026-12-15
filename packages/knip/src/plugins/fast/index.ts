import type { Plugin, RegisterVisitors } from '../../types/config.ts';
import { createCustomElementVisitor } from '../_custom-elements/custom-element-visitor.ts';

// https://fast.design

const title = 'FAST';

const enablers = ['@microsoft/fast-element'];

const isFastSpecifier = (specifier: string): boolean => specifier === '@microsoft/fast-element';

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createCustomElementVisitor(ctx, isFastSpecifier, { baseClassName: 'FASTElement' }));
};

const plugin: Plugin = {
  title,
  enablers,
  registerVisitors,
};

export default plugin;
