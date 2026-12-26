/**
 * Validates that state-changing HTTP requests originate from the exact expected application origin.
 */
export function isTrustedMutationOrigin(input: {
  originHeader: string | null | undefined;
  allowedAppUrl: string;
}): boolean {
  if (!input.originHeader) {
    return false;
  }

  try {
    const provided = new URL(input.originHeader);
    const expected = new URL(input.allowedAppUrl);
    return provided.origin === expected.origin;
  } catch {
    return false;
  }
}
