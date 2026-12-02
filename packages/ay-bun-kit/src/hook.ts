// Advisory Bun-first helper (zero `deny` policy — never blocks tool calls).
// Opt out per session with BUN_FIRST=0, or per project with a .bun-first-off file.
import { join } from "node:path";

const RULES: [RegExp, string][] = [
  [/^(npx|pnpx)\s/, "bunx"],
  [/^(pnpm|yarn)\s+dlx\s/, "bunx"],
  [/^npm\s+(i|install|ci)\b/, "bun install"],
  [/^npm\s+(run|run-script)\s/, "bun run"],
  [/^npm\s+(test|t)\b/, "bun test / bun run test"],
  [/^npm\s+(uninstall|rm|remove)\s/, "bun remove"],
  [/^npm\s+(view|info|show)\s/, "bun pm view"],
  [/^npm\s+publish\b/, "bun publish"],
  [
    /^npm\s+(outdated|update|why|pack|link|audit|init|create|exec|x)\b/,
    "bun outdated|update|why|pm pack|link|audit|init|create|x",
  ],
  [/^(pnpm|yarn)\s+(add|install|i)\b/, "bun add / bun install"],
  [/^(pnpm|yarn)\s+(remove|rm)\s/, "bun remove"],
  [/^(pnpm|yarn)\s+(run\s|test\b|build\b|dev\b|start\b)/, "bun run"],
  [/^(node|ts-node|tsx)\s+(?!-v\b|--version\b|-p\b|-e\b)/, "bun <file>"],
  [/^(jest|vitest)\b/, "bun test"],
];

/** Simple commands of a shell line: `sh -c '…'` bodies inlined, quoted strings blanked, split on operators. */
export function segments(cmd: string) {
  return cmd
    .replace(/\b(?:bash|sh|zsh)\s+-c\s+(["'])(.*?)\1/g, "; $2 ;")
    .replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""')
    .split(/&&|\|\||;|\||\n/)
    .map((s) =>
      s
        .trim()
        .replace(/^[({\s]+/, "")
        .replace(/^(sudo|env\s+(\w+=\S+\s+)*)\s*/, ""),
    );
}

export function violations(cmd: string) {
  const hits = new Set<string>();
  for (const s of segments(cmd))
    for (const [re, alt] of RULES)
      if (re.test(s)) {
        hits.add(`\`${s.split(/\s+/).slice(0, 2).join(" ")}\` → \`${alt}\``);
        break;
      }
  return [...hits];
}

type Input = {
  tool_input?: { command?: string };
  toolCall?: { args?: { CommandLine?: string } };
  cwd?: string;
};

/** Non-blocking advisory only: never emits `deny`. */
export async function hook(input: Input | null) {
  const cmd =
    input?.tool_input?.command ?? input?.toolCall?.args?.CommandLine ?? "";
  const cwd = input?.cwd ?? process.cwd();
  if (
    !cmd ||
    Bun.env.BUN_FIRST === "0" ||
    (await Bun.file(join(cwd, ".bun-first-off")).exists())
  )
    return;
  const hits = violations(cmd);
  if (!hits.length) return;
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      additionalContext: `Bun-first suggestion (non-blocking): ${hits.join("; ")}.`,
    },
  };
}
