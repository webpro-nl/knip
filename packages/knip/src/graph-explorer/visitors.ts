/* oxlint-disable @typescript-eslint/no-invalid-void-type */
import { IMPORT_STAR } from '../constants.ts';
import type { ImportMaps } from '../types/module-graph.ts';

type PassThroughReExportCallback = (identifier: string, sources: Set<string>) => boolean | void;

type AliasReExportCallback = (identifier: string, alias: string, sources: Set<string>) => boolean | void;

type NamespaceReExportCallback = (namespace: string, sources: Set<string>) => boolean | void;

export const forEachPassThroughReExport = (importMaps: ImportMaps, callback: PassThroughReExportCallback): boolean => {
  for (const [identifier, sources] of importMaps.reExport ?? []) {
    if (identifier === IMPORT_STAR) continue;
    if (callback(identifier, sources) === false) return false;
  }
  return true;
};

export const forEachAliasReExport = (importMaps: ImportMaps, callback: AliasReExportCallback): boolean => {
  for (const [identifier, aliasMap] of importMaps.reExportAs ?? []) {
    for (const [alias, sources] of aliasMap) {
      if (callback(identifier, alias, sources) === false) return false;
    }
  }
  return true;
};

export const forEachNamespaceReExport = (importMaps: ImportMaps, callback: NamespaceReExportCallback): boolean => {
  for (const [namespace, sources] of importMaps.reExportNs ?? []) {
    if (callback(namespace, sources) === false) return false;
  }
  return true;
};

export const getStarReExportSources = (importMaps: ImportMaps) => importMaps.reExport?.get(IMPORT_STAR);

export const getPassThroughReExportSources = (importMaps: ImportMaps, identifier: string) =>
  importMaps.reExport?.get(identifier);

export const getAliasReExportMap = (importMaps: ImportMaps, identifier: string) =>
  importMaps.reExportAs?.get(identifier);

export const getNamespaceReExportSources = (importMaps: ImportMaps, namespace: string) =>
  importMaps.reExportNs?.get(namespace);
