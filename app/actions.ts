"use server";

import { revalidatePath } from "next/cache";
import { getDashboardData, saveSettings } from "@/lib/data";
import { synchronize } from "@/lib/sync";
import type { TrackerSettings } from "@/lib/model";

export async function synchronizeAction() {
  const result = await synchronize("manual");
  revalidatePath("/");
  return { result, data: await getDashboardData() };
}

export async function saveSettingsAction(values: Partial<TrackerSettings>) {
  const data = await saveSettings(values);
  revalidatePath("/");
  return data;
}
