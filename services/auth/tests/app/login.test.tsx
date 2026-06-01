import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  RouterProvider,
  createMemoryHistory,
  createRouter,
} from '@tanstack/react-router';
import { routeTree } from '../../src/app/routeTree.gen';

vi.mock('../../src/app/lib/auth-client', () => ({
  authClient: {
    signIn: {
      email: vi.fn(),
    },
  },
}));

function renderAtPath(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree, history });
  return render(<RouterProvider router={router} />);
}

describe('Login page', () => {
  it('renders email and password fields', async () => {
    renderAtPath('/login');
    expect(
      await screen.findByLabelText(/email/i, { selector: 'input' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByLabelText(/password/i, { selector: 'input' }),
    ).toBeInTheDocument();
  });

  it('renders a sign-in submit button', async () => {
    renderAtPath('/login');
    expect(
      await screen.findByRole('button', { name: /sign in/i }),
    ).toBeInTheDocument();
  });

  it('links to signup and reset-password', async () => {
    renderAtPath('/login');
    expect(
      await screen.findByRole('link', { name: /create an account/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: /forgot/i }),
    ).toBeInTheDocument();
  });
});
