import type { Cycle } from '../../session/types.ts';
import type { ModuleGraph } from '../../types/module-graph.ts';
import { getRuntimeSuccessors } from '../utils.ts';

const NO_SUCCESSORS = new Set<string>();

/**
 * Find the shortest cycle through each import between `files`, the files of one strongly connected component.
 *
 * Breadth-first search from each file, until every file that imports it is reached. Files are sorted and imports
 * followed in path order, so the result does not depend on the order of files or imports. A cycle starts at its
 * first file in path order. A file that imports itself is left to the caller.
 */
const findShortestCycles = (files: string[], getSuccessors: (filePath: string) => Set<string>) => {
  const cycles: Cycle[] = [];
  const seen = new Set<string>();
  const size = files.length;
  const indices = new Map<string, number>();
  const successors: number[][] = [];
  const predecessors: number[][] = [];
  const queue = new Int32Array(size);
  const parent = new Int32Array(size);
  const reachedFrom = new Int32Array(size).fill(-1);
  const closesFrom = new Int32Array(size).fill(-1);

  files.sort();

  for (let i = 0; i < size; i++) {
    indices.set(files[i], i);
    successors.push([]);
    predecessors.push([]);
  }

  for (let i = 0; i < size; i++) {
    for (const filePath of getSuccessors(files[i])) {
      const successor = indices.get(filePath);
      if (successor === undefined || successor === i) continue;
      successors[i].push(successor);
      predecessors[successor].push(i);
    }
    successors[i].sort((a, b) => a - b);
  }

  const addCycle = (source: number, last: number) => {
    const path: number[] = [];
    for (let id = last; id !== source; id = parent[id]) path.push(id);
    path.push(source);
    path.reverse();
    let start = 0;
    for (let i = 1; i < path.length; i++) if (path[i] < path[start]) start = i;
    const members = path.slice(start).concat(path.slice(0, start));
    const key = members.join();
    if (seen.has(key)) return;
    seen.add(key);
    const cycle: Cycle = [];
    for (const id of members) cycle.push(files[id]);
    cycle.push(cycle[0]);
    cycles.push(cycle);
  };

  for (let source = 0; source < size; source++) {
    let pending = predecessors[source].length;
    for (const origin of predecessors[source]) closesFrom[origin] = source;
    reachedFrom[source] = source;
    queue[0] = source;
    for (let head = 0, tail = 1; pending > 0 && head < tail; head++) {
      const id = queue[head];
      for (const next of successors[id]) {
        if (reachedFrom[next] === source) continue;
        reachedFrom[next] = source;
        parent[next] = id;
        queue[tail++] = next;
        if (closesFrom[next] !== source) continue;
        addCycle(source, next);
        if (--pending === 0) break;
      }
    }
  }

  return cycles;
};

/**
 * Find circular dependencies across the entire module graph.
 *
 * Tarjan's strongly connected components over the runtime imports not in `ignoredFlags`, then the shortest cycle
 * through each import of a component. Every import on a cycle is part of at least one reported cycle. Which cycles
 * are reported and where each starts depends on the imports only, not on the order of files or imports.
 *
 * `low` is the earliest visited file that a file can reach, and Infinity once its component is complete.
 */
export const findAllCycles = (graph: ModuleGraph, ignoredFlags?: number): Cycle[] => {
  const cycles: Cycle[] = [];
  const ids = new Map<string, number>();
  const files: string[] = [];
  const low: number[] = [];
  const stack: number[] = [];
  const path: number[] = [];
  const iterators: Array<Iterator<string>> = [];

  const getSuccessors = (filePath: string) => {
    const node = graph.get(filePath);
    return node ? getRuntimeSuccessors(node, ignoredFlags) : NO_SUCCESSORS;
  };

  const visit = (filePath: string) => {
    const id = files.length;
    ids.set(filePath, id);
    files.push(filePath);
    low.push(id);
    stack.push(id);
    path.push(id);
    iterators.push(getSuccessors(filePath).values());
  };

  for (const root of graph.keys()) {
    if (ids.has(root)) continue;

    visit(root);

    while (path.length > 0) {
      const id = path[path.length - 1];
      const next = iterators[iterators.length - 1].next();

      if (!next.done) {
        const successor = ids.get(next.value);
        if (successor === undefined) visit(next.value);
        else if (successor === id) cycles.push([next.value, next.value]);
        else if (low[successor] < low[id]) low[id] = low[successor];
        continue;
      }

      path.pop();
      iterators.pop();

      if (low[id] !== id) {
        const caller = path[path.length - 1];
        if (low[id] < low[caller]) low[caller] = low[id];
      } else if (stack[stack.length - 1] === id) {
        stack.pop();
        low[id] = Infinity;
      } else {
        const component: string[] = [];
        for (const member of stack.splice(stack.lastIndexOf(id))) {
          low[member] = Infinity;
          component.push(files[member]);
        }
        for (const cycle of findShortestCycles(component, getSuccessors)) cycles.push(cycle);
      }
    }
  }

  return cycles;
};
