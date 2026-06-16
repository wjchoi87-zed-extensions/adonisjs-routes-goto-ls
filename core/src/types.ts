export type SourcePosition = {
  readonly line: number;
  readonly character: number;
};

export type SourceRange = {
  readonly start: SourcePosition;
  readonly end: SourcePosition;
};

export type ResolveRouteTargetInput = {
  readonly workspaceRoot: string;
  readonly documentUri: string;
  readonly documentText: string;
  readonly offset: number;
};

export type ResolvedTarget = {
  readonly uri: string;
  readonly filePath: string;
  readonly range: SourceRange;
};
