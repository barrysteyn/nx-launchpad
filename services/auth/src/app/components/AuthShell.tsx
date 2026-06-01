import type { ReactNode } from 'react';
import { BRAND } from '../lib/brand';
import { Icons } from './icons';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="hidden lg:flex relative overflow-hidden auth-grid">
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-2.5 text-foreground">
            <span className="inline-flex w-9 h-9 items-center justify-center rounded-md bg-foreground text-background">
              <Icons.Logo className="w-5 h-5" />
            </span>
            <div className="leading-tight">
              <div className="font-semibold tracking-tight text-[15px]">
                {BRAND.name}
              </div>
              <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                {BRAND.tagline}
              </div>
            </div>
          </div>

          <div className="space-y-6 max-w-md">
            <div className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted-foreground">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-chart-2 mr-2 align-middle" />
              {BRAND.version}
            </div>
            <h1 className="text-[34px] leading-[1.05] tracking-tight font-semibold text-foreground text-balance">
              {BRAND.headline}
            </h1>
            <p className="text-muted-foreground text-[15px] leading-relaxed">
              {BRAND.blurb}
            </p>
            <div className="flex items-center gap-3 pt-2">
              <div className="flex -space-x-2">
                {BRAND.socialProof.avatars.map((a, i) => (
                  <span
                    key={i}
                    className="w-7 h-7 rounded-full border-2 border-background font-mono text-[10px] flex items-center justify-center text-white"
                    style={{ background: a.color }}
                  >
                    {a.initials}
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {BRAND.socialProof.label}{' '}
                <span className="text-foreground font-medium">
                  {BRAND.socialProof.count}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-px bg-border rounded-md overflow-hidden border">
            {BRAND.stats.map((s) => (
              <div key={s.label} className="bg-background px-4 py-3">
                <div className="font-mono text-[15px] text-foreground">
                  {s.value}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      <main className="flex flex-col items-center justify-center px-6 py-10 bg-background">
        <div className="lg:hidden flex items-center gap-2.5 mb-8">
          <span className="inline-flex w-9 h-9 items-center justify-center rounded-md bg-foreground text-background">
            <Icons.Logo className="w-5 h-5" />
          </span>
          <div className="font-semibold tracking-tight">{BRAND.name}</div>
        </div>
        <div className="w-full max-w-sm fade-up">{children}</div>
        <footer className="w-full max-w-sm mt-10 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="font-mono">{BRAND.legal.copyright}</span>
          <div className="flex gap-4">
            {BRAND.legal.links.map((l) => (
              <a key={l.label} className="hover:text-foreground" href={l.href}>
                {l.label}
              </a>
            ))}
          </div>
        </footer>
      </main>
    </div>
  );
}
