import { Location } from "vscode-languageserver/node";
import type { Definition, DefinitionParams } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { resolveRouteTarget } from "../core/src";

export async function resolveDefinition(
  params: DefinitionParams,
  document: TextDocument,
  workspaceRoot: string | null
): Promise<Definition | null> {
  if (!workspaceRoot) {
    return null;
  }

  const target = await resolveRouteTarget({
    workspaceRoot,
    documentUri: params.textDocument.uri,
    documentText: document.getText(),
    offset: document.offsetAt(params.position),
  });

  if (!target) {
    return null;
  }

  return Location.create(target.uri, target.range);
}
