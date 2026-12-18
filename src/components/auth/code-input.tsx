import { cn } from "@/lib/format";
import { inputClass } from "./auth-ui";

// Field for a 6-digit authenticator code. Phones show the number pad and can fill it in automatically.
export function CodeInput({ invalid }: { invalid?: boolean }) {
  return (
    <input
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      aria-invalid={invalid || undefined}
      className={cn(inputClass, "text-center text-lg font-semibold tracking-[0.4em] tabular-nums")}
    />
  );
}
