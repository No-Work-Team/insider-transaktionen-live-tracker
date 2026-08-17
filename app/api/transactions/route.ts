import { getDashboardData } from "@/lib/data";

export async function GET() {
  return Response.json(await getDashboardData(), {
    headers: { "Cache-Control": "no-store" },
  });
}
