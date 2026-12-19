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
  const isActive: boolean[] = [];
  const successors: Array<number[] | undefined> = [];
  const predecessors: Array<number[] | undefined> = [];
  const closesFrom: number[] = [];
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
    isActive.push(true);
    successors.push(undefined);
    predecessors.push(undefined);
    closesFrom.push(-1);
    visitedFrom.push(-1);
    parent.push(-1);
    stack.push(id);
    path.push(id);
    const node = graph.get(filePath);
    iterators.push((node ? getRuntimeSuccessors(node, ignoredFlags) : NO_SUCCESSORS).values());
  };

  const link = (from: number, to: number) => {
    const outgoing = successors[from];
    if (outgoing) outgoing.push(to);
    else successors[from] = [to];
    const incoming = predecessors[to];
    if (incoming) incoming.push(from);
    else predecessors[to] = [from];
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

  const addCycles = (members: number[]) => {
    for (const id of members) successors[id]?.sort(byFilePath);

    for (const source of members) {
      const origins = predecessors[source];
      if (!origins) continue;
      let pending = origins.length;
      for (const origin of origins) closesFrom[origin] = source;
      if (closesFrom[source] === source) {
        addCycle(source, source);
        pending--;
      }

      const queue = [source];
      visitedFrom[source] = source;
      for (let head = 0; pending > 0 && head < queue.length; head++) {
        const id = queue[head];
        const outgoing = successors[id];
        if (!outgoing) continue;
        for (const successor of outgoing) {
          if (visitedFrom[successor] === source) continue;
          visitedFrom[successor] = source;
          parent[successor] = id;
          queue.push(successor);
          if (closesFrom[successor] !== source) continue;
          addCycle(source, successor);
          if (--pending === 0) break;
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
        if (known === undefined) {
          push(next.value);
        } else if (isActive[known]) {
          link(id, known);
          if (known < low[id]) low[id] = known;
        }
        continue;
      }

      path.pop();
      iterators.pop();

      if (low[id] !== id) {
        const caller = path[path.length - 1];
        link(caller, id);
        if (low[id] < low[caller]) low[caller] = low[id];
      } else if (stack[stack.length - 1] === id) {
        stack.pop();
        isActive[id] = false;
        if (successors[id]) cycles.push([files[id], files[id]]);
      } else {
        const members = stack.splice(stack.lastIndexOf(id));
        for (const member of members) isActive[member] = false;
        addCycles(members);
      }
    }
  }

  return cycles;
};
