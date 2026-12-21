"use client";

import Link from "next/link";

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="bg-background grid min-h-[60vh] place-items-center px-5 py-16">
      <section
        className="max-w-lg text-center"
        aria-labelledby="admin-error-title"
      >
        <p className="text-accent text-sm font-bold tracking-[0.16em] uppercase">
          Admin portal
        </p>
        <h1 id="admin-error-title" className="mt-3 font-serif text-4xl">
          This page couldn’t load
        </h1>
        <p className="text-muted-foreground mt-4 leading-relaxed">
          Check your connection and try again. Your information has not been
          changed.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="bg-primary text-primary-foreground inline-flex min-h-11 items-center rounded-full px-6 font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Try again
          </button>
          <Link
            href="/admin/login"
            className="border-border inline-flex min-h-11 items-center rounded-full border px-6 font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Admin sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
