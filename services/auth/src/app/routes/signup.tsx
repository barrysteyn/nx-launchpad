import { createFileRoute, Link, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { authClient } from '../lib/auth-client';
import { safeRedirect } from '../lib/safe-redirect';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/Button';
import { FormError } from '../components/FormError';
import { Input } from '../components/Input';
import { Spinner } from '../components/Spinner';
import { Icons } from '../components/icons';

type SignupSearch = { redirect_uri?: string };

export const Route = createFileRoute('/signup')({
  validateSearch: (search: Record<string, unknown>): SignupSearch => ({
    redirect_uri:
      typeof search.redirect_uri === 'string' ? search.redirect_uri : undefined,
  }),
  component: SignupPage,
});

const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'] as const;
const STRENGTH_COLORS = [
  'var(--border)',
  'var(--destructive)',
  'var(--chart-4)',
  'var(--chart-2)',
  'var(--chart-2)',
] as const;

function scorePassword(pw: string): number {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

function SignupPage() {
  const search = useSearch({ from: '/signup' });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const callbackURL = safeRedirect(search.redirect_uri);
  const strength = scorePassword(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) {
      setErr('Tell us your name.');
      return;
    }
    if (!email.includes('@')) {
      setErr('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErr('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    const { error } = await authClient.signUp.email({
      name,
      email,
      password,
      callbackURL,
    });
    setLoading(false);
    if (error) {
      setErr(error.message ?? 'Sign-up failed');
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <AuthShell>
        <div className="space-y-3 text-center">
          <h2 className="text-[26px] tracking-tight font-semibold text-foreground">
            Check your inbox
          </h2>
          <p className="text-sm text-muted-foreground">
            We sent a verification email to{' '}
            <span className="text-foreground font-medium">{email}</span>.
          </p>
          <p className="text-[11px] text-muted-foreground font-mono pt-4">
            (No email yet? Email delivery is disabled in development — you're
            already signed in.)
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="space-y-1.5 mb-7">
        <h2 className="text-[26px] tracking-tight font-semibold text-foreground">
          Create your workspace
        </h2>
        <p className="text-sm text-muted-foreground">
          Already have one?{' '}
          <Link
            to="/login"
            search={
              search.redirect_uri
                ? { redirect_uri: search.redirect_uri }
                : undefined
            }
            className="text-foreground font-medium underline underline-offset-4 decoration-border hover:decoration-foreground"
          >
            Sign in
          </Link>
          .
        </p>
      </div>

      <form className="grid gap-4" onSubmit={submit}>
        <Input
          id="name"
          label="Full name"
          placeholder="Maya Chen"
          autoComplete="name"
          required
          pill
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          id="email"
          type="email"
          label="Work email"
          placeholder="maya@company.com"
          autoComplete="email"
          required
          pill
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div>
          <Input
            id="password"
            type={showPw ? 'text' : 'password'}
            label="Password"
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
          <div className="flex items-center gap-2 mt-2">
            <div className="flex gap-1 flex-1">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-1 flex-1 rounded-full transition-colors"
                  style={{
                    background:
                      i <= strength
                        ? STRENGTH_COLORS[strength]
                        : 'var(--border)',
                  }}
                />
              ))}
            </div>
            <span className="text-[11px] font-mono text-muted-foreground w-12 text-right">
              {STRENGTH_LABELS[strength]}
            </span>
          </div>
        </div>

        <FormError message={err} />

        <p className="text-[11px] text-muted-foreground leading-relaxed">
          By creating an account you agree to our{' '}
          <a
            href="#"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Terms
          </a>{' '}
          and acknowledge our{' '}
          <a
            href="#"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Privacy Policy
          </a>
          .
        </p>

        <Button
          type="submit"
          size="lg"
          disabled={loading}
          className="rounded-full! h-11"
        >
          {loading ? (
            <>
              <Spinner />
              Creating workspace…
            </>
          ) : (
            <>
              Create workspace
              <Icons.Arrow className="w-4 h-4" />
            </>
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
