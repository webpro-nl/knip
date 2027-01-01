const EMPTY_TREE = {};

module.exports = function mergeTrees(inputTrees) {
  return inputTrees.length === 0 ? EMPTY_TREE : inputTrees;
};

module.exports.isEmptyTree = tree => tree === EMPTY_TREE;
module.exports.overrideEmptyTree = () => {};
