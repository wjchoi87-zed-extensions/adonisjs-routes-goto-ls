import { readFile } from "fs/promises";
import * as path from "path";
import { pathToFileURL } from "url";
import { describe, expect, it } from "vitest";
import { resolveRouteTarget } from "../src";

const fixturesRoot = path.join(__dirname, "fixtures");
const adonisRoot = path.join(fixturesRoot, "adonis");
const routeFilePath = path.join(adonisRoot, "start", "routes.ts");
const routeFileUri = pathToFileURL(routeFilePath).href;

function offsetInside(source: string, needle: string): number {
  const start = source.indexOf(needle);
  expect(start).toBeGreaterThanOrEqual(0);
  return start + 1;
}

describe("resolveRouteTarget workspace roots", () => {
  it("resolves from a parent workspace root by using the nearest Adonis project root", async () => {
    const documentText = await readFile(routeFilePath, "utf8");
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    const resolved = await resolveRouteTarget({
      workspaceRoot: fixturesRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "'index'"),
    });

    expect(resolved?.uri).toBe(pathToFileURL(filePath).href);
    expect(resolved?.range).toEqual({
      start: { line: 7, character: 15 },
      end: { line: 7, character: 20 },
    });
  });
});
