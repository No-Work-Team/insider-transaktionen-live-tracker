import { getDashboardData } from "@/lib/data";
import { synchronize } from "@/lib/sync";

export async function POST() {
  const result = await synchronize("manual");
  return Response.json(
    { result, data: await getDashboardData() },
    {
      status: result.status === "failed" ? 502 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
