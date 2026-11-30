# AI usage

As the assignment allows, I used AI tools while building this. This file lists what I used and how, and the full conversation export is attached to my submission.

## Tools

- **Claude Code (Anthropic)**: my pair programmer for planning, scaffolding and writing the code, which I then reviewed and ran.
- **OpenRouter (`openai/gpt-4o-mini`)**: the in-app AI feature that turns rough task text into a clear title and description.

## Prompts I gave Claude Code

1. I pasted the full assignment brief and the email from Suntek AI, then asked it to plan the build.
   - It proposed the stack, data model, API, timer and summary rules, deploy setup and a schedule.
2. "for ai use open router check my clipboard for api key build it"
   - It built the backend, then the frontend, wrote end-to-end tests, ran the app in a browser, and wrote this documentation.

## What I decided and checked

- **Stack**: TypeScript end to end, because it's my strongest area. I chose Postgres over MongoDB for the relational model, cascading deletes, and the database-level "one running timer" constraint.
- **Sessions**: server-side sessions instead of JWT, so logout really revokes access.
- **Behaviour**: I verified the flows by running the app (sign up, AI suggestion, create task, start/stop timer, daily summary). I also ran the tests, which cover:
  - auth and data isolation
  - timer rules
  - the summary splitting time at midnight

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
