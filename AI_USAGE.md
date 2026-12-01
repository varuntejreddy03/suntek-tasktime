# AI usage

I used Claude Code to plan and implement the initial version, and OpenAI Codex to refine the light-theme UI, fix the logout redirect, verify the assignment requirements, and update the documentation. The app also uses OpenRouter for optional task suggestions.

## Tools

- **Claude Code (Anthropic)**: planning, scaffolding, implementation, initial API tests, and initial documentation.
- **Codex (OpenAI)**: light-theme UI, logout cache fix, browser and API verification, time-log validation, and submission documentation.
- **OpenRouter (`openrouter/free`)**: routes the in-app task suggestion requests to an available free model that supports structured output.

## Development prompts

The prompts below are paraphrased for readability.

### Claude Code

- Review the assignment brief and propose an implementation plan covering the tech stack, data model, authentication, API, time tracking, daily summaries, and deployment.
- Build the full-stack application and use OpenRouter to suggest an editable title and description from a rough task note.

### OpenAI Codex

- Improve the task interface and switch it to a light theme.
- Investigate why logout is failing and fix the sign-out flow.
- Verify the app and deliverables against the assignment requirements, identify remaining gaps, and document how AI was used.
- Deploy the frontend, API, and PostgreSQL on an Ubuntu VPS alongside existing services. Configure the public hostname and HTTPS, and verify that the demo account works.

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
