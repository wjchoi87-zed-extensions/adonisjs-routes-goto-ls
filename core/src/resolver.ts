import { readFile } from "fs/promises";
import { pathToFileURL, fileURLToPath } from "url";
import { findControllerImportPath, findMethodRange, parseRouteTupleTarget } from "./parser";
import {
  findAdonisProjectRoot,
  isDocumentInWorkspace,
  isRouteFile,
  resolveControllerFile,
} from "./path";
import type { ResolvedTarget, ResolveRouteTargetInput, SourceRange } from "./types";

const fileStartRange: SourceRange = {
  start: { line: 0, character: 0 },
  end: { line: 0, character: 0 },
};

export async function resolveRouteTarget(
  input: ResolveRouteTargetInput
): Promise<ResolvedTarget | null> {
  const documentPath = uriToFilePath(input.documentUri);
  if (
    !documentPath ||
    !(await isDocumentInWorkspace(documentPath, input.workspaceRoot)) ||
    !isRouteFile(documentPath)
  ) {
    return null;
  }

  const projectRoot = await findAdonisProjectRoot(input.workspaceRoot, documentPath);
  if (!projectRoot) {
    return null;
  }

  const tupleTarget = parseRouteTupleTarget(documentPath, input.documentText, input.offset);
  if (!tupleTarget) {
    return null;
  }

  const controllerImport = findControllerImportPath(
    documentPath,
    input.documentText,
    tupleTarget.controllerName
  );
  if (!controllerImport) {
    return null;
  }

  const controllerFilePath = await resolveControllerFile(projectRoot, controllerImport);
  if (!controllerFilePath) {
    return null;
  }

  const controllerUri = pathToFileURL(controllerFilePath).href;
  if (tupleTarget.clickedPart === "controller") {
    return { uri: controllerUri, filePath: controllerFilePath, range: fileStartRange };
  }

  const controllerFileText = await readControllerFile(controllerFilePath);
  if (!controllerFileText) {
    return null;
  }

  const range = findMethodRange(controllerFilePath, controllerFileText, tupleTarget.methodName);
  return {
    uri: controllerUri,
    filePath: controllerFilePath,
    range: range ?? fileStartRange,
  };
}

function uriToFilePath(uri: string): string | null {
  try {
    return fileURLToPath(uri);
  } catch (error) {
    if (error instanceof Error) {
      return null;
    }
    throw error;
  }
}

async function readControllerFile(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (error instanceof Error) {
      return null;
    }
    throw error;
  }
}
