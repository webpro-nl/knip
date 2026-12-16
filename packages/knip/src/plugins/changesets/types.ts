export type ChangesetsConfig = {
  $schema?: string;
  changelog: string | string[];
  commit?: boolean | string | string[];
};
