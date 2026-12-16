export interface KnexConfig {
  client?: string;
  connection?: unknown;
  migrations?: {
    directory?: string | string[];
    loadExtensions?: string[];
    tableName?: string;
  };
  seeds?: {
    directory?: string | string[];
    loadExtensions?: string[];
  };
}
