import { describe, expect, it, vi, beforeAll } from 'vitest';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { Hono } from 'hono';
import { verify, verifyToken, jwtMiddleware } from '../src/server';

let privateKey: CryptoKey;
let publicKey: CryptoKey;
let publicJwk: Record<string, unknown>;
const ALG = 'EdDSA';
const BASE_URL = 'https://auth.example.com';

beforeAll(async () => {
  const keyPair = await generateKeyPair(ALG);
  privateKey = keyPair.privateKey;
  publicKey = keyPair.publicKey;
  publicJwk = await exportJWK(publicKey);
});

async function mintToken(payload: Record<string, unknown> = {}) {
  return new SignJWT({ id: 'user-1', email: 'test@test.com', ...payload })
    .setProtectedHeader({ alg: ALG })
    .setIssuer(BASE_URL)
    .setAudience(BASE_URL)
    .setExpirationTime('1h')
    .sign(privateKey);
}

describe('verifyToken', () => {
  it('returns payload for a valid token', async () => {
    const token = await mintToken();
    const mockJwks = vi.fn().mockResolvedValue({ keys: [publicJwk] });
    global.fetch = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve({ json: mockJwks, ok: true, status: 200 } as Response),
      );

    const payload = await verifyToken(token, BASE_URL);
    expect(payload.id).toBe('user-1');
    expect(payload.email).toBe('test@test.com');
  });

  it('throws for an expired token', async () => {
    const token = await new SignJWT({ id: 'user-1' })
      .setProtectedHeader({ alg: ALG })
      .setIssuer(BASE_URL)
      .setAudience(BASE_URL)
      .setExpirationTime('-1s')
      .sign(privateKey);

    const mockJwks = vi.fn().mockResolvedValue({ keys: [publicJwk] });
    global.fetch = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve({ json: mockJwks, ok: true, status: 200 } as Response),
      );

    await expect(verifyToken(token, BASE_URL)).rejects.toThrow();
  });

  it('throws when token is missing', async () => {
    await expect(verifyToken('', BASE_URL)).rejects.toThrow();
  });
});

describe('verify (dispatcher)', () => {
  it('routes a JWT-shaped token to verifyToken', async () => {
    // A JWT has exactly three base64url segments separated by `.`. This is a fake JWT.
    // The dispatcher should attempt JWT verification (which will fail with a signature
    // or JWKS error, not a "not implemented" error).
    await expect(
      verify('aaa.bbb.ccc', 'https://auth.example.com'),
    ).rejects.toThrow(/jwks|signature|jwt|invalid/i);
  });

  it('throws "session tokens not supported yet" for non-JWT-shaped tokens', async () => {
    await expect(
      verify('opaque-session-token', 'https://auth.example.com'),
    ).rejects.toThrow(/session.*not.*supported.*yet/i);
  });
});

describe('jwtMiddleware (context-aware factory)', () => {
  it('invokes the context-getter to resolve authBaseUrl on each authenticated request', async () => {
    const seenUrls: string[] = [];
    const app = new Hono<{ Bindings: { AUTH_BASE_URL: string } }>();
    app.use(
      jwtMiddleware((c) => {
        seenUrls.push(c.env.AUTH_BASE_URL);
        return c.env.AUTH_BASE_URL;
      }),
    );
    app.get('/test', (c) => c.json({ ok: true }));

    // Send a Bearer header so the middleware proceeds past the no-header
    // short-circuit and actually calls the URL getter before verifyToken.
    // The token is a fake JWT — verifyToken will fail with a JWKS error
    // (returning 401) — but the getter MUST have been invoked first.
    const res = await app.request(
      '/test',
      { headers: { Authorization: 'Bearer aaa.bbb.ccc' } },
      { AUTH_BASE_URL: 'https://auth.example.com' },
    );

    expect(seenUrls).toHaveLength(1);
    expect(seenUrls).toEqual(['https://auth.example.com']);
    expect(res.status).toBe(401); // expected: signature/JWKS verification fails
  });

  it('still works with a plain string authBaseUrl (string branch)', async () => {
    const app = new Hono<{ Bindings: { AUTH_BASE_URL: string } }>();
    app.use(jwtMiddleware('https://auth.example.com'));
    app.get('/test', (c) => c.json({ ok: true }));

    // Bearer header included so the middleware reaches the verifyToken call.
    // verifyToken will reject (JWKS unreachable) → 401, which is what we expect.
    const res = await app.request(
      '/test',
      { headers: { Authorization: 'Bearer aaa.bbb.ccc' } },
      { AUTH_BASE_URL: 'https://auth.example.com' },
    );

    expect(res.status).toBe(401);
  });
});
