import { ALIAS_TAG, BETA_TAG, INTERNAL_TAG, PUBLIC_TAG } from '../constants.ts';
import type { Tags } from '../types/options.ts';

export const splitTags = (rawTags: string[]) => {
  const tags = rawTags.flatMap(tag => tag.split(','));
  return tags.reduce<Tags>(
    ([incl, excl], rawTag) => {
      const tag = rawTag.trim();
      const match = tag.match(/\w+/);
      if (match) (tag.startsWith('-') ? excl : incl).push(`@${match[0]}`);
      return [incl, excl];
    },
    [[], []]
  );
};

export const hasTag = (tags: string[], jsDocTags: Set<string>) => tags.some(tag => jsDocTags.has(tag));

export const shouldIgnore = (jsDocTags: Set<string>, tags: Tags) => {
  const [includeJSDocTags, excludeJSDocTags] = tags;
  if (includeJSDocTags.length > 0 && !hasTag(includeJSDocTags, jsDocTags)) return true;
  if (excludeJSDocTags.length > 0 && hasTag(excludeJSDocTags, jsDocTags)) return true;
  return false;
};

export const isAlwaysIgnored = (jsDocTags: Set<string>) =>
  jsDocTags.has(PUBLIC_TAG) || jsDocTags.has(BETA_TAG) || jsDocTags.has(ALIAS_TAG);

export const getShouldIgnoreHandler = (isProduction: boolean) => (jsDocTags: Set<string>) =>
  isAlwaysIgnored(jsDocTags) || (isProduction && jsDocTags.has(INTERNAL_TAG));

export const getShouldIgnoreTagHandler = (tags: Tags) => (jsDocTags: Set<string>) => shouldIgnore(jsDocTags, tags);
