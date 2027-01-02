// The only reference to an export in this file is the return type of a private helper, declared after its call
export interface DownloadFile {
  name: string;
}
export interface UnusedDownloadOptions {
  stale: boolean;
}
export const listDownloads = () => readDownloads();
const readDownloads = (): DownloadFile[] => [];
