# AI usage

I used Claude Code to plan and implement the initial version, and OpenAI Codex to refine the light-theme UI, fix the logout redirect, verify the assignment requirements, and update the documentation. The app also uses OpenRouter for optional task suggestions.

## Tools

- **Claude Code (Anthropic)**: planning, scaffolding, implementation, initial API tests, and initial documentation.
- **Codex (OpenAI)**: light-theme UI, logout cache fix, browser and API verification, time-log validation, and submission documentation.
- **OpenRouter (`openai/gpt-4o-mini`)**: the in-app AI feature that turns rough task text into a clear title and description.

## Development prompts and excerpts

- **Claude Code.** I shared the full assignment brief and asked for a build plan covering the stack, data model, API, time tracking, summary, and deployment.
- **Claude Code.** I asked it to build the app and use OpenRouter for AI task suggestions.
- **Codex.** “claude did the task ui not good make light theme not dark fix ui”
- **Codex.** “logout not working check one's”
- **Codex.** I shared the assignment checklist and asked for verification of the app, the deliverables, and how to disclose AI usage.
- **Codex.** I asked it to deploy the frontend, API, and database on an Ubuntu VPS, connect both hostnames, and verify the public demo account.

## Design and verification

- TypeScript runs across the stack. PostgreSQL handles relationships, cascading deletes, and the one-running-timer-per-user constraint.
- Logout revokes a server-side session and clears the signed-in UI.
- Local verification used the Express API and PostgreSQL, with browser checks for the user flows and automated API checks for authentication, isolation, timer rules, and time calculations across midnight.

## The in-app AI prompt

`server/src/lib/ai.ts` sends this system prompt and asks for strict JSON (`{title, description}`):

```
You turn a rough to-do note into a clear task.
Return JSON with:
- "title": a specific, actionable title in Title Case, at most 80 characters, starting with a verb.
- "description": one or two sentences saying what to do and what "done" looks like.
Only use details the note states or clearly implies. Do not invent names, dates, tools or numbers.
Write in the same language as the note.
```

The response is checked with Zod before it's used. Any failure (no key, timeout, invalid JSON) falls back to the user's own text.
