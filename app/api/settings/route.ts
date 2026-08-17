import { saveSettings } from "@/lib/data";
import type { TrackerSettings } from "@/lib/model";

export async function POST(request: Request) {
  const values = (await request.json()) as Partial<TrackerSettings>;
  return Response.json(await saveSettings(values), {
    headers: { "Cache-Control": "no-store" },
  });
}
