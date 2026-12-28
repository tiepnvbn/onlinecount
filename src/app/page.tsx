import Link from "next/link";
import { appUrl } from "@/lib/app-url";

export default async function Home() {
  const url = await appUrl();
  return (
    <section className="py-20">
      <h1 className="text-4xl font-bold tracking-tight">
        Show who&apos;s on your website, live.
      </h1>
      <p className="mt-4 max-w-xl text-lg text-zinc-600">
        Register your site, paste one line of script, and get a badge with the number of
        visitors online right now and your total visits. Choose what to show.
      </p>
      <div className="mt-8 flex gap-3">
        <Link href="/signup" className="btn btn-primary">Get started</Link>
        <Link href="/login" className="btn btn-secondary">Log in</Link>
      </div>
      <pre className="mt-12 overflow-x-auto rounded-lg bg-zinc-900 p-4 text-sm text-zinc-100">
        {`<script async src="${url}/embed.js" data-site="YOUR_SITE_KEY"></script>`}
      </pre>
    </section>
  );
}
