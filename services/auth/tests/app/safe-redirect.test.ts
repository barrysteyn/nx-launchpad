import { describe, expect, it } from 'vitest';
import { safeRedirect } from '../../src/app/lib/safe-redirect';

const ALLOWED = ['https://staging.example.com', 'http://localhost:5173'];

describe('safeRedirect', () => {
  it('passes through a normal relative path', () => {
    expect(safeRedirect('/dashboard')).toBe('/dashboard');
    expect(safeRedirect('/orgs/abc/settings?tab=billing')).toBe(
      '/orgs/abc/settings?tab=billing',
    );
  });

  it('defaults to / when undefined', () => {
    expect(safeRedirect(undefined)).toBe('/');
  });

  it('rejects absolute URLs whose origin is not allowlisted', () => {
    expect(safeRedirect('https://evil.com', ALLOWED)).toBe('/');
    expect(safeRedirect('http://evil.com/path', ALLOWED)).toBe('/');
  });

  it('accepts absolute URLs whose origin is in the allowlist', () => {
    expect(safeRedirect('https://staging.example.com/dash', ALLOWED)).toBe(
      'https://staging.example.com/dash',
    );
    expect(safeRedirect('http://localhost:5173/', ALLOWED)).toBe(
      'http://localhost:5173/',
    );
  });

  it('rejects allowlisted host on a non-allowlisted port', () => {
    // origin includes the port — localhost:5174 is a different origin from :5173
    expect(safeRedirect('http://localhost:5174/', ALLOWED)).toBe('/');
  });

  it('rejects javascript: URLs even with an allowlist', () => {
    expect(safeRedirect('javascript:alert(1)', ALLOWED)).toBe('/');
  });

  it('rejects protocol-relative URLs', () => {
    expect(safeRedirect('//evil.com/path', ALLOWED)).toBe('/');
    expect(safeRedirect('//evil.com', ALLOWED)).toBe('/');
  });

  it('rejects backslash-bypass open-redirects', () => {
    // Browsers normalize `\` to `/` during URL parsing, so `/\evil.com/x`
    // would otherwise pass the relative-path shortcut.
    expect(safeRedirect('/\\evil.com/phish', ALLOWED)).toBe('/');
    expect(safeRedirect('/foo\\evil.com', ALLOWED)).toBe('/');
    expect(safeRedirect('\\\\evil.com', ALLOWED)).toBe('/');
  });

  it('rejects malformed URLs', () => {
    expect(safeRedirect('not a url', ALLOWED)).toBe('/');
    expect(safeRedirect('http://', ALLOWED)).toBe('/');
  });

  it('rejects non-string input', () => {
    expect(safeRedirect(undefined)).toBe('/');
    // @ts-expect-error — guarding the runtime path
    expect(safeRedirect(null)).toBe('/');
    // @ts-expect-error — guarding the runtime path
    expect(safeRedirect(42)).toBe('/');
  });

  it('rejects all absolute URLs when allowlist is empty', () => {
    expect(safeRedirect('https://staging.example.com/', [])).toBe('/');
  });

  it('honors wildcard entries in the allowlist', () => {
    const wild = ['http://localhost:*'];
    expect(safeRedirect('http://localhost:5174/dashboard', wild)).toBe(
      'http://localhost:5174/dashboard',
    );
    expect(safeRedirect('http://localhost:6000', wild)).toBe(
      'http://localhost:6000',
    );
    // Different host → rejected even with a localhost wildcard
    expect(safeRedirect('http://evil.com:5174', wild)).toBe('/');
  });
});
