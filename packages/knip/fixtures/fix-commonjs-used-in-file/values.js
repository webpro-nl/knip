exports.parse = value => value.trim();
exports.format = value => value;
module.exports.lines = value => value.split('\n');
exports['quoted'] = value => value;
exports.cached = value => value;
exports.cached.store = new Map();
exports.unused = value => value;
exports.read = value => [
  exports.parse(value),
  module.exports.format(value),
  exports.lines(value),
  exports['quoted'](value),
];
