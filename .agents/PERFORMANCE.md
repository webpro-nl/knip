# Knip performance reference

What the performance work on knip core has established: where time goes, what
shipped, what's a proven dead end, what's load-bearing, the architectural
constraints, and the levers worth pursuing.

## 0. Current state

Knip core sits at its practical cold-run optimization floor on the obvious
levers. The easy and medium wins are banked: warm runs are roughly 2× faster
than early 2026, mostly from caching. Every remaining cold-run lever has been
measured, and each one either fails its bar or regresses:

- Parallelism (worker threads and child-process forks): a proven dead end.
- Moving AST analysis to Rust (`oxc_semantic`): tried, regressed.
- Glob fan-out consolidation: falsified. Resolution dedup: near-floor.

The wins left need one of two big bets: the hard Rust path (a fused
parse+semantic native crate, weeks of work) or a different axis (daemon mode for
repeat-run latency). There's no quick large-repo wall-clock win without one of
those.

## 1. Where time goes

On large repos, in rough order of cost:

1. **Parse + traverse + module-graph build** (the `walkAndAnalyze` loop). The
   dominant phase. Per file: read, native oxc parse, JS visitor walk, resolve
   each import. It's serial and single-threaded, and peak memory lives here. On
   a big monorepo the time splits roughly evenly across native parse, module
   resolution, the JS visitor walk, and per-file record building.
2. **Unused-detection analysis** (walking the reverse import graph per export).
   Second-heaviest, and it can go super-linear on barrel-heavy or
   re-export-heavy code. `analyzeGraph` measures initial analysis and session
   re-analysis.
3. **Glob crawl.** One listing per directory per run, shared by every glob. The
   walker in `packages/globster` loads gitignore rules as it visits each
   directory.
4. **Per-workspace plugin pass.** Config-file globbing plus dynamically
   importing real tool configs (vite, jest, eslint, and so on). Scales with
   workspaces × plugins.

Shape matters. Many-workspace monorepos are glob- and resolution-heavy. Large
single-package repos are parse- and traverse-heavy. Small repos are dominated by
fixed startup and config load.

**On GC:** single-threaded GC pause is small, smaller than the profiler's tick
attribution implies. But per-file JS allocation (Sets, Maps, closures) is what
caps parallelism, through allocator and GC contention across V8 isolates. So
reducing allocations helps throughput-per-core (by unblocking parallelism) far
more than it helps single-thread wall time.

## 2. Instrumentation

`--performance` times a hand-picked set of functions. `--performance-fn <name>`
filters to one and is repeatable, including plugin methods without also passing
`--performance`. Config and analysis boundaries include
`loadResolvedConfigFile`, `parseConfiguration`, `createOptions`, `build`, and
`analyzeGraph`.

`--memory` samples heap at phase marks. `-u` prints run time with additional
startup time in parentheses, without function instrumentation. Run time starts
before option creation; startup includes Node initialization, module loading,
and argument parsing. Timing stops before performance tables are printed, so use
external timing for complete spawn-to-exit latency. Add `-n` and `NO_COLOR=1`
for clean output.

Don't trust the table blindly. Its blind spots:

- Native oxc internal phases are not broken out from the JS parse wrapper.
- Parent and child timings overlap (the walk loop contains parse, visitor, and
  imports/exports), so percentages sum well past 100%.
- GC, I/O wait, reporting, and fixing aren't captured separately.

## 3. Benchmark methodology

- **Use 5-run warm means, minimum.** Small-repo variance swings 5–10% or more,
  so a 1–2% effect needs many samples. Reject anything under the noise floor:
  roughly 3% on mid and large repos, 10% on small ones.
- **Count filesystem calls as well as time.** Added glob, stat and read calls on
  a common path are a cost even when wall time stays inside the noise floor.
  Count them on a large real project and avoid them with a cheap guard.
- **Discard the cold run** (jiti, disk, and JIT warmup). Compare two builds
  back-to-back in one session, since system state drifts between sessions.
- **Measure on an idle machine.** Readings taken while other agents ran swung
  from +4% to -4% on the same comparison, and a full run on a large repo can
  exceed 1 GB RSS, so run one at a time.
- **On macOS:** warm runs drift slowly upward from thermal and disk effects, so
  an identical baseline and change read as noise. `--prof` mis-symbolizes JIT
  frames to the nearest C++ symbol; read the bottom-up profile, or use
  `--cpu-prof` with speedscope.
- **Correctness gate for every change:** output byte-identical to main (cold and
  warm, cache and no-cache), smoke suite green, tsc clean. Run the full suite
  for fix, format, or reporter changes.
- **Fixture repos** are real projects with dependencies installed. Cover both
  shapes: large single-package and many-workspace monorepo.

## 4. Shipped wins

The wins that landed were almost all caching, not hot-loop micro-opts: a
module-resolution cache (keyed by directory and specifier), skip-read-and-parse
on a cache hit, a glob-result cache, and cache-I/O surgery. Together these
roughly halved warm runs and cut peak heap substantially. A walker that shares
listings across a run replaced tinyglobby. Replaying 2,006 recorded glob queries
reduced directory reads from 37,824 to 12,987. The six measured workloads took
65–76% less time on Node 26.

## 5. Dead ends (measured; don't re-chase)

- **Parallelism (workers and forks).** The per-file pipeline caps at about 2×
  and plateaus around four cores, while pure parsing scales about 6×. The cause
  is JS-side per-file allocation contention across isolates, a property of the
  workload rather than the dispatch. Net gains land below the worth-shipping bar
  and regress small repos. Revisit only after allocations are reduced.
