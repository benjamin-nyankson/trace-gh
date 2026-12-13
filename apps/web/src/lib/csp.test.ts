import { describe, expect, it } from 'vitest';
import { buildCsp } from './csp';

function directives(csp: string): Map<string, string> {
  return new Map(
    csp.split('; ').map((d) => {
      const [name = '', ...rest] = d.split(' ');
      return [name, rest.join(' ')];
    }),
  );
}

describe('buildCsp', () => {
  it('allows only nonce scripts, this origin and the map tile host in production', () => {
    const d = directives(buildCsp({ nonce: 'abc123', dev: false }));
    expect(d.get('script-src')).toBe("'self' 'nonce-abc123' 'strict-dynamic'");
    expect(d.get('connect-src')).toBe("'self' https://tiles.openfreemap.org");
    expect(d.get('frame-ancestors')).toBe("'none'");
    expect(d.get('object-src')).toBe("'none'");
    expect(d.get('base-uri')).toBe("'self'");
    expect(d.get('default-src')).toBe("'self'");
    expect([...d.values()].join(' ')).not.toContain('unsafe-eval');
  });

  it('adds eval and websocket only for local development', () => {
    const d = directives(buildCsp({ nonce: 'n', dev: true }));
    expect(d.get('script-src')).toContain("'unsafe-eval'");
    expect(d.get('connect-src')).toContain('ws:');
  });

  it('adds a custom map style origin only when it is an allowed URL', () => {
    const ok = directives(
      buildCsp({ nonce: 'n', dev: false, mapStyleUrls: ['https://tiles.example.org/s.json'] }),
    );
    expect(ok.get('connect-src')).toContain('https://tiles.example.org');
    const bad = directives(
      buildCsp({
        nonce: 'n',
        dev: false,
        mapStyleUrls: ['http://evil.example.org/s.json', 'javascript:alert(1)', undefined],
      }),
    );
    expect(bad.get('connect-src')).toBe("'self' https://tiles.openfreemap.org");
  });
});
