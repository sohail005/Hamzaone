"use client";

import { useEffect, useState } from "react";
import { Field, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import { Mail, MessageCircle, Clock3, MailCheck } from "lucide-react";
import { SUPPORT_EMAIL, whatsAppLink } from "@/data/site";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const waLink = whatsAppLink("Hi HamzaOne, I have a question.");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { name?: string; email?: string } } | null) => {
        if (!active || !data?.user) return;
        const { name, email } = data.user;
        setForm((f) => ({ ...f, name: f.name || name || f.name, email: f.email || email || f.email }));
      })
      .catch(() => { /* guest or not signed in — leave fields blank */ });
    return () => {
      active = false;
    };
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Something went wrong. Try again.");
        return;
      }
      setSent(true);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-[1100px] px-4 py-16 sm:px-6">
      <div className="overflow-hidden rounded-card shadow-sm sm:grid sm:grid-cols-2">
        <div className="flex flex-col gap-6 bg-mto-chip-bg px-8 py-10 sm:px-10 sm:py-12">
          <div>
            <span className="eyebrow text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">Get in touch</span>
            <h1 className="mt-2 font-display text-3xl font-bold text-text sm:text-4xl">Contact us</h1>
            <p className="mt-3 max-w-[360px] text-text-muted">
              Questions about an order, a custom print, or anything else — we&apos;re happy to help.
            </p>
          </div>

          <div className="flex flex-col divide-y divide-border/60">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="flex items-center gap-3 py-4 first:pt-0 hover:opacity-80">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip bg-surface text-accent-text">
                <Mail className="h-4 w-4" />
              </span>
              <span className="text-sm text-text">{SUPPORT_EMAIL}</span>
            </a>
            {waLink && (
              <a href={waLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 py-4 hover:opacity-80">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip bg-surface text-accent-text">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <span className="text-sm text-text">Chat on WhatsApp</span>
              </a>
            )}
            <div className="flex items-center gap-3 py-4 last:pb-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip bg-surface text-accent-text">
                <Clock3 className="h-4 w-4" />
              </span>
              <span className="text-sm text-text-muted">We usually reply within 1 business day</span>
            </div>
          </div>
        </div>

        <div className="bg-surface px-8 py-10 sm:px-10 sm:py-12">
          {sent ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <MailCheck className="h-10 w-10 text-success" />
              <h2 className="text-xl font-bold">Message sent</h2>
              <p className="text-sm text-text-muted">Thanks, {form.name || "there"} — we&apos;ll get back to you within 1 business day.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <Field id="name" label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Field id="email" label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              <Textarea id="message" label="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required />
              {error && <p role="alert" className="text-sm text-error-text">{error}</p>}
              <Button type="submit" className="self-start" disabled={submitting}>{submitting ? "Sending…" : "Send message"}</Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
