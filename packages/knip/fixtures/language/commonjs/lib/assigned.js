exports.isString = obj => typeof obj === 'string';
exports.slug = str => str.toLowerCase();
exports.clamp = (value, range) => Math.min(Math.max(value, range[0]), range[1]);
