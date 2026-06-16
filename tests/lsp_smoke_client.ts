import { spawn } from "child_process";
import type { ChildProcessWithoutNullStreams } from "child_process";

type JsonRpcResponse = {
  readonly id: number;
  readonly result?: unknown;
  readonly error?: unknown;
};

type PendingRequest = {
  readonly resolve: (response: JsonRpcResponse) => void;
  readonly reject: (error: Error) => void;
};

export class LspSmokeClient {
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<number, PendingRequest>();
  private buffer = "";
  private nextId = 1;

  public constructor(
    serverEntry: string,
    private readonly cwd: string,
    private readonly timeoutMs: number
  ) {
    this.child = spawn(process.execPath, [serverEntry, "--stdio"], {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk: string) => {
      this.buffer += chunk;
      this.readMessages();
    });
    this.child.on("error", (error) => {
      this.rejectAll(error);
    });
    this.child.on("exit", (code, signal) => {
      this.rejectAll(new Error(`LSP exited before response: code=${code} signal=${signal}`));
    });
  }

  public request(method: string, params: Record<string, unknown>): Promise<JsonRpcResponse> {
    const id = this.nextId;
    this.nextId += 1;
    const message = { jsonrpc: "2.0", id, method, params };

    const response = new Promise<JsonRpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out waiting for ${method}`));
      }, this.timeoutMs);

      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
    });

    this.write(message);
    return response;
  }

  public notify(method: string, params: Record<string, unknown>): void {
    this.write({ jsonrpc: "2.0", method, params });
  }

  public async stop(): Promise<void> {
    if (this.child.exitCode !== null || this.child.signalCode !== null) {
      return;
    }

    this.child.kill();
    await new Promise<void>((resolve) => {
      this.child.once("exit", () => resolve());
    });
  }

  private write(message: Record<string, unknown>): void {
    const body = JSON.stringify(message);
    this.child.stdin.write(`Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`);
  }

  private readMessages(): void {
    for (;;) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd < 0) {
        return;
      }

      const contentLength = contentLengthFromHeader(this.buffer.slice(0, headerEnd));
      if (contentLength === null) {
        throw new Error("Missing Content-Length header");
      }

      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + contentLength;
      if (this.buffer.length < bodyEnd) {
        return;
      }

      const body = this.buffer.slice(bodyStart, bodyEnd);
      this.buffer = this.buffer.slice(bodyEnd);
      this.handleMessage(JSON.parse(body));
    }
  }

  private handleMessage(message: unknown): void {
    if (!isJsonRpcResponse(message)) {
      return;
    }

    const pending = this.pending.get(message.id);
    if (!pending) {
      return;
    }

    this.pending.delete(message.id);
    pending.resolve(message);
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();
  }
}

export function runServerWithArgs(
  serverEntry: string,
  cwd: string,
  args: readonly string[]
): Promise<{ code: number | null; stderr: string }> {
  const child = spawn(process.execPath, [serverEntry, ...args], {
    cwd,
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });

  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, stderr }));
  });
}

function contentLengthFromHeader(header: string): number | null {
  for (const line of header.split("\r\n")) {
    const [name, value] = line.split(": ");
    if (name === "Content-Length" && value) {
      return Number.parseInt(value, 10);
    }
  }

  return null;
}

function isJsonRpcResponse(message: unknown): message is JsonRpcResponse {
  if (!message || typeof message !== "object") {
    return false;
  }

  return "id" in message && typeof message.id === "number";
}
