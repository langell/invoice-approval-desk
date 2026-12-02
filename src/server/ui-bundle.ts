import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export function uiBundleCandidates(): string[] {
  return [
    path.resolve(here, "../../dist/mcp-app.html"),
    path.resolve(here, "../mcp-app.html"),
    path.resolve(process.cwd(), "dist/mcp-app.html"),
  ];
}

export function resolveUiBundle(): string | undefined {
  return uiBundleCandidates().find((candidate) => existsSync(candidate));
}

export function readUiBundle(): string {
  const bundle = resolveUiBundle();
  if (!bundle) {
    throw new Error(
      "Approval desk UI bundle is missing. From the project directory run: npm run build",
    );
  }
  return readFileSync(bundle, "utf8");
}
