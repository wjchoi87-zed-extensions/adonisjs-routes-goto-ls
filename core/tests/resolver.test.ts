import { readFile } from "fs/promises";
import * as path from "path";
import { pathToFileURL } from "url";
import { describe, expect, it } from "vitest";
import { resolveRouteTarget } from "../src";

const fixturesRoot = path.join(__dirname, "fixtures");
const adonisRoot = path.join(fixturesRoot, "adonis");
const routeFilePath = path.join(adonisRoot, "start", "routes.ts");
const routeFileUri = pathToFileURL(routeFilePath).href;
const routeFixturePath = routeFilePath;

async function readRouteText(filePath: string = routeFixturePath): Promise<string> {
  return readFile(filePath, "utf8");
}

function offsetInside(source: string, needle: string): number {
  const start = source.indexOf(needle);
  expect(start).toBeGreaterThanOrEqual(0);
  return start + 1;
}

function controllerUri(controllerPath: string): string {
  return pathToFileURL(controllerPath).href;
}

describe("resolveRouteTarget", () => {
  it("resolves a tuple controller identifier to the controller file start when the Adonis import maps to a TypeScript file", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "UsersController, 'index'"),
    });

    // Then
    expect(resolved).toEqual({
      uri: controllerUri(filePath),
      filePath,
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      },
    });
  });

  it("resolves a tuple method string to the controller method range when the Adonis import maps to a TypeScript file", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "'index'"),
    });

    // Then
    expect(resolved).toEqual({
      uri: controllerUri(filePath),
      filePath,
      range: {
        start: { line: 7, character: 15 },
        end: { line: 7, character: 20 },
      },
    });
  });

  it("resolves lazy controller factory variable declarations used in route tuples", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "LazyUsersController, 'show'") + "LazyUsersController, ".length,
    });

    // Then
    expect(resolved).toEqual({
      uri: controllerUri(filePath),
      filePath,
      range: {
        start: { line: 15, character: 15 },
        end: { line: 15, character: 19 },
      },
    });
  });

  it("resolves imported promise controller variable declarations used in route tuples", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset:
        offsetInside(documentText, "ImportedUsersController, 'propertyIndex'") +
        "ImportedUsersController, ".length,
    });

    // Then
    expect(resolved).toEqual({
      uri: controllerUri(filePath),
      filePath,
      range: {
        start: { line: 11, character: 9 },
        end: { line: 11, character: 22 },
      },
    });
  });

  it("resolves exported function handlers in controller modules", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "UsersController, 'functionIndex'") + "UsersController, ".length,
    });

    // Then
    expect(resolved).toEqual({
      uri: controllerUri(filePath),
      filePath,
      range: {
        start: { line: 20, character: 16 },
        end: { line: 20, character: 29 },
      },
    });
  });

  it("resolves JavaScript controller files when no TypeScript file exists", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "fallback_controller.js");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "FallbackController, 'index'") + "FallbackController, ".length,
    });

    // Then
    expect(resolved?.uri).toBe(controllerUri(filePath));
    expect(resolved?.filePath).toBe(filePath);
  });

  it("resolves index controller variants from package imports mappings", async () => {
    // Given
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "admin", "index.ts");

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "AdminController, 'index'") + "AdminController, ".length,
    });

    // Then
    expect(resolved?.uri).toBe(controllerUri(filePath));
    expect(resolved?.filePath).toBe(filePath);
  });

  it("returns null when the project is not an Adonis app", async () => {
    // Given
    const workspaceRoot = path.join(fixturesRoot, "not-adonis");
    const filePath = path.join(workspaceRoot, "start", "routes.ts");
    const documentText = await readRouteText(path.join(workspaceRoot, "start", "routes.ts"));

    // When
    const resolved = await resolveRouteTarget({
      workspaceRoot,
      documentUri: pathToFileURL(filePath).href,
      documentText,
      offset: offsetInside(documentText, "'index'"),
    });

    // Then
    expect(resolved).toBeNull();
  });

  it("returns null outside route files, outside Adonis route handler tuples, and on general TypeScript symbols", async () => {
    // Given
    const documentText = await readRouteText();

    // When
    const outsideRouteFile = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: pathToFileURL(path.join(adonisRoot, "app", "routes.ts")).href,
      documentText,
      offset: offsetInside(documentText, "'index'"),
    });
    const inlineHandler = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "'/inline'"),
    });
    const generalTuple = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "const tuple"),
    });
    const importSymbol = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "UsersController from"),
    });
    const generalTupleController = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "const tuple = [UsersController, 'index']") +
        "const tuple = [".length,
    });
    const generalTupleMethod = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "const tuple = [UsersController, 'index']") +
        "const tuple = [UsersController, ".length,
    });
    const staticImportPath = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "#controllers/users_controller"),
    });
    const dynamicImportPath = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "#controllers/users_controller')"),
    });

    // Then
    expect(outsideRouteFile).toBeNull();
    expect(inlineHandler).toBeNull();
    expect(generalTuple).toBeNull();
    expect(importSymbol).toBeNull();
    expect(generalTupleController).toBeNull();
    expect(generalTupleMethod).toBeNull();
    expect(staticImportPath).toBeNull();
    expect(dynamicImportPath).toBeNull();
  });

  it("returns null when the import or controller file is missing, and falls back to file start when the method is missing", async () => {
    // Given
    const missingImportText = "import router from '@adonisjs/core/services/router'\nrouter.get('/x', [GhostController, 'index'])\n";
    const missingFileText = "import router from '@adonisjs/core/services/router'\nimport GhostController from '#controllers/ghost_controller'\nrouter.get('/x', [GhostController, 'index'])\n";
    const documentText = await readRouteText();
    const filePath = path.join(adonisRoot, "app", "controllers", "users_controller.ts");

    // When
    const missingImport = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText: missingImportText,
      offset: offsetInside(missingImportText, "'index'"),
    });
    const missingFile = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText: missingFileText,
      offset: offsetInside(missingFileText, "'index'"),
    });
    const missingMethod = await resolveRouteTarget({
      workspaceRoot: adonisRoot,
      documentUri: routeFileUri,
      documentText,
      offset: offsetInside(documentText, "'missing'"),
    });

    // Then
    expect(missingImport).toBeNull();
    expect(missingFile).toBeNull();
    expect(missingMethod).toEqual({
      uri: controllerUri(filePath),
      filePath,
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      },
    });
  });
});
