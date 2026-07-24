/** E.164-friendly phone: optional +, 8–15 digits. */
export const PHONE_REGEX = /^\+?[0-9]{8,15}$/;

export const PHONE_VALIDATION_MESSAGE =
  'phone must be 8–15 digits and may start with +';
