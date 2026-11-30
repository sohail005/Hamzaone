"use server";

import { revalidatePath } from "next/cache";
import { requireAdminUser } from "@/lib/server/require-admin";
import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { setReviewApproved } from "@/lib/server/reviews-store";

// Example of the Server Action equivalent to PATCH /api/admin/reviews:
// requireAdminUser() redirects to /login or calls forbidden() internally,
// so there's no auth branch to remember to write here.
export async function approveReviewAction(id: string, approved: boolean) {
  await requireAdminUser();

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) throw new Error("Review storage is not configured.");

  const review = await setReviewApproved(kv, id, approved);
  revalidatePath("/admin/reviews");
  return review;
}
