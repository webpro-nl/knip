import type { Document } from 'yaml';
import type { ParseResult } from 'oxc-parser';
import type { ResolverFactory } from 'oxc-resolver';
import type { Missing } from './missing.js';
import type { MissingPackage } from 'missing-package';

export type ImportedTypes = [Document, ParseResult, ResolverFactory, Missing, MissingPackage];
