# AI usage

I used Claude Code to plan and implement the initial version, and OpenAI Codex to refine the light-theme UI, fix the logout redirect, verify the assignment requirements, and update the documentation. The app also uses OpenRouter for optional task suggestions.

## Tools

- **Claude Code (Anthropic)**: planning, scaffolding, implementation, API tests, UI iterations, the daily demo reset, the recorded demo, the CI/CD pipeline, and documentation.
- **Codex (OpenAI)**: light-theme UI, logout cache fix, browser and API verification, time-log validation, and submission documentation.
- **OpenRouter (`openrouter/free`)**: routes the in-app task suggestion requests to an available free model that supports structured output.

## Development prompts

The prompts below are paraphrased for readability.

### Claude Code

**Planning and build**

- Review the assignment brief and propose an implementation plan covering the tech stack, data model, authentication, API, time tracking, daily summaries, and deployment.
- Build the full-stack application and use OpenRouter to suggest an editable title and description from a rough task note.

**UI iterations** (I reviewed each round in the browser and asked for changes)

- The first UI looks too plain and the UX needs work; redesign it.
- Remove the sparkle "AI" icons; they look gimmicky.
- The UI still lacks a wow factor; push the visual design further. (The dark design from this round was later replaced with the light theme through Codex.)

**Review and polish**

- Rate the submission honestly from the point of view of a fresher full-stack hiring panel, and list what could cost points.
- Reset the demo account now and keep it clean automatically, so reviewers never see another reviewer's test data.
- Record a demo of the real app, show it on the landing page and in the README, and improve the landing page.
- Add CI/CD so every push to `main` is tested and deployed to the VPS automatically, without breaking the other services on the server.
- Write an interview preparation document that explains what was built and the reasoning behind each design decision.

### OpenAI Codex

- Improve the task interface and switch it to a light theme.
- Investigate why logout is failing and fix the sign-out flow.
- Verify the app and deliverables against the assignment requirements, identify remaining gaps, and document how AI was used.
- Deploy the frontend, API, and PostgreSQL on an Ubuntu VPS alongside existing services. Configure the public hostname and HTTPS, and verify that the demo account works.

## Design and verification

- TypeScript runs across the stack. PostgreSQL handles relationships, cascading deletes, and the one-running-timer-per-user constraint.
- Logout revokes a server-side session and clears the signed-in UI.
- Local verification used the Express API and PostgreSQL, with browser checks for the user flows and automated API checks for authentication, isolation, timer rules, and time calculations across midnight.
- The demo account rebuilds itself on the first demo login after midnight; an API test covers the reset.
- Every push to `main` runs the tests, deploys through a deploy key that can only run the deploy script, rolls back if the new containers are unhealthy, and smoke-tests the live site.

## What I owned

AI wrote most of the code. I owned the decisions and the checks:

- chose the stack and the deployment target, and approved the plan before any code was written
- reviewed every UI round in the browser and sent changes back until it met my bar
- verified the flows myself, and kept the tests running in CI
- deployed to my own server and confirmed the live demo works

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
