"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function GlobalError({ error, reset }) {
  const router = useRouter();

  useEffect(() => {
    console.error("Application route error:", error);
  }, [error]);

  return (
    <main className="min-h-screen w-full bg-background text-foreground flex items-center justify-center px-4">
      <section className="max-w-lg w-full rounded-lg border bg-card p-6 text-center shadow-sm">
        <p className="text-sm font-medium text-destructive">Application error</p>
        <h1 className="mt-2 text-2xl font-bold">The page could not be loaded</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          The application encountered an unexpected error. Retry the current page or return to the login page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => router.push("/login")}
            className="rounded-md border px-4 py-2 text-sm font-medium"
          >
            Go to login
          </button>
        </div>
      </section>
    </main>
  );
}
