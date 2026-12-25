/** MCP stdio uses stdout for JSON-RPC. All logs must go to stderr. */
export function logInfo(message: string): void {
  process.stderr.write(`${message}\n`);
}

export function logError(message: string): void {
  process.stderr.write(`${message}\n`);
}
