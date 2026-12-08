import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// The landing page lands in phase-4. Until then, home points at the
// design system gallery, the phase-2 demo surface.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Loop Lab</CardTitle>
          <CardDescription>
            Run an agent, grade it, rewrite its playbook from the failures,
            and prove the next run is better.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-6 text-text-secondary">
            The landing page is built in phase-4. The design system is
            demoable now.
          </p>
          <Button render={<Link href="/design-system" />} className="mt-4">
            Open the design system
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
