import st from './colors.ts';
import type { ExportsTreeNode } from '../graph-explorer/operations/build-exports-tree.ts';

export interface TraceMemberStatus {
  identifier: string;
  referenced: boolean;
}

export const formatTrace = (
  node: ExportsTreeNode,
  toRelative: (path: string) => string,
  isReferenced: boolean,
  memberStatuses?: TraceMemberStatus[],
  localUsage?: string
): string => {
  const lines: string[] = [];

  const file = st.white;
  const id = st.cyanBright;
  const ref = st.cyanBright;
  const via = st.dim;
  const ok = st.green;
  const fail = st.red;
  const dim = st.dim;

  const entryMarker = node.isEntry ? dim(' ⎆') : '';
  lines.push(`${file(toRelative(node.filePath))}${dim(':')}${id(node.identifier)}${entryMarker}`);

  const formatVia = (child: ExportsTreeNode): string => {
    if (!child.via) return id(child.identifier);
    const parts = child.identifier.split('.');
    const name = parts[0];
    const rest = parts.slice(1).join('.');
    const nameDisplay = child.originalId ? `${id(child.originalId)}${dim(' → ')}${id(name)}` : id(name);
    return `${via(child.via)}${dim('[')}${nameDisplay}${rest ? `${dim('.')}${id(rest)}` : ''}${dim(']')}`;
  };

  const formatChild = (child: ExportsTreeNode, prefix: string, isLast: boolean) => {
    const connector = isLast ? '└── ' : '├── ';
    const childPrefix = isLast ? '    ' : '│   ';
    const entryMarker = child.isEntry ? dim(' ⎆') : '';
    const isLeaf = child.children.length === 0;
    const leafMarker = isLeaf ? (isReferenced ? ok(' ✓') : fail(' ✗')) : '';

    lines.push(
      `${dim(prefix)}${dim(connector)}${file(toRelative(child.filePath))}${dim(':')}${formatVia(child)}${entryMarker}${leafMarker}`
    );

    if (child.refs.length > 0) {
      const refsPrefix = isLeaf ? ' ' : '│';
      lines.push(
        `${dim(prefix)}${dim(childPrefix)}${dim(refsPrefix)} ${dim('refs: [')}${child.refs.map(r => ref(r)).join(dim(', '))}${dim(']')}`
      );
    }

    for (let i = 0; i < child.children.length; i++) {
      formatChild(child.children[i], prefix + childPrefix, i === child.children.length - 1);
    }
  };

  for (let i = 0; i < node.children.length; i++) {
    formatChild(node.children[i], '', i === node.children.length - 1);
  }

  if (node.children.length === 0) {
    const leafMarker = isReferenced ? ok(' ✓') : fail(' ✗');
    lines.push(`${dim(`└── (${localUsage ?? 'no imports found'})`)}${leafMarker}`);
  }

  if (memberStatuses && memberStatuses.length > 0) {
    const parts = memberStatuses.map(m => {
      const marker = m.referenced ? ok(' ✓') : fail(' ✗');
      return `${id(m.identifier)}${marker}`;
    });
    lines.push(`${dim('    members: [')}${parts.join(dim(', '))}${dim(']')}`);
  }

  return lines.join('\n');
};
