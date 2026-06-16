import { readFile } from "fs/promises";
import * as path from "path";
import { pathToFileURL } from "url";
import { afterEach, describe, expect, it } from "vitest";
import type { Location } from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { LspSmokeClient, runServerWithArgs } from "./lsp_smoke_client";

const repoRoot = path.resolve(__dirname, "..");
const adonisRoot = path.join(repoRoot, "core/tests/fixtures/adonis");
const routeFilePath = path.join(adonisRoot, "start/routes.ts");
const routeFileUri = pathToFileURL(routeFilePath).href;
const serverPath = path.join(repoRoot, "dist/cli.js");
const timeoutMs = 15000;

let activeClient: LspSmokeClient | null = null;

afterEach(async () => {
  if (activeClient) {
    await activeClient.stop();
    activeClient = null;
  }
});

describe("adonisjs-routes-goto-ls stdio smoke", () => {
  it("rejects mixed transport arguments before opening another LSP transport", async () => {
    const result = await runServerWithArgs(serverPath, repoRoot, ["--socket", "1", "--stdio"]);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("supports --stdio only");
  }, timeoutMs);

  it("advertises only incremental sync and definition provider when initialized", async () => {
    // Given
    const client = await startClient();

    // When
    const response = await client.request("initialize", initializeParams());

    // Then
    expect(response.result).toEqual({
      capabilities: {
        textDocumentSync: 2,
        definitionProvider: true,
      },
    });
  }, timeoutMs);

  it("returns a Location when definition is requested on an Adonis method string", async () => {
    // Given
    const client = await startInitializedClient();
    const documentText = await readRouteText();
    client.notify("textDocument/didOpen", didOpenParams(documentText));

    // When
    const response = await client.request(
      "textDocument/definition",
      definitionParams(documentText, "'index'")
    );

    // Then
    expect(response.result).toEqual({
      uri: pathToFileURL(path.join(adonisRoot, "app/controllers/users_controller.ts")).href,
      range: {
        start: { line: 7, character: 15 },
        end: { line: 7, character: 20 },
      },
    } satisfies Location);
  }, timeoutMs);

  it("chooses the nearest workspace folder for nested multi-root workspaces", async () => {
    const client = await startInitializedClient(initializeParams([repoRoot, adonisRoot]));
    const documentText = await readRouteText();
    client.notify("textDocument/didOpen", didOpenParams(documentText));

    const response = await client.request(
      "textDocument/definition",
      definitionParams(documentText, "'index'")
    );

    expect((response.result as Location | null)?.uri).toBe(
      pathToFileURL(path.join(adonisRoot, "app/controllers/users_controller.ts")).href
    );
  }, timeoutMs);

  it("resolves nested Adonis routes when only the parent workspace is initialized", async () => {
    const client = await startInitializedClient(initializeParams([repoRoot]));
    const documentText = await readRouteText();
    client.notify("textDocument/didOpen", didOpenParams(documentText));

    const response = await client.request(
      "textDocument/definition",
      definitionParams(documentText, "'index'")
    );

    expect((response.result as Location | null)?.uri).toBe(
      pathToFileURL(path.join(adonisRoot, "app/controllers/users_controller.ts")).href
    );
  }, timeoutMs);

  it("returns null when definition is requested on a general TypeScript position", async () => {
    // Given
    const client = await startInitializedClient();
    const documentText = await readRouteText();
    client.notify("textDocument/didOpen", didOpenParams(documentText));

    // When
    const response = await client.request(
      "textDocument/definition",
      definitionParams(documentText, "const tuple")
    );

    // Then
    expect(response.result).toBeNull();
  }, timeoutMs);
});

async function startClient(): Promise<LspSmokeClient> {
  activeClient = new LspSmokeClient(serverPath, repoRoot, timeoutMs);
  return activeClient;
}

async function startInitializedClient(params: Record<string, unknown> = initializeParams()): Promise<LspSmokeClient> {
  const client = await startClient();
  await client.request("initialize", params);
  client.notify("initialized", {});
  return client;
}

function initializeParams(workspaceRoots: readonly string[] = [adonisRoot]): Record<string, unknown> {
  const [root] = workspaceRoots;

  return {
    processId: process.pid,
    rootUri: root ? pathToFileURL(root).href : null,
    workspaceFolders: workspaceRoots.map((workspaceRoot) => ({
      name: path.basename(workspaceRoot),
      uri: pathToFileURL(workspaceRoot).href,
    })),
    capabilities: {},
  };
}

async function readRouteText(): Promise<string> {
  return readFile(routeFilePath, "utf8");
}

function didOpenParams(documentText: string): Record<string, unknown> {
  return {
    textDocument: {
      uri: routeFileUri,
      languageId: "typescript",
      version: 1,
      text: documentText,
    },
  };
}

function definitionParams(documentText: string, needle: string): Record<string, unknown> {
  const document = TextDocument.create(routeFileUri, "typescript", 1, documentText);
  const start = documentText.indexOf(needle);
  expect(start).toBeGreaterThanOrEqual(0);

  return {
    textDocument: { uri: routeFileUri },
    position: document.positionAt(start + 1),
  };
}
