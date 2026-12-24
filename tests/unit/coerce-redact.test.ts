import { describe, expect, it } from 'vitest';
import {
  coerceAgainstSample,
  coerceScalar,
  coerceTree,
  parseBoolean,
  parseNumber,
} from '../../src/lib/coerce.js';
import {
  isSecretPath,
  looksLikeCommittedSecret,
  redactConfig,
  REDACTED,
  secretPathsIn,
} from '../../src/lib/redact.js';

describe('coerce', () => {
  it('parses booleans and numbers from strings', () => {
    expect(parseBoolean('YES')).toBe(true);
    expect(parseBoolean('off')).toBe(false);
    expect(parseBoolean('maybe')).toBeUndefined();
    expect(parseNumber('8080')).toBe(8080);
    expect(parseNumber('nope')).toBeUndefined();
    expect(coerceScalar('true')).toBe(true);
    expect(coerceScalar('42')).toBe(42);
    expect(coerceScalar('null')).toBeNull();
    expect(coerceAgainstSample('false', true)).toBe(false);
  });

  it('coerces trees against a sample object', () => {
    expect(
      coerceTree(
        { server: { port: '4000' }, log: { pretty: 'false' }, extra: '1' },
        { server: { port: 3000 }, log: { pretty: true } },
      ),
    ).toEqual({ server: { port: 4000 }, log: { pretty: false }, extra: 1 });
  });
});

describe('redact', () => {
  it('redacts secret-looking keys and leaves ordinary values', () => {
    const redacted = redactConfig({
      server: { port: 3000 },
      database: { url: 'postgres://localhost:5432/app', password: 'replace-me' },
      secrets: { apiKey: 'replace-me', jwtSecret: 'replace-me' },
    });
    expect(redacted.server.port).toBe(3000);
    expect(redacted.database.url).toBe(REDACTED);
    expect(redacted.database.password).toBe(REDACTED);
    expect(redacted.secrets.apiKey).toBe(REDACTED);
    expect(isSecretPath('secrets.apiKey')).toBe(true);
    expect(secretPathsIn(redacted).length).toBeGreaterThan(0);
  });

  it('detects likely committed secrets but ignores placeholders', () => {
    expect(looksLikeCommittedSecret('secrets.apiKey', 'replace-me')).toBe(false);
    expect(looksLikeCommittedSecret('secrets.apiKey', 'fixturevalue12345')).toBe(true);
    expect(looksLikeCommittedSecret('server.port', 3000)).toBe(false);
  });
});
