// Reads an OAuth-level error (e.g. the user denied consent) from a callback URL's query string.
// Prefers `error_description` over the short `error` code; returns null when there is no error.
export function getOAuthError(search: string): string | null {
  const params = new URLSearchParams(search);
  const errorParam = params.get('error');
  if (!errorParam) return null;
  return params.get('error_description') ?? errorParam;
}
