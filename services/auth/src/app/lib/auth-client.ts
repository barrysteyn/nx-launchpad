import { createBrowserAuthClient } from 'libs/auth/client';

export const authClient = createBrowserAuthClient(
  import.meta.env.VITE_AUTH_URL,
);
