export type Command = RunCommand | ModelsCommand | HelpCommand;

export interface RunCommand {
  name: "run";
  prompt?: string;
  promptFile?: string;
  pickTasksFrom?: string;
  model: string;
  limit?: number;
  cwd: string;
}

export interface ModelsCommand {
  name: "models";
}

export interface HelpCommand {
  name: "help";
}

const DEFAULT_MODEL = "composer-2.5";

export const MAIN_HELP = `cursor-loop

Run fresh Cursor SDK agents from a Node CLI.

Usage:
  cursor-loop --prompt "Fix the next task"
  cursor-loop --model gpt-5.5 --prompt "Fix the next task"
  cursor-loop --pick-tasks-from docs/task-plan.md
  cursor-loop --model claude-sonnet-4-6 --prompt-file prompt.md --pick-tasks-from docs/task-plan.md --limit 3
  cursor-loop models

Commands:
  models    List Cursor models available to your API key

Global requirements:
  CURSOR_API_KEY must be set in the environment.

Flags:
  --prompt <text>              Inline prompt text.
  --prompt-file <path>         Read prompt text from a file.
  --pick-tasks-from <path>     Pick the first unchecked markdown checkbox from this file.
  --model <id>                 Cursor model id. Default: composer-2.5.
  --limit <number>             Maximum task iterations. Without --pick-tasks-from, the prompt runs once.
  --cwd <path>                 Working directory for local Cursor agents. Default: current directory.
  --help                       Show this help.

Prompt template variables:
  {{task}}        Selected checkbox text, or empty without --pick-tasks-from.
  {{taskLine}}    1-based line number for the selected checkbox, or empty.
  {{taskFile}}    Path passed to --pick-tasks-from, or empty.
  {{iteration}}   Current 1-based iteration.
  {{cwd}}         Working directory used for local agents.

If --pick-tasks-from is set without --prompt or --prompt-file, cursor-loop uses a
generic one-task prompt that asks the agent to complete {{task}} and update the
checkbox when done. With --pick-tasks-from and no --limit, cursor-loop keeps
selecting the next unchecked task until none remain. Progress is shown against
the number of unchecked tasks found at startup.`;

export function parseArgs(argv: string[]): Command {
  const [command, ...rest] = argv;

  if (!command || command === "--help" || command === "-h" || command === "help") {
    return { name: "help" };
  }

  if (command === "models") {
    assertNoUnexpectedPositionals(rest, "models");
    return { name: "models" };
  }

  if (command === "run") {
    throw new Error("The run subcommand was removed. Use cursor-loop directly, e.g. cursor-loop --prompt \"...\"");
  }

  return parseRun(argv);
}

function parseRun(args: string[]): RunCommand | HelpCommand {
  const command: RunCommand = {
    name: "run",
    model: DEFAULT_MODEL,
    cwd: process.cwd(),
  };

  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;

    switch (arg) {
      case "--help":
      case "-h":
        return { name: "help" };
      case "--prompt":
        command.prompt = readFlagValue(args, ++index, arg);
        break;
      case "--prompt-file":
        command.promptFile = readFlagValue(args, ++index, arg);
        break;
      case "--pick-tasks-from":
        command.pickTasksFrom = readFlagValue(args, ++index, arg);
        break;
      case "--model":
        command.model = readFlagValue(args, ++index, arg);
        break;
      case "--limit": {
        const rawLimit = readFlagValue(args, ++index, arg);
        const parsed = Number.parseInt(rawLimit, 10);
        if (!Number.isSafeInteger(parsed) || parsed < 1) {
          throw new Error("--limit must be a positive integer");
        }
        command.limit = parsed;
        break;
      }
      case "--cwd":
        command.cwd = readFlagValue(args, ++index, arg);
        break;
      default:
        throw new Error(`Unknown run flag: ${arg}`);
    }
  }

  if (command.prompt && command.promptFile) {
    throw new Error("Use either --prompt or --prompt-file, not both");
  }

  if (!command.prompt && !command.promptFile && !command.pickTasksFrom) {
    throw new Error("Provide --prompt, --prompt-file, or --pick-tasks-from");
  }

  return command;
}

function readFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value`);
  }
  return value;
}

function assertNoUnexpectedPositionals(args: string[], command: string): void {
  const helpOnly = args.length === 1 && (args[0] === "--help" || args[0] === "-h");
  if (args.length > 0 && !helpOnly) {
    throw new Error(`Unexpected arguments for ${command}: ${args.join(" ")}`);
  }
}
