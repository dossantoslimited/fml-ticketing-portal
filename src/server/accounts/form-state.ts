// What the client and passenger forms get back. Types only, so the browser can import them safely.

export interface AccountFormState {
  /** A message for the whole form. */
  error?: string;
  /** A message under a single field, keyed by the field's name. */
  fields?: Record<string, string>;
  /** Shown after a successful save that stays on the same page. */
  saved?: string;
  /** Set when a client with a similar name already exists. */
  duplicate?: { id: string; name: string };
  /** The values sent, so a failed form keeps what the person typed. */
  values?: Record<string, string>;
}
