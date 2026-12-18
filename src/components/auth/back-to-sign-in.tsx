import { signOut } from "@/server/auth/actions/sign-out";

// "Back to sign in" signs out first, so a half-finished sign-in is never left open.
export function BackToSignIn() {
  return (
    <form action={signOut}>
      <button type="submit" className="cursor-pointer p-0 text-[13px] font-semibold text-action">
        Back to sign in
      </button>
    </form>
  );
}
