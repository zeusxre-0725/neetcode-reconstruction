# Fieldwork · Batch 4 workspace review

Application branch `frontend/batch-4-workspace`, local commit `f8a4987dc9b32ad11d9c95b265e678f60da2dec0` on main revision `7d2c0882a41528424f6cad66b951dbdb80ebd063`.

## Exercise workspace

The reader, editor and test console share a revision and language. Desktop separators support drag, arrows, Home and End. Maximize editor retains the model and restores the split on Escape. On narrow screens Problem, Code and Results move focus through the same mounted panels. The toolbar keeps Save draft, Run sample and Submit together.

Appearance follows System, Light and Dark. Draft comparison uses the existing conditional writes. The console matches sample results by public case ID and displays returned values as text. Only graded acceptance earns credit.

## Verification

- Lint, TypeScript and 28 Node tests passed.
- Chromium passed 13 original workflow journeys, eight design-system journeys, five learning journeys and eight workspace checks. Coverage included a double activation, saved layout, editor fallback, draft recovery and escaped output.
- Production build and isolation scan passed across 239 files and 14 deployment traces. The development reference returned 404. The generated and served sanitizer matched the installed DOMPurify module byte for byte.

Chromium used development fixtures. Live authentication, durable storage and worker execution require separate integration verification. The API exposes verdicts and optional sample details. Compiler diagnostics, performance measurements and custom case execution require backend support. Guest edits stay in the current tab. Signed-in learners should save before leaving.

## Files

```
M	web/DESIGN.md
M	web/DEVELOPMENT.md
M	web/app/exercises/[slug]/page.tsx
A	web/app/exercises/[slug]/workspace.css
M	web/app/style.css
M	web/components/code-editor.tsx
M	web/components/results.tsx
M	web/components/tabs.tsx
A	web/components/workspace-split.tsx
M	web/components/workspace.tsx
A	web/tests/browser/workspace.py
```

## Screenshots

### Desktop · dark

![Desktop · dark](screenshots/desktop-dark.png)

### Desktop · light

![Desktop · light](screenshots/desktop-light.png)

### Mobile · code

![Mobile · code](screenshots/mobile-code.png)

### Mobile · sample results

![Mobile · sample results](screenshots/mobile-results.png)
