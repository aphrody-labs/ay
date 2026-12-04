export interface LogFields {
  readonly requestId?: string;
  readonly [key: string]: unknown;
}

export function logInfo(event: string, fields: LogFields = {}): void {
  console.log(
    JSON.stringify({
      level: "info",
      ts: new Date().toISOString(),
      service: "ay-edge",
      event,
      ...fields,
    }),
  );
}

export function logError(
  event: string,
  error: unknown,
  fields: LogFields = {},
): void {
  console.error(
    JSON.stringify({
      level: "error",
      ts: new Date().toISOString(),
      service: "ay-edge",
      event,
      error: error instanceof Error ? error.message : String(error),
      ...fields,
    }),
  );
}
