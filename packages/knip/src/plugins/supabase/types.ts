type SupabaseFunctionConfig = {
  entrypoint?: string;
};

export type SupabaseConfig = {
  functions?: Record<string, SupabaseFunctionConfig>;
};
