import { Database } from "bun:sqlite";
import { homedir } from "node:os";

export type Command = {
  summary: string;
  run: (argv: string[]) => number | void | Promise<number | void>;
};

export type Commands = Record<string, Command>;

export function home(): string {
  return Bun.env.HOME ?? homedir();
}

function toScreamingSnake(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();
}

export function config<T extends Record<string, string | undefined>>(
  namespace: string,
  defaults: T,
  legacy: Partial<Record<keyof T, string>> = {},
): T {
  const prefix = `AGENTKIT_${toScreamingSnake(namespace)}_`;
  const resolved: Record<string, string | undefined> = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    const namespaced = Bun.env[`${prefix}${toScreamingSnake(key)}`];
    const legacyVar = legacy[key as keyof T];
    const legacyVal = legacyVar ? Bun.env[legacyVar] : undefined;
    resolved[key] = namespaced ?? legacyVal ?? fallback;
  }
  return resolved as T;
}

export interface OpenDbOptions {
  readonly?: boolean;
  migrations?: readonly string[];
}

export function open(path: string, opts: OpenDbOptions = {}): Database {
  const readonly = opts.readonly === true;
  const db = new Database(path, {
    readonly,
    create: !readonly,
    strict: true,
  });

  if (!readonly) {
    db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
    const migrations = opts.migrations ?? [];
    if (migrations.length > 0) {
      const migrate = db.transaction(() => {
        const versionRow = db.query<{ user_version: number }, []>("PRAGMA user_version").get();
        const current = versionRow?.user_version ?? 0;
        for (let i = current; i < migrations.length; i += 1) {
          const sql = migrations[i];
          if (sql) db.exec(sql);
          db.exec(`PRAGMA user_version = ${i + 1};`);
        }
      });
      migrate.immediate();
    }
  }

  return db;
}

export interface Logger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

export function logger(scope: string, opts: { time?: boolean } = {}): Logger {
  const format = (level: string, msg: string): string => {
    const ts = opts.time ? `${new Date().toISOString()} ` : "";
    return `${ts}[${scope}] ${level}: ${msg}`;
  };
  return {
    info: (msg) => console.error(format("info", msg)),
    warn: (msg) => console.error(format("warn", msg)),
    error: (msg) => console.error(format("error", msg)),
  };
}

export async function dispatch(name: string, commands: Commands, argv: string[]): Promise<number> {
  const [sub, ...rest] = argv;
  if (!sub || sub === "-h" || sub === "--help") {
    const lines = Object.entries(commands).map(([k, v]) => `  ${k.padEnd(10)} ${v.summary}`);
    console.log(`Usage: ${name} <command> [args]\n\nCommands:\n${lines.join("\n")}`);
    return 0;
  }
  const cmd = commands[sub];
  if (!cmd) {
    console.error(`${name}: unknown command "${sub}". Run "${name} --help" for usage.`);
    return 2;
  }
  const code = await cmd.run(rest);
  return typeof code === "number" ? code : 0;
}

export async function run(main: (argv: string[]) => number | void | Promise<number | void>): Promise<void> {
  try {
    const code = await main(Bun.argv.slice(2));
    if (typeof code === "number" && code !== 0) {
      process.exitCode = code;
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
