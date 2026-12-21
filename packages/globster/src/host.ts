export const O_NOFOLLOW = -1; // todo find actual value on non-windows

export interface Dirent<Name extends string | Buffer = string> {
  /**
   * Returns `true` if the `fs.Dirent` object describes a regular file.
   */
  isFile(): boolean;
  /**
   * Returns `true` if the `fs.Dirent` object describes a file system
   * directory.
   */
  isDirectory(): boolean;
  /**
   * Returns `true` if the `fs.Dirent` object describes a symbolic link.
   */
  isSymbolicLink(): boolean;
  /**
   * The file name that this `fs.Dirent` object refers to. The type of this
   * value is determined by the `options.encoding` passed to {@link GlobsterHost.readdir} or {@link GlobsterHost.readdirSync}.
   */
  name: Name;
}

export interface GlobsterHost {
  realpathSync(path: string): string;
  readdir(path: string, options: { withFileTypes: true }, callback: (err: Error | null, files: Dirent[]) => void): void;

  readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
  readFileSync(path: string, options: {}): string;

  statSync(
    path: string,
    options: {
      throwIfNoEntry: false;
    }
  ): Stats | undefined;
  lstatSync(
    path: string,
    options: {
      throwIfNoEntry: false;
    }
  ): Stats | undefined;
}

interface Stats {
  isFile(): boolean;
  isDirectory(): boolean;
}
