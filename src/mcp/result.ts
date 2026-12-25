import { toErrorPayload } from "../errors.js";

export function jsonResult(payload: object): {
  content: [{ type: "text"; text: string }];
  structuredContent: Record<string, unknown>;
} {
  const structuredContent = payload as Record<string, unknown>;
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent,
  };
}

export function errorResult(error: unknown): {
  content: [{ type: "text"; text: string }];
  structuredContent: Record<string, unknown>;
  isError: true;
} {
  const payload = toErrorPayload(error);
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload as Record<string, unknown>,
    isError: true,
  };
}
