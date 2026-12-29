import picomatch from 'picomatch';
import type { OutDirsMap, Plugin, ResolveOutDirs } from '../../types/config.ts';
import { isFile, loadJSON } from '../../util/fs.ts';
import { _glob, negate } from '../../util/glob.ts';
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

  const filePaths = Array.from(getEntrySpecifiersFromManifest(manifest), specifier => join(cwd, specifier));
  const pairs: OutDirsMap[] = [];
  for (const asset of assets) {
    if (typeof asset === 'string') continue;
    const inputDir = join(cwd, asset.input);
    const patterns = [asset.glob, ...(asset.ignore ?? []).map(negate)];
    const assetPaths = Array.from(_glob({ cwd: inputDir, patterns }), path => relative(inputDir, path));
    for (const filePath of filePaths) {
      const assetPath = relative(join(cwd, asset.output), filePath);
      if (assetPaths.some(path => picomatch.isMatch(path, assetPath))) {
        pairs.push({ srcDir: join(inputDir, assetPath), outDir: filePath });
      }
    }
  }
  return pairs;
};

const plugin: Plugin = {
  title,
  enablers,
  resolveOutDirs,
};

export default plugin;
