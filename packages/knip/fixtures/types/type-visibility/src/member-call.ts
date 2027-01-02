// The only reference to an export in this file is the return type of a method on a private object
export interface UploadFile {
  name: string;
}
export interface UnusedUploadOptions {
  stale: boolean;
}
const uploads = {
  list: (): UploadFile[] => [],
};
export const listUploads = () => uploads.list();
