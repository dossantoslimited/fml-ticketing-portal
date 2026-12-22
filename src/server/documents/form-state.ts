/** What the save step returns to the upload screen when something needs fixing. */
export interface DocumentFormState {
  error?: string;
  fields?: Record<string, string>;
}
