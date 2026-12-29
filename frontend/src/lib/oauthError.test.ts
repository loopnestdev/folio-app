import { describe, it, expect } from 'vitest';
import { getOAuthError } from './oauthError';

describe('getOAuthError', () => {
  it('returns null when there is no error param', () => {
    expect(getOAuthError('')).toBeNull();
    expect(getOAuthError('?code=abc')).toBeNull();
  });

  it('returns the error code when there is no description', () => {
    expect(getOAuthError('?error=access_denied')).toBe('access_denied');
  });

  it('prefers error_description over the error code', () => {
    expect(getOAuthError('?error=access_denied&error_description=User+denied+consent')).toBe('User denied consent');
  });

  it('ignores a description without an error code', () => {
    expect(getOAuthError('?error_description=oops')).toBeNull();
  });
});
