import { createFileRoute, Link, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { authClient } from '../../lib/auth-client';
import { AuthShell } from '../../components/AuthShell';
import { Button } from '../../components/Button';
import { FormError } from '../../components/FormError';
import { Input } from '../../components/Input';
import { Spinner } from '../../components/Spinner';
import { Icons } from '../../components/icons';

type ConfirmSearch = { token?: string };

export const Route = createFileRoute('/reset-password/confirm')({
  validateSearch: (search: Record<string, unknown>): ConfirmSearch => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: ConfirmResetPage,
});

function ConfirmResetPage() {
  const search = useSearch({ from: '/reset-password/confirm' });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (password.length < 8) {
      setErr('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setErr('Passwords do not match.');
      return;
    }
    if (!search.token) {
      setErr('Invalid or missing reset token.');
      return;
    }
    setLoading(true);
    const { error } = await authClient.resetPassword({
      newPassword: password,
      token: search.token,
    });
    setLoading(false);
    if (error) {
      setErr(error.message ?? 'Failed to reset password');
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <AuthShell>
        <div className="space-y-3 text-center">
          <h2 className="text-[26px] tracking-tight font-semibold text-foreground">
            Password updated
          </h2>
          <p className="text-sm text-muted-foreground">
            You can now sign in with your new password.
          </p>
          <div className="pt-4">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-sm text-foreground font-medium underline underline-offset-4 decoration-border hover:decoration-foreground"
            >
              Sign in
              <Icons.Arrow className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="space-y-1.5 mb-7">
        <h2 className="text-[26px] tracking-tight font-semibold text-foreground">
          Set a new password
        </h2>
        <p className="text-sm text-muted-foreground">
          Choose a strong password you don't use elsewhere.
        </p>
      </div>

      <form className="grid gap-4" onSubmit={submit}>
        <Input
          id="password"
          type={showPw ? 'text' : 'password'}
          label="New password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          required
          pill
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPw((s) => !s)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? (
                <Icons.EyeOff className="w-4 h-4" />
              ) : (
                <Icons.Eye className="w-4 h-4" />
              )}
            </button>
          }
        />
        <Input
          id="confirm"
          type={showPw ? 'text' : 'password'}
          label="Confirm new password"
          placeholder="Re-type your password"
          autoComplete="new-password"
          required
          pill
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />

        <FormError message={err} />

        <Button
          type="submit"
          size="lg"
          disabled={loading}
          className="rounded-full! h-11"
        >
          {loading ? (
            <>
              <Spinner />
              Updating…
            </>
          ) : (
            <>
              Reset password
              <Icons.Arrow className="w-4 h-4" />
            </>
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
