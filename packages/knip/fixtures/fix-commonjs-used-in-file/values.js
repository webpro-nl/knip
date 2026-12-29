exports.parse = value => value.trim();
exports.format = value => value;
module.exports.lines = value => value.split('\n');
exports['quoted'] = value => value;
exports.cached = value => value;
exports.cached.store = new Map();
exports.first = value => value[0];
exports.last = value => value[1];
exports.upper = value => value;
exports.unused = value => value;
exports.read = function (value) {
  const { first, last: end } = module.exports;
  return [
    exports.parse(value),
    module.exports.format(value),
    exports.lines(value),
    exports['quoted'](value),
    first(value),
    end(value),
    this.upper(value),
  ];
};
