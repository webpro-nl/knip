import picomatch from 'picomatch';
import type { OutDirsMap, Plugin, ResolveConfig, ResolveOutDirs } from '../../types/config.ts';
import { isFile, loadJSON } from '../../util/fs.ts';
import { toEntryPath } from '../../util/input.ts';
import { getEntrySpecifiersFromManifest } from '../../util/package-json.ts';
import { join, relative } from '../../util/path.ts';
import type { NgPackageConfig } from './types.ts';

// https://github.com/ng-packagr/ng-packagr/blob/72b6a17aaf0533d10d6c8b8d462c12540cc60c6a/docs/copy-assets.md
// https://github.com/ng-packagr/ng-packagr/blob/72b6a17aaf0533d10d6c8b8d462c12540cc60c6a/src/lib/ng-package/entry-point/write-package.transform.ts

const title = 'ng-packagr';

const enablers = ['ng-packagr'];

const resolveOutDirs: ResolveOutDirs = async ({ cwd, manifest }) => {
  const configFilePath = join(cwd, 'ng-package.json');
  if (!isFile(configFilePath)) return [];
  const { assets = [] }: NgPackageConfig = await loadJSON(configFilePath);

  const isCopiedInPlace = picomatch(assets.filter((asset): asset is string => typeof asset === 'string'));
  const pairs: OutDirsMap[] = [];
  for (const specifier of getEntrySpecifiersFromManifest(manifest)) {
    const filePath = join(cwd, specifier);
    if (isCopiedInPlace(relative(cwd, filePath))) continue;
    for (const asset of assets) {
      if (typeof asset === 'string') continue;
      const { glob, ignore } = asset;
      const id = relative(join(cwd, asset.output), filePath);
      if (id && (picomatch.isMatch(id, glob, { ignore, dot: true }) || picomatch.isMatch(glob, id))) {
        pairs.push({ srcDir: join(cwd, asset.input, id), outDir: filePath });
      }
    }
  }
  return pairs;
};

const config = ['**/ng-package.json'];

const resolveConfig: ResolveConfig<NgPackageConfig> = config => [
  toEntryPath(config.lib?.entryFile ?? 'src/public_api.ts', { production: true }),
];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  resolveOutDirs,
};

export default plugin;
