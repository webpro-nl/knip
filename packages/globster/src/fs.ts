export interface Dirent {
  name: string;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
}

interface Stats {
  isFile(): boolean;
  isDirectory(): boolean;
}

export interface FileSystemAdapter {
  readdir(
    path: string,
    options: { withFileTypes: true },
    callback: (error: Error | null, entries: Dirent[]) => void
  ): void;
  readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
  statSync(path: string, options: { throwIfNoEntry: false }): Stats | undefined;
  lstatSync(path: string, options: { throwIfNoEntry: false }): Stats | undefined;
  realpathSync(path: string): string;
  readFileSync(path: string, options: { encoding: 'utf8' }): string;
}
