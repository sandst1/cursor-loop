export interface RunAgentOptions {
  prompt: string;
  apiKey: string;
  model: string;
  cwd: string;
  stream?: (text: string) => void;
}

export type AgentRunOutcome =
  | { kind: "finished"; result: unknown }
  | { kind: "run-error"; result: unknown }
  | { kind: "startup-error"; error: CursorStartupError };

export interface CursorStartupError {
  message: string;
  isRetryable?: boolean;
}

export async function runFreshAgent(options: RunAgentOptions): Promise<AgentRunOutcome> {
  const { Agent, CursorAgentError } = await import("@cursor/sdk");
  let agent: unknown;

  try {
    agent = await Agent.create({
      apiKey: options.apiKey,
      model: { id: options.model },
      local: { cwd: options.cwd },
    });

    const run = await (agent as { send(prompt: string): Promise<CursorRun> }).send(options.prompt);

    for await (const event of run.stream()) {
      const text = textFromStreamEvent(event);
      if (text) options.stream?.(text);
    }

    const result = await run.wait();

    if (result.status === "error") {
      return { kind: "run-error", result };
    }

    return { kind: "finished", result };
  } catch (error) {
    if (error instanceof CursorAgentError) {
      return { kind: "startup-error", error };
    }
    throw error;
  } finally {
    const dispose = (agent as { [Symbol.asyncDispose]?: () => Promise<void> } | undefined)?.[Symbol.asyncDispose];
    if (dispose) await dispose.call(agent);
  }
}

interface CursorRun {
  stream(): AsyncIterable<unknown>;
  wait(): Promise<{ status?: string; result?: unknown }>;
}

function textFromStreamEvent(event: unknown): string | undefined {
  if (!event || typeof event !== "object") return undefined;
  const typedEvent = event as { type?: unknown; message?: { content?: unknown } };
  if (typedEvent.type !== "assistant") return undefined;
  if (!Array.isArray(typedEvent.message?.content)) return undefined;

  let text = "";
  for (const block of typedEvent.message.content) {
    if (!block || typeof block !== "object") continue;
    const maybeText = (block as { type?: unknown; text?: unknown }).text;
    const maybeType = (block as { type?: unknown; text?: unknown }).type;
    if (maybeType === "text" && typeof maybeText === "string") {
      text += maybeText;
    }
  }

  return text || undefined;
}

export async function listModels(apiKey: string): Promise<unknown[]> {
  const { Cursor } = await import("@cursor/sdk");
  const response = await Cursor.models.list({ apiKey });
  if (Array.isArray(response)) return response;

  if (response && typeof response === "object" && "models" in response) {
    const models = (response as { models?: unknown }).models;
    if (Array.isArray(models)) return models;
  }

  return [];
}

export function modelId(model: unknown): string | undefined {
  if (!model || typeof model !== "object") return undefined;
  const id = (model as { id?: unknown }).id;
  return typeof id === "string" ? id : undefined;
}
