/**
 * Refresh src/data/eucast-mic.json from https://mic.eucast.org for the drugs of
 * the model registry. Usage: npm run update-eucast [-- output-path]
 * Nothing is written unless every drug was downloaded and parsed.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";
import type { MicEntry } from "../src/logic/eucast.ts";
import { registry } from "../src/logic/registry.ts";

const SEARCH_URL = "https://mic.eucast.org/search/";
// The R version asked for 99 rows, which now cuts off the end of the meropenem list.
const ROW_LIMIT = 999;
const output = process.argv[2] ?? fileURLToPath(new URL("../src/data/eucast-mic.json", import.meta.url));

async function page(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`EUCAST answered ${response.status} for ${url}`);
  return parse(await response.text());
}

function parseTable(root: Awaited<ReturnType<typeof page>>): Record<string, MicEntry> {
  const cells = (row: ReturnType<typeof root.querySelectorAll>[number]) =>
    row.querySelectorAll("th, td").map((cell) => cell.text.replace(/\s+/g, " ").trim());
  const [header, ...rows] = root.querySelectorAll("#search-results-table tr").map(cells);
  if (!header) throw new Error("the results table is missing");

  const column = (name: string) => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`the "${name}" column is missing`);
    return index;
  };
  const [distributions, ecoff, interval] = [column("Distributions"), column("(T)ECOFF"), column("Confidence interval")];
  const mics = header.flatMap((name, index) => (name !== "" && Number.isFinite(Number(name)) ? [{ index, mic: Number(name) }] : []));

  const entries = rows.flatMap((row): [string, MicEntry][] => {
    if (row.length !== header.length || row[distributions] === "Distributions") return [];
    const mic_distribution = mics
      .map(({ index, mic }) => ({ mic, distribution: Number(row[index]) }))
      .filter(({ distribution }) => distribution > 0);
    return mic_distribution.length
      ? [[row[0]!, { mic_distribution, ecoff: row[ecoff]!, ecoff_ci: row[interval] || null }]]
      : [];
  });
  if (!entries.length) throw new Error("no MIC distribution was found");
  if (rows.length >= ROW_LIMIT) throw new Error("the list is probably truncated: raise ROW_LIMIT");
  return Object.fromEntries(entries);
}

const options = (await page(SEARCH_URL)).querySelectorAll("#search_antibiotic > option");
const ids = new Map(options.map((option) => [option.text.trim(), option.getAttribute("value")]));

const drugs = [...new Set(registry.map((model) => model.drug))].sort();
const blocks: string[] = [];
for (const drug of drugs) {
  const id = ids.get(drug);
  if (!id) throw new Error(`EUCAST has no antibiotic named "${drug}".`);
  const query = new URLSearchParams({
    "search[method]": "mic", "search[antibiotic]": id, "search[species]": "-1", "search[disk_content]": "-1", "search[limit]": String(ROW_LIMIT),
  });
  let species: Record<string, MicEntry>;
  try {
    species = parseTable(await page(`${SEARCH_URL}?${query}`));
  } catch (error) {
    throw new Error(`Could not read the MIC data of ${drug}`, { cause: error });
  }
  console.log(`${drug}: ${Object.keys(species).length} species`);
  // One species per line keeps the Git diffs readable.
  const lines = Object.entries(species).map(([name, entry]) => `${JSON.stringify(name)}: ${JSON.stringify(entry)}`);
  blocks.push(`${JSON.stringify(drug)}: {\n${lines.join(",\n")}\n}`);
}
writeFileSync(output, `{\n${blocks.join(",\n")}\n}\n`);
console.log(`Written to ${output}`);
