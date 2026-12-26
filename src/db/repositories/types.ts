export type UserRole = "alumno" | "profesor";

export interface ActorContext {
  perfilId: string;
  rol: UserRole;
  activo: boolean;
  politicaAceptada: boolean;
}

export type AuthorizationErrorCode =
  | "INACTIVE_ACCOUNT"
  | "RGPD_CONSENT_REQUIRED"
  | "FORBIDDEN_ROLE"
  | "FORBIDDEN_RESOURCE";

export class AuthorizationError extends Error {
  readonly code: AuthorizationErrorCode;

  constructor(code: AuthorizationErrorCode, message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

/**
 * Ensures the actor is active and, when acting as a student, has accepted RGPD terms.
 */
export function assertAuthorizedActor(actor: ActorContext): void {
  if (!actor.activo) {
    throw new AuthorizationError(
      "INACTIVE_ACCOUNT",
      "Account is inactive or revoked",
    );
  }
  if (actor.rol === "alumno" && !actor.politicaAceptada) {
    throw new AuthorizationError(
      "RGPD_CONSENT_REQUIRED",
      "Explicit RGPD privacy consent is required before accessing the portal",
    );
  }
}

/**
 * Ensures the actor is an active teacher.
 */
export function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new AuthorizationError(
      "FORBIDDEN_ROLE",
      "This operation requires the profesor role",
    );
  }
}
