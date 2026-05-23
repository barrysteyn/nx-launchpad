import type {
  AppEnv as FrameworkAppEnv,
  FrameworkBindings,
} from '@framework/types';

// PROJECT_NAME is injected at deploy time via `--var PROJECT_NAME:$PROJECT_NAME`,
// not declared in wrangler.jsonc — so it must be listed here for type-safety.
export type Bindings = FrameworkBindings & {
  PROJECT_NAME: string;
};

export type AppEnv = FrameworkAppEnv<Bindings>;
