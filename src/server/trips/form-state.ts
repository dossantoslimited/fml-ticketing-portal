/** What saving a trip returns to the form when something needs fixing. */
export interface TripFormState {
  error?: string;
  fields?: Record<string, string>;
}
