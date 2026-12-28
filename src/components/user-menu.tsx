import Link from "next/link";
import { logout } from "@/app/auth-actions";
import { createClient } from "@/lib/supabase/server";

/** Header links: a user menu when signed in, otherwise log in / sign up. */
export async function UserMenu() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="flex items-center gap-4 text-sm">
        <Link href="/login" className="text-zinc-600 hover:text-zinc-900">
          Log in
        </Link>
        <Link href="/signup" className="btn btn-primary !px-3 !py-1.5">
          Sign up
        </Link>
      </div>
    );
  }

  const name = String(user.user_metadata?.full_name ?? "").trim();
  const label = name || user.email || "Account";
  const initial = label.charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-4 text-sm">
      <Link href="/dashboard" className="text-zinc-600 hover:text-zinc-900">
        Dashboard
      </Link>
      <details className="relative">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full py-1 pr-1 hover:bg-zinc-100 [&::-webkit-details-marker]:hidden">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
            {initial}
          </span>
          <span className="hidden max-w-40 truncate text-zinc-700 sm:inline">{label}</span>
        </summary>
        <div className="absolute right-0 z-20 mt-2 w-56 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg">
          <div className="border-b border-zinc-100 px-4 py-2">
            {name && <div className="truncate font-medium">{name}</div>}
            <div className="truncate text-xs text-zinc-500">{user.email}</div>
          </div>
          <Link href="/dashboard" className="block px-4 py-2 hover:bg-zinc-50">
            Your sites
          </Link>
          <Link href="/dashboard/account" className="block px-4 py-2 hover:bg-zinc-50">
            Account settings
          </Link>
          <form action={logout}>
            <button className="block w-full px-4 py-2 text-left text-red-700 hover:bg-zinc-50">
              Log out
            </button>
          </form>
        </div>
      </details>
    </div>
  );
}
