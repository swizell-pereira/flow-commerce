export const PASSWORD_MIN_LENGTH = 8;

/**
 * At least one lowercase, one uppercase, one digit, and one special character.
 */
export const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 8 characters and include uppercase, lowercase, number, and special character';

/** bcrypt cost factor — balance security vs latency for Sprint 1. */
export const BCRYPT_SALT_ROUNDS = 12;
