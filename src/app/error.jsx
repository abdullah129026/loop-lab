"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/shell";

// Error page (DESIGN-COPY 12.2). No stack trace, no raw error object.
export default function ErrorPage({ reset }) {
  return (
    <Shell signedIn>
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-[28px] font-semibold leading-9">Something went wrong</h1>
        <p className="max-w-md leading-6 text-text-secondary">
          The page failed to load. Your runs are safe; this is a page error,
          not a data error.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => reset()}>Try again</Button>
          <Button variant="outline" render={<Link href="/dashboard" />}>
            Go to the dashboard
          </Button>
        </div>
      </div>
    </Shell>
  );
}
