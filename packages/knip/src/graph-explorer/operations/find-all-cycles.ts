import type { Cycle } from '../../session/types.ts';
import type { ModuleGraph } from '../../types/module-graph.ts';
import { getRuntimeSuccessors } from '../utils.ts';

const NO_SUCCESSORS = new Set<string>();

/**
 * Find circular dependencies across the entire module graph.
 *
 * Tarjan's strongly connected components over synchronous runtime edges, then the shortest cycle
 * through each edge of a component. Every import on a cycle is part of at least one reported cycle,
 * and which cycles are reported depends on the edges only, not on the order of files or imports.
 */
export const findAllCycles = (graph: ModuleGraph, ignoredFlags?: number): Cycle[] => {
  const cycles: Cycle[] = [];
  const seen = new Set<string>();
  const ids = new Map<string, number>();
  const files: string[] = [];
  const low: number[] = [];
  const component: number[] = [];
  const adjacency: number[][] = [];
  const visitedFrom: number[] = [];
  const parent: number[] = [];
  const stack: number[] = [];
  const path: number[] = [];
  const iterators: Array<Iterator<string>> = [];

  const byFilePath = (a: number, b: number) => (files[a] < files[b] ? -1 : 1);

  const push = (filePath: string) => {
    const id = files.length;
    ids.set(filePath, id);
    files.push(filePath);
    low.push(id);
    component.push(-1);
    adjacency.push([]);
    visitedFrom.push(-1);
    parent.push(-1);
    stack.push(id);
    path.push(id);
    const node = graph.get(filePath);
    iterators.push((node ? getRuntimeSuccessors(node, ignoredFlags) : NO_SUCCESSORS).values());
    return id;
  };

  const addCycle = (source: number, last: number) => {
    const members = [last];
    for (let id = last; id !== source;) members.push((id = parent[id]));
    members.reverse();
    let start = 0;
    for (let i = 1; i < members.length; i++) if (members[i] < members[start]) start = i;
    const rotated = start === 0 ? members : [...members.slice(start), ...members.slice(0, start)];
    const key = rotated.join();
    if (seen.has(key)) return;
    seen.add(key);
    const cycle: Cycle = [];
    for (const id of rotated) cycle.push(files[id]);
    cycle.push(cycle[0]);
    cycles.push(cycle);
  };

  const addCycles = (members: number[], root: number) => {
    for (const id of members) {
      const successors: number[] = [];
      for (const successor of adjacency[id]) if (component[successor] === root) successors.push(successor);
      adjacency[id] = successors.sort(byFilePath);
    }

    for (const source of members) {
      const queue = [source];
      visitedFrom[source] = source;
      for (let head = 0; head < queue.length; head++) {
        const id = queue[head];
        for (const successor of adjacency[id]) {
          if (successor === source) {
            addCycle(source, id);
          } else if (visitedFrom[successor] !== source) {
            visitedFrom[successor] = source;
            parent[successor] = id;
            queue.push(successor);
          }
        }
      }
    }
  };

  for (const root of graph.keys()) {
    if (ids.has(root)) continue;

    push(root);

    while (path.length > 0) {
      const id = path[path.length - 1];
      const next = iterators[iterators.length - 1].next();

      if (!next.done) {
        const known = ids.get(next.value);
        const successor = known ?? push(next.value);
        adjacency[id].push(successor);
        if (known !== undefined && component[known] === -1 && known < low[id]) low[id] = known;
        continue;
      }

      path.pop();
      iterators.pop();
      if (path.length > 0) {
        const caller = path[path.length - 1];
        if (low[id] < low[caller]) low[caller] = low[id];
      }

      if (low[id] !== id) continue;
      const members = stack.splice(stack.lastIndexOf(id));
      for (const member of members) component[member] = id;
      if (members.length > 1 || adjacency[id].includes(id)) addCycles(members, id);
    }
  }

  return cycles;
};
