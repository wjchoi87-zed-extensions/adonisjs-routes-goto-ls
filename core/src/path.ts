import { readFile, realpath } from "fs/promises";
import * as path from "path";

type JsonObject = {
  readonly [key: string]: unknown;
};

type ContainmentRoots = {
  readonly projectRoot: string;
  readonly mappingRoot: string;
  readonly realProjectRoot: string;
  readonly realMappingRoot: string;
};

export function isRouteFile(filePath: string): boolean {
  const normalized = path.normalize(filePath);
  return (
    normalized.includes(`${path.sep}routes${path.sep}`) ||
    normalized.endsWith(`${path.sep}start${path.sep}routes.ts`)
  );
}

export async function isAdonisProject(projectRoot: string): Promise<boolean> {
  const packageJson = await readPackageJson(projectRoot);
  if (!packageJson) {
    return false;
  }

  return hasDependency(packageJson, "dependencies") || hasDependency(packageJson, "devDependencies");
}

export async function findAdonisProjectRoot(
  workspaceRoot: string,
  documentPath: string
): Promise<string | null> {
  const workspacePath = path.resolve(workspaceRoot);
  let currentDirectory = path.dirname(path.resolve(documentPath));

  while (isPathContained(currentDirectory, workspacePath)) {
    if (await isAdonisProject(currentDirectory)) {
      return currentDirectory;
    }

    const parentDirectory = path.dirname(currentDirectory);
    if (parentDirectory === currentDirectory) {
      break;
    }

    currentDirectory = parentDirectory;
  }

  return null;
}

export async function isDocumentInWorkspace(
  documentPath: string,
  workspaceRoot: string
): Promise<boolean> {
  const workspacePath = path.resolve(workspaceRoot);
  const normalizedDocumentPath = path.resolve(documentPath);
  if (!isPathContained(normalizedDocumentPath, workspacePath)) {
    return false;
  }

  const realWorkspacePath = await readRealPath(workspacePath);
  const realDocumentPath = await readRealPath(normalizedDocumentPath);
  return (
    realWorkspacePath !== null &&
    realDocumentPath !== null &&
    isPathContained(realDocumentPath, realWorkspacePath)
  );
}

export async function resolveControllerFile(
  projectRoot: string,
  controllerImport: string
): Promise<string | null> {
  const packageJson = await readPackageJson(projectRoot);
  const imports = getObject(packageJson, "imports");
  const controllersPattern = imports?.["#controllers/*"];
  if (typeof controllersPattern !== "string" || !controllerImport.startsWith("#controllers/")) {
    return null;
  }

  const roots = await resolveContainmentRoots(projectRoot, controllersPattern);
  if (!roots) {
    return null;
  }

  const controllerName = controllerImport.slice("#controllers/".length);
  if (!isSafeControllerModuleName(controllerName)) {
    return null;
  }

  const mapped = controllersPattern.replace("*", controllerName);
  const absoluteMapped = path.resolve(projectRoot, mapped);
  const withoutExtension = absoluteMapped.endsWith(".js")
    ? absoluteMapped.slice(0, -".js".length)
    : absoluteMapped;
  const candidates = [
    `${withoutExtension}.ts`,
    `${withoutExtension}.js`,
    path.join(withoutExtension, "index.ts"),
    path.join(withoutExtension, "index.js"),
  ];

  for (const candidate of candidates) {
    if (await isSafeExistingPath(candidate, roots)) {
      return candidate;
    }
  }

  return null;
}

function isSafeControllerModuleName(controllerName: string): boolean {
  if (
    controllerName === "" ||
    path.posix.isAbsolute(controllerName) ||
    path.win32.isAbsolute(controllerName)
  ) {
    return false;
  }

  return controllerName
    .split(/[\\/]/)
    .every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

async function resolveContainmentRoots(
  projectRoot: string,
  controllersPattern: string
): Promise<ContainmentRoots | null> {
  const projectRootPath = path.resolve(projectRoot);
  const mappingRoot = path.resolve(projectRootPath, getPatternRoot(controllersPattern));
  if (!isPathContained(mappingRoot, projectRootPath)) {
    return null;
  }

  const realProjectRoot = await readRealPath(projectRootPath);
  const realMappingRoot = await readRealPath(mappingRoot);
  if (!realProjectRoot || !realMappingRoot || !isPathContained(realMappingRoot, realProjectRoot)) {
    return null;
  }

  return {
    projectRoot: projectRootPath,
    mappingRoot,
    realProjectRoot,
    realMappingRoot,
  };
}

function getPatternRoot(importsPattern: string): string {
  const wildcardIndex = importsPattern.indexOf("*");
  if (wildcardIndex === -1) {
    return path.dirname(importsPattern);
  }

  const prefix = importsPattern.slice(0, wildcardIndex);
  return prefix.endsWith("/") || prefix.endsWith("\\") ? prefix : path.dirname(prefix);
}

async function isSafeExistingPath(
  candidate: string,
  roots: ContainmentRoots
): Promise<boolean> {
  if (
    !isPathContained(candidate, roots.projectRoot) ||
    !isPathContained(candidate, roots.mappingRoot)
  ) {
    return false;
  }

  const realCandidate = await readRealPath(candidate);
  return (
    realCandidate !== null &&
    isPathContained(realCandidate, roots.realProjectRoot) &&
    isPathContained(realCandidate, roots.realMappingRoot)
  );
}

async function readRealPath(filePath: string): Promise<string | null> {
  try {
    return await realpath(filePath);
  } catch (error) {
    if (error instanceof Error) {
      return null;
    }
    throw error;
  }
}

function isPathContained(filePath: string, root: string): boolean {
  const relative = path.relative(root, filePath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function readPackageJson(projectRoot: string): Promise<JsonObject | null> {
  try {
    const text = await readFile(path.join(projectRoot, "package.json"), "utf8");
    const parsed: unknown = JSON.parse(text);
    return isObject(parsed) ? parsed : null;
  } catch (error) {
    if (error instanceof Error) {
      return null;
    }
    throw error;
  }
}

function hasDependency(packageJson: JsonObject, field: "dependencies" | "devDependencies"): boolean {
  const dependencies = getObject(packageJson, field);
  return dependencies ? Object.prototype.hasOwnProperty.call(dependencies, "@adonisjs/core") : false;
}

function getObject(source: JsonObject | null, key: string): JsonObject | null {
  if (!source) {
    return null;
  }

  const value = source[key];
  return isObject(value) ? value : null;
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
