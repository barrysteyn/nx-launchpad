import type {
  AppEnv as FrameworkAppEnv,
  FrameworkBindings,
} from '@framework/types';

// === This service's bindings ===
// Extends `FrameworkBindings` with anything specific to this rest-api service.
// `PROJECT_NAME` is injected at deploy time via `--var PROJECT_NAME:$PROJECT_NAME`
// and is service-branding, not used by framework middleware.
export type Bindings = FrameworkBindings & {
  PROJECT_NAME: string;
};

// === The concrete AppEnv user route handlers see ===
// User route files annotate `Hono<AppEnv>` from `@api/_types` to get full
// type-safety on both service-specific bindings AND framework-set variables.
// The underscore prefix marks this as a non-route file — auto-mount skips it.
export type AppEnv = FrameworkAppEnv<Bindings>;
