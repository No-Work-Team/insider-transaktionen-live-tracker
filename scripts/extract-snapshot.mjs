import { mkdir, readFile, writeFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const chunks = [...html.matchAll(/self\.__VINEXT_RSC_CHUNKS__\.push\(("(?:[^"\\]|\\.)*")\)<\/script>/g)]
  .map((match) => JSON.parse(match[1]));
const dataChunk = chunks.find((chunk) => chunk.startsWith("1:["));

if (!dataChunk) throw new Error("Der Daten-Snapshot wurde in index.html nicht gefunden.");

const row = JSON.parse(dataChunk.slice(2));
const initialData = row?.[3]?.initialData;
if (!initialData?.transactions?.length) {
  throw new Error("Der Daten-Snapshot enthält keine Transaktionen.");
}

const snapshot = {
  transactions: initialData.transactions,
  sources: initialData.sources ?? [],
  settings: initialData.settings ?? {
    minVolume: 100000,
    medianMultiplier: 3,
    hardVolume: 1000000,
  },
  extractedAt: new Date().toISOString(),
};

await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../data/snapshot.json", import.meta.url),
  `${JSON.stringify(snapshot, null, 2)}\n`,
  "utf8",
);

console.log(`Snapshot mit ${snapshot.transactions.length} Transaktionen extrahiert.`);
