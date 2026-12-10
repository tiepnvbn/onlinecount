import { login } from "@/app/auth-actions";
import { AuthForm } from "@/components/auth-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const error =
    sp.error === "confirm_failed" ? "That confirmation link is invalid or expired." : undefined;
  return <AuthForm mode="login" action={login} next={next} initialError={error} />;
}
