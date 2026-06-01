# cursor-loop

Run fresh Cursor SDK agents from a Node command line app.

`cursor-loop` is for repetitive task lists where each step should get a clean agent context. The durable state lives in your files, usually a prompt file and a markdown task list.

## Requirements

- Node.js 20+
- `CURSOR_API_KEY`

```bash
export CURSOR_API_KEY="cursor_..."
```

## Local Setup

Install dependencies and build the local CLI:

```bash
npm install
npm run build
```

Run it directly:

```bash
node dist/index.js --help
```

Optionally link it so `cursor-loop` works from any folder on this machine:

```bash
npm link
cursor-loop --help
```

## Usage

`cursor-loop` runs the loop directly. The only subcommand is `models`.

Run a one-shot prompt in the current directory:

```bash
cursor-loop --prompt "Review README.md and fix obvious typos."
```

Choose a model explicitly:

```bash
cursor-loop --model gpt-5.5 --prompt "Review README.md and fix obvious typos."
```

Run from a prompt file:

```bash
cursor-loop --prompt-file prompt.md
```

Pick tasks from a markdown checklist:

```bash
cursor-loop --prompt-file prompt.md --pick-tasks-from docs/task-plan.md
```

Limit how many checkbox tasks to run:

```bash
cursor-loop --prompt-file prompt.md --pick-tasks-from docs/task-plan.md --limit 3
```

Choose a model with a prompt file:

```bash
cursor-loop --prompt-file prompt.md --model composer-2.5
```

List available models:

```bash
cursor-loop models
```

## Task Files

`--pick-tasks-from` reads the first unchecked markdown checkbox:

```md
- [x] Update installation docs
- [ ] Add a troubleshooting section
- [ ] Verify CLI help output
```

Task selection is deterministic. Each iteration rereads the task file and picks
the first unchecked checkbox in file order. Without `--limit`, it keeps
selecting the next unchecked task until none remain.

Progress is shown against the number of unchecked tasks found at startup. If the
file starts with five unchecked tasks, the runs are shown as `task 1/5`,
`task 2/5`, and so on. With `--limit 3`, the total is capped at `3`.

When `--pick-tasks-from` is used, cursor-loop wraps your prompt in strict
single-task instructions. The agent receives the selected checkbox text, file,
and line number, and is told to complete only that checkbox before stopping.
Assistant output is streamed as the agent works, so progress is visible during
each iteration.

The selected task is injected into the prompt template with these variables:

- `{{task}}`
- `{{taskLine}}`
- `{{taskFile}}`
- `{{iteration}}`
- `{{cwd}}`

Example `prompt.md`:

```md
Do exactly this task: {{task}}

Task file: {{taskFile}}
Task line: {{taskLine}}

Update the relevant files and check off the task when complete.
Stop after this task.
```

If `--pick-tasks-from` is used without `--prompt` or `--prompt-file`, `cursor-loop` uses a generic one-task prompt.

## Exit Codes

- `0`: all requested iterations finished successfully, or no unchecked tasks remain.
- `1`: CLI validation, missing API key, SDK startup, or unexpected error.
- `2`: the Cursor agent run started but returned SDK status `error`.
