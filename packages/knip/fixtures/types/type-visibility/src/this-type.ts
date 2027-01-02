// The only reference to an export in this file is the parameter of a private helper that returns a `this` member
export interface TreeNode {
  parent: this;
}
export interface UnusedTreeOptions {
  stale: boolean;
}
const readParent = (node: TreeNode) => node.parent;
export const getParent = () => readParent(null!);
