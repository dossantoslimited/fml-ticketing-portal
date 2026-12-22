// What the Staff and access forms get back. Types only, so the browser can import them safely.

export interface StaffFormState {
  /** A message for the whole form. */
  error?: string;
  /** A message under a single field, keyed by the field's name. */
  fields?: Record<string, string>;
  /** The values sent, so a failed form keeps what the person typed. */
  values?: Record<string, string>;
  /** Shown after a successful change. */
  saved?: string;
  /** After adding someone: their temporary password, shown once. */
  created?: { name: string; email: string; temporaryPassword: string };
}
