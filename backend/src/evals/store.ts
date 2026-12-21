import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

const directory = new URL("../../reports/evals/", import.meta.url);
const latest = new URL("latest.json", directory);

export async function publish(id: string, result: unknown) {
  await mkdir(directory, { recursive: true });
  const temp = new URL(id + ".tmp", directory);
  await writeFile(temp, JSON.stringify(result, null, 2));
  await rename(temp, latest);
}

export async function latestEvaluation() {
  try {
    return JSON.parse(await readFile(latest, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
