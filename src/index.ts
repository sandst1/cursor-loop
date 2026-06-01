#!/usr/bin/env node

import { resolve } from "node:path";
import { parseArgs, MAIN_HELP, type RunCommand } from "./args.js";
import { loadPrompt, renderPrompt } from "./prompt.js";
import { countUncheckedTasks, hasUncheckedTasks, pickFirstUncheckedTask } from "./task-picker.js";
import { listModels, modelId, runFreshAgent } from "./sdk.js";

async function main(): Promise<void> {
  const command = parseArgs(process.argv.slice(2));

  switch (command.name) {
    case "help":
      console.log(MAIN_HELP);
      return;
    case "models":
      await printModels();
      return;
    case "run":
      await run(command);
      return;
  }
}

async function run(command: RunCommand): Promise<void> {
  const apiKey = requireApiKey();
  const cwd = resolve(command.cwd);
  const taskFile = command.pickTasksFrom ? resolve(cwd, command.pickTasksFrom) : undefined;
  const promptTemplate = await loadPrompt(command);
  const initialTaskCount = taskFile ? await countUncheckedTasks(taskFile) : undefined;
  const maxIterations = command.limit ?? initialTaskCount ?? 1;
  const displayedTotal = initialTaskCount === undefined
    ? maxIterations
    : Math.min(initialTaskCount, maxIterations);

  if (taskFile && initialTaskCount === 0) {
    console.log(`No unchecked tasks found in ${taskFile}.`);
    return;
  }

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const task = taskFile ? await pickFirstUncheckedTask(taskFile) : undefined;

    if (taskFile && !task) {
      console.log(`No unchecked tasks found in ${taskFile}.`);
      return;
    }

    const renderedPrompt = renderPrompt(promptTemplate, {
      task,
      taskFile,
      iteration,
      cwd,
    });

    console.log(`\nStarting fresh Cursor agent (${formatIteration(iteration, displayedTotal)})`);
    console.log(`cwd: ${cwd}`);
    console.log(`model: ${command.model}`);
    if (task) {
      console.log(`task: ${task.text} (${taskFile}:${task.line})`);
    }

    const outcome = await runFreshAgent({
      prompt: renderedPrompt,
      apiKey,
      model: command.model,
      cwd,
      stream: (text) => process.stdout.write(text),
    });

    process.stdout.write("\n");

    if (outcome.kind === "startup-error") {
      console.error(`Cursor SDK startup failed: ${outcome.error.message}`);
      console.error(`retryable: ${outcome.error.isRetryable}`);
      process.exit(1);
    }

    if (outcome.kind === "run-error") {
      console.error("Cursor agent run failed.");
      console.error(formatResult(outcome.result));
      process.exit(2);
    }

    console.log(formatStatus(outcome.result) ?? "Cursor agent run finished.");

    if (!taskFile) {
      return;
    }

    if (!(await hasUncheckedTasks(taskFile))) {
      console.log(`No unchecked tasks remain in ${taskFile}.`);
      return;
    }
  }
}

function formatIteration(iteration: number, limit: number): string {
  return `task ${iteration}/${limit}`;
}

async function printModels(): Promise<void> {
  const apiKey = requireApiKey();
  const models = await listModels(apiKey);
  const ids = models.map(modelId).filter((id): id is string => id !== undefined);

  if (ids.length === 0) {
    console.log("No models returned for this API key.");
    return;
  }

  for (const id of ids.sort()) {
    console.log(id);
  }
}

function requireApiKey(): string {
  const apiKey = process.env.CURSOR_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("CURSOR_API_KEY must be set");
  }
  return apiKey;
}

function formatResult(result: unknown): string {
  if (!result || typeof result !== "object") {
    return String(result);
  }

  const maybeResult = (result as { result?: unknown }).result;
  const maybeStatus = (result as { status?: unknown }).status;
  const parts: string[] = [];

  if (typeof maybeStatus === "string") {
    parts.push(`status: ${maybeStatus}`);
  }

  if (typeof maybeResult === "string" && maybeResult.trim().length > 0) {
    parts.push(maybeResult.trim());
  }

  return parts.length > 0 ? parts.join("\n") : JSON.stringify(result, null, 2);
}

function formatStatus(result: unknown): string | undefined {
  if (!result || typeof result !== "object") return undefined;
  const maybeStatus = (result as { status?: unknown }).status;
  return typeof maybeStatus === "string" ? `Cursor agent run finished: ${maybeStatus}` : undefined;
}

main().catch((error) => {
  console.error(formatError(error));
  process.exit(1);
});

function formatError(error: unknown): string {
  if (error instanceof Error) {
    if (error.message.trim().length > 0) return error.message;
    return error.name;
  }

  return String(error);
}
