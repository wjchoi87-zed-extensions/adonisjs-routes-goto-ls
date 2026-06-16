import { fileURLToPath } from "url";
import * as path from "path";
import {
  createConnection,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
} from "vscode-languageserver/node";
import type { InitializeParams, InitializeResult } from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { resolveDefinition } from "./definition";

export function startServer(argv: readonly string[]): void {
  if (argv.length !== 1 || argv[0] !== "--stdio") {
    process.stderr.write("adonisjs-routes-goto-ls currently supports --stdio only\n");
    process.exit(1);
  }

  const connection = createConnection(ProposedFeatures.all, process.stdin, process.stdout);
  const documents = new TextDocuments(TextDocument);
  let workspaceRoots: readonly string[] = [];

  connection.onInitialize((params: InitializeParams): InitializeResult => {
    workspaceRoots = workspaceRootsFromInitialize(params);

    return {
      capabilities: {
        textDocumentSync: TextDocumentSyncKind.Incremental,
        definitionProvider: true,
      },
    };
  });

  connection.onDefinition(async (params) => {
    const document = documents.get(params.textDocument.uri);
    if (!document) {
      return null;
    }

    return resolveDefinition(params, document, workspaceRootForDocument(params.textDocument.uri, workspaceRoots));
  });

  documents.listen(connection);
  connection.listen();
}

function workspaceRootsFromInitialize(params: InitializeParams): readonly string[] {
  const roots = new Set<string>();

  for (const workspaceFolder of params.workspaceFolders ?? []) {
    const root = filePathFromUri(workspaceFolder.uri);
    if (root) {
      roots.add(root);
    }
  }

  if (params.rootUri) {
    const root = filePathFromUri(params.rootUri);
    if (root) {
      roots.add(root);
    }
  }

  return [...roots];
}

function workspaceRootForDocument(
  documentUri: string,
  workspaceRoots: readonly string[]
): string | null {
  const documentPath = filePathFromUri(documentUri);
  if (!documentPath) {
    return null;
  }

  return (
    workspaceRoots
      .filter((root) => isPathContained(documentPath, root))
      .sort((left, right) => path.resolve(right).length - path.resolve(left).length)[0] ?? null
  );
}

function filePathFromUri(uri: string): string | null {
  try {
    return fileURLToPath(uri);
  } catch (error) {
    if (error instanceof Error) {
      return null;
    }
    throw error;
  }
}

function isPathContained(filePath: string, root: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(filePath));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
