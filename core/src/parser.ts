import * as ts from "typescript";
import type { SourceRange } from "./types";

const supportedMethods = new Set(["get", "post", "put", "patch", "delete"]);

export type RouteTupleTarget = {
  readonly controllerName: string;
  readonly methodName: string;
  readonly clickedPart: "controller" | "method";
};

export function parseRouteTupleTarget(
  routeFilePath: string,
  routeFileText: string,
  offset: number
): RouteTupleTarget | null {
  const sourceFile = ts.createSourceFile(routeFilePath, routeFileText, ts.ScriptTarget.Latest, true);
  const node = findNodeAtOffset(sourceFile, offset);
  if (!node || (!ts.isIdentifier(node) && !ts.isStringLiteral(node))) {
    return null;
  }

  const tuple = node.parent;
  if (!ts.isArrayLiteralExpression(tuple) || tuple.elements.length !== 2) {
    return null;
  }

  const [controller, method] = tuple.elements;
  if (
    !controller ||
    !method ||
    !ts.isIdentifier(controller) ||
    !ts.isStringLiteral(method) ||
    !isSupportedRouterHandler(tuple)
  ) {
    return null;
  }

  if (node !== controller && node !== method) {
    return null;
  }

  return {
    controllerName: controller.text,
    methodName: method.text,
    clickedPart: node === controller ? "controller" : "method",
  };
}

export function findControllerImportPath(
  routeFilePath: string,
  routeFileText: string,
  controllerName: string
): string | null {
  const sourceFile = ts.createSourceFile(routeFilePath, routeFileText, ts.ScriptTarget.Latest, true);

  for (const statement of sourceFile.statements) {
    if (ts.isVariableStatement(statement)) {
      const importPath = findVariableControllerImport(statement, controllerName);
      if (importPath) {
        return importPath;
      }
    }

    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }

    const defaultImport = statement.importClause?.name;
    if (defaultImport?.text === controllerName) {
      return statement.moduleSpecifier.text;
    }
  }

  return null;
}

export function findMethodRange(
  controllerFilePath: string,
  controllerFileText: string,
  methodName: string
): SourceRange | null {
  const sourceFile = ts.createSourceFile(controllerFilePath, controllerFileText, ts.ScriptTarget.Latest, true);
  const controllerClass = findControllerClass(sourceFile);
  if (controllerClass) {
    return findClassMemberRange(sourceFile, controllerClass, methodName) ??
      findExportedFunctionRange(sourceFile, methodName);
  }

  return findExportedFunctionRange(sourceFile, methodName);
}

function findVariableControllerImport(
  statement: ts.VariableStatement,
  controllerName: string
): string | null {
  for (const declaration of statement.declarationList.declarations) {
    if (!ts.isIdentifier(declaration.name) || declaration.name.text !== controllerName) {
      continue;
    }

    const initializer = declaration.initializer;
    if (!initializer) {
      continue;
    }

    if (ts.isArrowFunction(initializer)) {
      return importPathFromDynamicImport(initializer.body);
    }

    return importPathFromDynamicImport(initializer);
  }

  return null;
}

function importPathFromDynamicImport(node: ts.Node): string | null {
  if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword &&
    node.arguments.length === 1
  ) {
    const [specifier] = node.arguments;
    return specifier && ts.isStringLiteral(specifier) ? specifier.text : null;
  }

  return null;
}

function isExported(node: ts.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false)
  );
}

function isDefaultExport(node: ts.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) ?? false)
  );
}

function findControllerClass(sourceFile: ts.SourceFile): ts.ClassDeclaration | null {
  let exportedClass: ts.ClassDeclaration | null = null;

  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement)) {
      continue;
    }

    if (isDefaultExport(statement)) {
      return statement;
    }

    if (!exportedClass && isExported(statement)) {
      exportedClass = statement;
    }
  }

  return exportedClass;
}

function findClassMemberRange(
  sourceFile: ts.SourceFile,
  controllerClass: ts.ClassDeclaration,
  methodName: string
): SourceRange | null {
  for (const member of controllerClass.members) {
    if (
      (ts.isMethodDeclaration(member) || ts.isPropertyDeclaration(member)) &&
      ts.isIdentifier(member.name) &&
      member.name.text === methodName
    ) {
      return toRange(sourceFile, member.name.getStart(sourceFile), member.name.getEnd());
    }
  }

  return null;
}

function findExportedFunctionRange(sourceFile: ts.SourceFile, methodName: string): SourceRange | null {
  for (const statement of sourceFile.statements) {
    if (
      ts.isFunctionDeclaration(statement) &&
      isExported(statement) &&
      statement.name?.text === methodName
    ) {
      return toRange(sourceFile, statement.name.getStart(sourceFile), statement.name.getEnd());
    }
  }

  return null;
}

function findNodeAtOffset(node: ts.Node, offset: number): ts.Node | null {
  if (offset < node.getStart() || offset > node.getEnd()) {
    return null;
  }

  for (const child of node.getChildren()) {
    const found = findNodeAtOffset(child, offset);
    if (found) {
      return found;
    }
  }

  return node;
}

function isSupportedRouterHandler(tuple: ts.ArrayLiteralExpression): boolean {
  const call = tuple.parent;
  if (!ts.isCallExpression(call) || call.arguments.length < 2 || call.arguments[1] !== tuple) {
    return false;
  }

  const expression = call.expression;
  return (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "router" &&
    supportedMethods.has(expression.name.text)
  );
}

function toRange(sourceFile: ts.SourceFile, startOffset: number, endOffset: number): SourceRange {
  const start = sourceFile.getLineAndCharacterOfPosition(startOffset);
  const end = sourceFile.getLineAndCharacterOfPosition(endOffset);
  return {
    start: { line: start.line, character: start.character },
    end: { line: end.line, character: end.character },
  };
}
