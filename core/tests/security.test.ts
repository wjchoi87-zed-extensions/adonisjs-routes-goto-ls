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

function routeText(importLine: string, routeLine: string): string {
  return ["import router from '@adonisjs/core/services/router'", importLine, routeLine, ""].join("\n");
}

describe("resolveRouteTarget security boundaries", () => {
  it("returns null when the route document URI is outside the workspace root", async () => {
    const documentText = routeText(
      "import UsersController from '#controllers/users_controller'",
      "router.get('/users', [UsersController, 'index'])"
    );

    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: pathToFileURL(path.join(fixturesRoot, "outside", "start", "routes.ts")).href,
      documentText,
      offset: offsetInside(documentText, "'index'"),
    });

    expect(resolved).toBeNull();
  });

  it("returns null when a controllers package import uses raw parent directory segments", async () => {
    const documentText = routeText(
      "import EscapedController from '#controllers/../../app/controllers/users_controller'",
      "router.get('/escaped', [EscapedController, 'index'])"
    );

    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "'index'"),
    });

    expect(resolved).toBeNull();
  });

  it("returns null when a package import escapes the mapped controllers root", async () => {
    const documentText = routeText(
      "import EscapedController from '#controllers/../../../../../../../src/definitionProvider'",
      "router.get('/escaped', [EscapedController, 'provideDefinition'])"
    );

    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "'provideDefinition'"),
    });

    expect(resolved).toBeNull();
  });
});