- **Moving AST analysis to Rust (an `oxc_semantic` sidecar).** It regressed
  instead of helping. The sidecar re-parses every file (a double parse), and
  most of the JS walk and per-file allocations stay, so GC never drops.
  Extending oxc's raw-transfer buffer with scope data is a dead end (the Rust
  structures aren't flat), and the upstream request to expose semantics was
  closed. If revived, the only viable shape is a fused native crate that parses
  once and returns both AST and scope data, which is weeks of work plus
  native-binary maintenance.
- **Glob fan-out consolidation.** Merging per-workspace and per-plugin globs
  either regressed or only helped the no-cache path while regressing the cached
  path. Shared directory listings removed the repeated crawl instead.
- **Builtin `fs.glob`.** Node 20 lacks this API. On Node 26 the string exclusion
  callback sees only a basename for some nested entries. The builtin returned
  2,866 excluded paths. Sentry took 2.55 s with the builtin and 0.16 s with the
  walker.
- **Resolution dedup beyond the existing cache.** Negative-caching is already
  done, the error-path fallback resolver almost never helps, and the big
  redundancy (the same bare package re-resolved from many directories) can't be
  safely deduped, because resolution is genuinely directory-dependent (nearest
  tsconfig and node_modules). A prior resolution shortcut already caused a
  correctness divergence.
- **Allocation and hot-loop micro-opts.** These repeatedly netted noise or
  worse: inlining blew V8's inline budget, object pooling can't help stored
  objects, and visitor-dispatch tweaks don't move the needle. Optimize at the
  call-graph level (the redundant work), not the function body. Measure; don't
  theorize.
- **A hand-written AST walk switch** is obsolete: oxc-parser already ships a
  generated switch-based walker.

## 6. Load-bearing (don't "simplify")

Much of the glob and gitignore intricacy exists for a specific, tested reason.
The walker and the gitignore engine live in `packages/globster` (`globster`),
whose README gives the evidence. Each of these looks removable but isn't:

- One gitignore engine for the crawl and for point queries. The crawl never
  opens an ignored directory, so nothing filters glob results afterwards.
- Pruning runs picomatch on each pattern's directory prefixes with the file
  options, so `(site)`, `[id]` and hidden directories follow the file rules.
- Each run shares listings and applies its ignore rules throughout its tree,
  including submodules. Other working trees load rules on first use. Watch and
  session changes reset the glob state.
- A directory shares its parent's rule chain unless a rule advances on its name
  (418 of 1,516 on Sanity build one). Names match by set, prefix and suffix
  first: one regex with leading `.*` alternatives took 74% of CPU on Sentry.
- Git's semantics, compared with `git check-ignore` on fixtures: the last match
  wins across files, nothing below an excluded directory is re-included, and the
  comment, escape and class rules. Worktrees: `.git` files and `commondir`.
- The engine includes its cwd and ancestors. Git rules apply below that start.
  Knip excludes `node_modules`. The walker skips `.git` unless a literal pattern
  prefix names it.
- Matching is case-sensitive. Outside Git repositories, ancestor `.gitignore`
  files apply up to the filesystem root.
- Cache inputs: listed directories and files by mtime, metadata directories by
  kind (`git add` rewrites `.git`), unlisted ancestors by `.gitignore` presence.
- Not following symlinks in a crawl. Workspace discovery follows them but skips
  links to an ancestor or to their own directory (circular workspaces).
- Outside glob: char-code constants in hot string scanning (named beats magic
  numbers), the production-suffix `!` convention (modeling it structurally is a
  cross-cutting config-contract change), and the precomputed workspace-directory
  lookup used per file.

## 7. Architectural constraints (for any parallelism or restructure)

- One thread, one shared analyzer for all workspaces. The traversal is a serial
  BFS whose work-list grows mid-loop as files are discovered while parsing, so a
  worker can't know its full input upfront.
- The reverse import index is built incrementally as files merge, mutating other
  files' nodes, so graph assembly must stay serial. Workers can only return
  compact per-file records to merge on the main thread.
- The resolver isn't shareable across threads; each worker needs its own.
- Config evaluation needs a real working-directory change for some plugins,
  which is process-global and so mutually exclusive with in-process parallel
  config eval. It's currently scoped and sequential, so it's safe, but it
  forecloses that parallelism.
- Ordering: config and plugin files first (they affect plugin enablement), and a
  directory's rules, its ancestors' first, before its entries are filtered.

## 8. Levers worth pursuing (ranked, with honest cost)

1. **A fused parse+semantic native crate.** The only path that both cuts
   single-thread cold time and unblocks parallelism: parse once, return AST and
   scope data together. Weeks of work plus ongoing native-binary maintenance.
2. **Daemon mode.** A different axis. Big speedup on repeat runs (CI,
   pre-commit, IDE, watch), where startup, module load, and globbing are paid
   once. The biggest user-facing win. About a week.
3. **Bundle knip into one file.** A small cold-run win that also unlocks the V8
   code cache and single-binary distribution.
4. **Demand-driven two-pass** (an imports-only pass to skip dead-file analysis).
   Project-dependent, and limited because there's no cheap imports-only lexer.
5. **Re-measure parallelism, but only after allocations are reduced.** That's
   the one condition under which it might revive.

## 9. Open follow-ups (lower stakes)

- An oxc-resolver upgrade makes a local rootDirs workaround redundant, but it's
  blocked on an npm release and a nested-paths regression. Fix branches exist.
- AST-visitor de-duplication is real but fiddly because of oxc's AST types, and
  needs someone fluent in them. Graph-explorer control-flow cleanups sit in
  reachability-critical code and want careful review.
