import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

if (existsSync(".env")) process.loadEnvFile();
const token = process.env.MPCMS_TOKEN?.trim();
if (!token) throw new Error("Set MPCMS_TOKEN in the build environment or example_site/.env.");
const directory = process.argv[2] ?? "dist";
for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const body = readFileSync(join(file.parentPath, file.name), "utf8");
  if (body.includes(token) || /\/originals\/[\w-]+\/\d{4}\/\d{2}\//.test(body)) {
    throw new Error("Refusing to publish a credential or original media path.");
  }
}
