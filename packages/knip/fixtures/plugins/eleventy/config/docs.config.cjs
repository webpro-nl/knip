const syntaxHighlight = require('@11ty/eleventy-plugin-syntaxhighlight');
const filters = require('./filters.cjs');

module.exports = eleventyConfig => {
  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addFilter('upper', filters.upper);
  eleventyConfig.addPassthroughCopy('assets/copy-code.js');
  eleventyConfig.addPassthroughCopy('js');
};
