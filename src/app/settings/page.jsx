"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Banner, CapsMeters, LoadingSkeleton, Meter, PageHeader, Shell } from "@/components/shell";
import { api } from "@/lib/api";
import { fmtCount } from "@/lib/format";

// Settings (DESIGN-COPY 8, updated for the free route): token caps
// are the editable control now that dollars are gone. Caps apply to
// the next run, never a running one.
const FIELDS = [
  {
    key: "per_iteration_tokens",
    label: "Tokens per iteration",
    hint: "Max tokens for one loop iteration (reflect, curate, replay), in tokens",
    min: 1000,
    max: 400000,
  },
  {
    key: "per_run_tokens",
    label: "Tokens per run",
    hint: "Max tokens for one replay of one split, in tokens",
    min: 1000,
    max: 200000,
  },
  {
    key: "per_day_tokens",
    label: "Tokens per day",
    hint: "Max tokens per day, across all runs. The Groq free tier allows 200,000.",
    min: 1000,
    max: 1000000,
  },
  {
    key: "iterations_per_day",
    label: "Iterations per day",
    hint: "Max loop iterations per day, a whole number from 1 to 10",
    min: 1,
    max: 10,
  },
];

export default function SettingsPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [values, setValues] = useState({});
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [discardGuard, setDiscardGuard] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const load = useCallback(async () => {
    const res = await api("/api/caps");
    if (!res.ok) {
      setError(
        res.status === 503
          ? "The database is not connected yet. Caps appear here once Supabase is wired at deploy."
          : res.error
      );
      setData({ caps: null });
      return;
    }
    setData(res.data);
    setValues(Object.fromEntries(FIELDS.map((f) => [f.key, String(res.data.caps[f.key])])));
  }, []);

  // Initial fetch: state lands after the await, not synchronously.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  function fieldError(field) {
    const raw = values[field.key];
    if (raw === undefined || raw === "") return "Enter a number above 0.";
    const n = Number(raw);
    if (!Number.isInteger(n) || n < field.min || n > field.max) {
      return `Enter a whole number between ${fmtCount(field.min)} and ${fmtCount(field.max)}.`;
    }
    return null;
  }
  const errors = Object.fromEntries(FIELDS.map((f) => [f.key, fieldError(f)]));
  const invalid = FIELDS.some((f) => errors[f.key]);

  async function save(e) {
    e.preventDefault();
    setTouched(Object.fromEntries(FIELDS.map((f) => [f.key, true])));
    if (invalid) return;
    setSaving(true);
    setSaveError(null);
    const body = Object.fromEntries(FIELDS.map((f) => [f.key, Number(values[f.key])]));
    const res = await api("/api/caps", { method: "POST", body: JSON.stringify(body) });
    setSaving(false);
    if (!res.ok) {
      setSaveError(res.error);
      return;
    }
    setData(res.data);
    setWarnings(res.data.warnings || []);
    toast("Caps saved");
  }

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    const res = await api("/api/account", {
      method: "DELETE",
      body: JSON.stringify({ confirm: confirmText }),
    });
    setDeleting(false);
    if (!res.ok) {
      setDeleteError("Delete failed. Nothing was removed. Try again.");
      return;
    }
    setDeleteOpen(false);
    toast("Account deleted.");
    router.push("/");
  }

  return (
    <Shell signedIn>
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        sentence="Caps apply to the next run, never to a running one."
      />
      {error && <Banner kind="error" className="mb-4">{error}</Banner>}

      {data === null ? (
        <LoadingSkeleton label="Loading settings">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-48 w-full" />
        </LoadingSkeleton>
      ) : (
        <div className="flex flex-col gap-10">
          <section aria-labelledby="caps-heading">
            <h2 id="caps-heading" className="text-lg font-semibold">Caps</h2>
            <Card className="mt-3">
              <CardContent className="pt-6">
                {saveError && (
                  <Banner kind="error" className="mb-4">{saveError}</Banner>
                )}
                {warnings.map((w) => (
                  <Banner key={w} kind="warning" className="mb-4">{w}</Banner>
                ))}
                <form onSubmit={save} noValidate className="flex flex-col gap-5">
                  {FIELDS.map((field) => {
                    const showError = touched[field.key] && errors[field.key];
                    return (
                      <div key={field.key} className="grid gap-1.5">
                        <Label htmlFor={field.key}>{field.label}</Label>
                        <p id={`${field.key}-hint`} className="text-xs text-text-secondary">
                          {field.hint}
                        </p>
                        <Input
                          id={field.key}
                          inputMode="numeric"
                          value={values[field.key] ?? ""}
                          disabled={!data.caps}
                          aria-invalid={showError ? "true" : undefined}
                          aria-describedby={
                            showError ? `${field.key}-hint ${field.key}-error` : `${field.key}-hint`
                          }
                          onChange={(e) =>
                            setValues((v) => ({ ...v, [field.key]: e.target.value }))
                          }
                          onBlur={() => setTouched((t) => ({ ...t, [field.key]: true }))}
                          className="max-w-xs tabular-nums"
                        />
                        {showError && (
                          <p id={`${field.key}-error`} className="text-sm text-fail">
                            {errors[field.key]}
                          </p>
                        )}
                      </div>
                    );
                  })}
                  <div>
                    <Button type="submit" disabled={saving || invalid || !data.caps}>
                      {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
                      Save caps
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </section>

          {data.caps && (
            <section aria-labelledby="usage-heading">
              <h2 id="usage-heading" className="text-lg font-semibold">Usage today</h2>
              <Card className="mt-3">
                <CardContent className="flex flex-col gap-6 pt-6">
                  <CapsMeters capsData={data} />
                  <div className="flex flex-col gap-4 border-t border-border pt-5">
                    <Meter
                      label="Per-run cap"
                      used={Math.min(data.usage.tokens_today, data.caps.per_run_tokens)}
                      allowed={data.caps.per_run_tokens}
                    />
                    <Meter
                      label="Per-iteration cap"
                      used={Math.min(data.usage.tokens_today, data.caps.per_iteration_tokens)}
                      allowed={data.caps.per_iteration_tokens}
                    />
                  </div>
                  <p className="text-xs leading-5 text-text-secondary">
                    Daily run quota is {data.caps.daily_run_quota}. The quota must
                    stay at 12 or higher so the 11-run MVP day (3 baselines times
                    train/val, 2 iterations times train/val, 1 held-out run)
                    fits, with one run of slack. The quota is a config value, not
                    a settings field.
                  </p>
                </CardContent>
              </Card>
            </section>
          )}

          <section aria-labelledby="account-heading">
            <h2 id="account-heading" className="text-lg font-semibold">Account</h2>
            <Card className="mt-3">
              <CardContent className="flex flex-col gap-4 pt-6">
                <p className="text-sm text-text-secondary">
                  Signed in as{" "}
                  <span className="font-medium text-foreground">
                    {data.email || "the Loop Lab account"}
                  </span>
                  .
                </p>
                <div>
                  <Button variant="outline" render={<a href="/api/account" download />}>
                    <Download aria-hidden="true" /> Export my data
                  </Button>
                </div>
                <div className="mt-6 border-t border-border pt-6">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setConfirmText("");
                      setConfirmTouched(false);
                      setDiscardGuard(false);
                      setDeleteError(null);
                      setDeleteOpen(true);
                    }}
                  >
                    Delete account
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>
      )}

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && confirmText && !deleting) {
            setDiscardGuard(true);
            return;
          }
          setDeleteOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              Your profile, all runs, attempts, reflections, budgets, and
              product events are removed. The public demo run goes offline
              with it; the landing page will show the honest placeholder
              until a new demo run completes. Nothing is kept. Deletion is
              permanent. Export your data first if you want a copy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <Banner kind="error">{deleteError}</Banner>}
          <div className="grid gap-1.5">
            <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
            <Input
              id="delete-confirm"
              placeholder="DELETE"
              value={confirmText}
              aria-invalid={
                confirmTouched && confirmText !== "DELETE" ? "true" : undefined
              }
              aria-describedby={
                confirmTouched && confirmText !== "DELETE"
                  ? "delete-confirm-error"
                  : undefined
              }
              onChange={(e) => setConfirmText(e.target.value)}
              onBlur={() => setConfirmTouched(true)}
            />
            {confirmTouched && confirmText !== "DELETE" && (
              <p id="delete-confirm-error" className="text-sm text-fail">
                Type DELETE exactly, in capitals.
              </p>
            )}
          </div>
          <p
            className="text-sm text-text-secondary"
            style={{ visibility: discardGuard ? "visible" : "hidden" }}
            role="status"
          >
            You typed {confirmText || "DELETE"}. Discard it?
          </p>
          <AlertDialogFooter>
            {discardGuard ? (
              <>
                <Button type="button" variant="outline" onClick={() => setDiscardGuard(false)}>
                  Keep typing
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setDiscardGuard(false);
                    setConfirmText("");
                    setDeleteOpen(false);
                  }}
                >
                  Discard
                </Button>
              </>
            ) : (
              <>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={confirmText !== "DELETE" || deleting}
                  onClick={deleteAccount}
                >
                  {deleting && <Loader2 className="animate-spin" aria-hidden="true" />}
                  Delete account
                </Button>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Shell>
  );
}
