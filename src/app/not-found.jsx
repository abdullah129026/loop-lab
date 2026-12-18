import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/shell";

// 404 (DESIGN-COPY 12.1). Private run ids redirect to login instead;
// this page is for routes and ids that do not exist.
export default function NotFound() {
  return (
    <Shell>
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="text-[28px] font-semibold leading-9">Page not found</h1>
        <p className="text-text-secondary">This page does not exist.</p>
        <div className="flex flex-wrap gap-2">
          <Button render={<Link href="/" />}>Go to the landing page</Button>
          <Button variant="outline" render={<Link href="/docs" />}>View the docs</Button>
        </div>
      </div>
    </Shell>
  );
}
