import type { Metadata } from "next";
import { getDashboardData } from "@/lib/data";
import { Tracker } from "./tracker";

export const metadata: Metadata = {
  title: "Insider Transaktionen Live Tracker",
  description:
    "Directors’ Dealings aus BaFin und SEC EDGAR – automatisch aktualisiert und nach auffälligem Kaufvolumen bewertet.",
};

export default async function Home() {
  const initialData = await getDashboardData();
  return <Tracker initialData={initialData} />;
}
