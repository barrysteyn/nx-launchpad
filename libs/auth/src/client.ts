import { createAuthClient } from 'better-auth/react';
import {
  jwtClient,
  magicLinkClient,
  adminClient,
  organizationClient,
} from 'better-auth/client/plugins';

export { ADMIN_ROLE } from './types';
export type { AuthPayload } from './types';

export function createBrowserAuthClient(authUrl?: string) {
  return createAuthClient({
    baseURL: authUrl,
    plugins: [
      jwtClient(),
      magicLinkClient(),
      adminClient(),
      organizationClient(),
    ],
  });
}
