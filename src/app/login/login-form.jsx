"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Banner, Shell } from "@/components/shell";
import { api } from "@/lib/api";

// Login (DESIGN-COPY 9): magic link only, one account, no sign-up.
export default function LoginPage() {
  const search = useSearchParams();
  const next = search.get("next") || "/dashboard";
  const expired = search.get("error") === "expired";
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const showEmailError = touched && !emailValid;

  async function send(e) {
    e.preventDefault();
    setTouched(true);
    if (!emailValid) return;
    setSending(true);
    setError(null);
    const res = await api("/api/auth/magic-link", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), next }),
    });
    setSending(false);
    if (!res.ok) {
      setError("Could not send the link. Check the address and try again.");
      return;
    }
    setSent(true);
    setCooldown(60);
  }

  return (
    <Shell minimal>
      <div className="mx-auto mt-12 w-full max-w-[400px] sm:mt-24">
        <Card>
          <CardContent className="pt-6">
            {sent ? (
              <div className="flex flex-col gap-3">
                <h1 className="text-xl font-semibold">Check your email</h1>
                <p className="text-sm leading-6 text-text-secondary">
                  A sign-in link was sent to {email.trim()}. It expires in 1 hour.
                </p>
                <Button
                  type="button"
                  variant="link"
                  className="self-start px-0"
                  disabled={cooldown > 0 || sending}
                  onClick={send}
                >
                  {cooldown > 0 ? `Send again in ${cooldown}s` : "Send again"}
                </Button>
              </div>
            ) : (
              <>
                <h1 className="text-[28px] font-semibold leading-9">Sign in</h1>
                <p className="mt-1 text-sm leading-6 text-text-secondary">
                  Loop Lab has one account. Sign in with a magic link.
                </p>
                {expired && (
                  <Banner kind="warning" className="mt-4">
                    That sign-in link expired. Send a new one.
                  </Banner>
                )}
                {error && (
                  <Banner kind="error" className="mt-4">{error}</Banner>
                )}
                <form onSubmit={send} noValidate className="mt-6 flex flex-col gap-4">
                  <div className="grid gap-1.5">
                    <Label htmlFor="email">Email</Label>
                    <p id="email-hint" className="text-xs text-text-secondary">
                      Format: you@example.com
                    </p>
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      aria-invalid={showEmailError ? "true" : undefined}
                      aria-describedby={showEmailError ? "email-hint email-error" : "email-hint"}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => setTouched(true)}
                    />
                    {showEmailError && (
                      <p id="email-error" role="alert" className="text-sm text-fail">
                        Enter an email address in the format you@example.com.
                      </p>
                    )}
                  </div>
                  <Button type="submit" disabled={sending} className="w-full">
                    {sending && <Loader2 className="animate-spin" aria-hidden="true" />}
                    Send magic link
                  </Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </Shell>
  );
}
