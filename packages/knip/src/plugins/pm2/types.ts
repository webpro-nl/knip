export type PM2Application = {
  script?: string;
  cwd?: string;
  interpreter?: string;
  exec_interpreter?: string;
  node_args?: string | string[];
  interpreter_args?: string | string[];
};

type PM2Applications = PM2Application | PM2Application[];

type PM2RootConfig = PM2Application & {
  apps?: PM2Applications;
};

export type PM2Config = PM2RootConfig | PM2Application[];
