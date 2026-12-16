"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Field } from "@/components/Input";
import { Button } from "@/components/Button";
import { useToast } from "@/store/toast";

type Me = { name: string; email: string; phone: string; avatarUrl: string; provider: "password" | "google" };

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function ProfilePage() {
  const push = useToast((s) => s.push);
  const router = useRouter();
  const [form, setForm] = useState<Me>({ name: "", email: "", phone: "", avatarUrl: "", provider: "password" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(({ user }: { user: Me }) => {
        if (active) setForm(user);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function uploadAvatar(file: File) {
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      push("Please choose a JPG, PNG or WEBP image.");
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      push("Images must be 5 MB or smaller.");
      return;
    }
    setUploadingAvatar(true);
    try {
      const response = await fetch("/api/account/avatar", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Original-Name": encodeURIComponent(file.name),
          "X-Original-Size": String(file.size),
        },
        body: file,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Could not upload the photo.");
      setForm((current) => ({ ...current, avatarUrl: data.avatarUrl }));
      push("Profile photo updated");
      router.refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Could not upload the photo. Please try again.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: form.name, phone: form.phone }),
      });
      if (!response.ok) throw new Error();
      push("Profile saved");
    } catch {
      push("Could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-text-muted">Loading profile…</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Profile settings</h1>
      <div className="flex items-center gap-4">
        {form.provider === "google" ? (
          <>
            <Avatar name={form.name} src={form.avatarUrl} size={64} />
            <p className="text-xs text-text-muted">Photo synced from your Google account.</p>
          </>
        ) : (
          <>
            <div className="relative">
              <Avatar name={form.name} src={form.avatarUrl} size={64} />
              <button
                type="button"
                aria-label="Change profile photo"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface shadow-sm hover:bg-bg disabled:opacity-60"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) uploadAvatar(file);
                }}
              />
            </div>
            <p className="text-xs text-text-muted">{uploadingAvatar ? "Uploading…" : "JPG, PNG or WEBP, up to 5 MB."}</p>
          </>
        )}
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sm">
        <Field id="name" label="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Field id="email" label="Email" type="email" value={form.email} disabled />
        <Field id="phone" label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <Button type="submit" className="self-start" loading={saving}>Save changes</Button>
      </form>
      {form.provider === "password" && (
        <Link href="/forgot-password" className="self-start text-sm font-semibold text-accent-text">Change password</Link>
      )}
    </div>
  );
}
