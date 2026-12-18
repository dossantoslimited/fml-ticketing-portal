// Shapes the sign-in actions send back to the forms. Types only, so the browser can import them safely.

// Result of a form submission: an error to show, an extra warning, or the end of a lock.
export type FormState = { error?: string; warning?: string; locked?: string } | undefined;

// Result of starting authenticator set-up: the QR code and manual key, or an error.
export type SetupStart = { factorId: string; qr: string; secret: string } | { error: string };

// Result of confirming set-up: the new backup codes (shown once), or an error.
export type SetupResult = { codes: string[] } | { error: string };
