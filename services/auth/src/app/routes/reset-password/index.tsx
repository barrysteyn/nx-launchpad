import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { authClient } from '../../lib/auth-client';
import { AuthShell } from '../../components/AuthShell';
import { Button } from '../../components/Button';
import { FormError } from '../../components/FormError';
import { Input } from '../../components/Input';
import { Spinner } from '../../components/Spinner';
import { Icons } from '../../components/icons';

export const Route = createFileRoute('/reset-password/')({
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!email.includes('@')) {
      setErr('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      // Ignore the result: never reveal whether the email exists.
      await authClient.requestPasswordReset({
        email,
        redirectTo: '/reset-password/confirm',
      });
    } catch {
      // Swallow network/CORS/5xx errors too — surfacing them would defeat
      // the enumeration-protection of the always-success UI. The user can
      // retry from the same screen if they don't receive an email.
    }
    setLoading(false);
    setSent(true);
  }

  if (sent) {
    return (
      <AuthShell>
        <div className="space-y-3 text-center">
          <h2 className="text-[26px] tracking-tight font-semibold text-foreground">
            Check your inbox
          </h2>
          <p className="text-sm text-muted-foreground">
            We sent a password reset link to{' '}
            <span className="text-foreground font-medium">{email}</span>.
          </p>
          <p className="text-[11px] text-muted-foreground font-mono pt-4">
            (No email yet? Email delivery is disabled in development.)
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="space-y-1.5 mb-7">
        <h2 className="text-[26px] tracking-tight font-semibold text-foreground">
          Reset your password
        </h2>
        <p className="text-sm text-muted-foreground">
          Enter your email and we'll send a link to set a new one.
        </p>
      </div>

      <form className="grid gap-4" onSubmit={submit}>
        <Input
          id="email"
          type="email"
          label="Email"
          placeholder="you@company.com"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Icons.User className="w-4 h-4" />}
          pill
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
              Sending link…
            </>
          ) : (
            <>
              Send reset link
              <Icons.Arrow className="w-4 h-4" />
            </>
          )}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          Remembered it?{' '}
          <Link
            to="/login"
            className="text-foreground font-medium underline underline-offset-4 decoration-border hover:decoration-foreground"
          >
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
