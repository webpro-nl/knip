import type { ParsedArgs } from '../../util/parse-args.ts';
import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, RegisterCompilers, ResolveConfig } from '../../types/config.ts';
import { isDirectory } from '../../util/fs.ts';
import { type Input, toEntryPath, toEntry } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import compileSchema from './compiler.ts';
import type { PrismaConfig } from './types.ts';

// https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration
// https://www.prisma.io/docs/orm/reference/prisma-config-reference
// https://www.prisma.io/docs/orm/prisma-schema/overview/location#prisma-schema-location

const title = 'Prisma';

const enablers = ['prisma', /^@prisma\/.*/];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const entry: string[] = ['prisma/schema.prisma', 'schema.prisma'];

const config: string[] = [
  'prisma.config.{js,ts,mjs,cjs,mts,cts}',
  '.config/prisma.{js,ts,mjs,cjs,mts,cts}',
  'package.json',
];

const resolveSchema = (path: string, cwd: string) => {
  if (!isDirectory(cwd, path)) {
    return toEntryPath(path, { dir: cwd });
  }
  // Multi-file schema directory
  return toEntry(join(toAbsolute(path, cwd), '**/*.prisma'));
};

const resolveConfig: ResolveConfig<PrismaConfig> = async (config, options) => {
  const inputs: Input[] = [];

  // Binary
  if (config.seed) {
    // package.json
    inputs.push(...options.getInputsFromScripts(config.seed));
  } else if (config.migrations?.seed) {
    // Prisma config file
    inputs.push(...options.getInputsFromScripts(config.migrations.seed));
  }
  for (const input of inputs) input.dir ??= options.cwd;

  // Entry/Schema
  if (config.schema) {
    // package.json and Prisma config file
    inputs.push(resolveSchema(config.schema, options.configFileDir));
  }

  return inputs;
};

const registerCompilers: RegisterCompilers = ({ registerCompiler, hasDependency, dependencies }) => {
  if (hasDependency('prisma')) {
    const hasPrismaClient = dependencies.has('@prisma/client');
    registerCompiler({ extension: '.prisma', compiler: text => compileSchema(text, hasPrismaClient) });
  }
};

const args: Args = {
  config: true,
  resolveInputs: (parsed: ParsedArgs, { cwd }) => {
    const inputs: Input[] = [];
    if (typeof parsed['schema'] === 'string') {
      inputs.push(resolveSchema(parsed['schema'], cwd));
    }
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  entry,
  config,
  args,
  resolveConfig,
  registerCompilers,
};

export default plugin;
