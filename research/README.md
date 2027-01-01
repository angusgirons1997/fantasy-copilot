# Sixth Man research

Private: never committed, released or shared. Contains or points to league data.

Two threads share this folder. Neither asks the owner to carry context between them.

| File | Written by | Read by |
| --- | --- | --- |
| `FINDINGS.md` | Research thread | App thread, before any change to advice, data sources or scoring |
| `APP-NOTES.md` | App thread | Research thread, at the start of every piece of work |
| `OBJECTIVE.md` | Research thread, once the owner agrees it | Both |
| `log/` | Research thread: working notes, negative results, run records | Only when detail is needed |

Source material: `../DOT Handoff/` (the GPT register, Lab and Strategist handovers; the four register files are identical).

## Rules
- A finding goes in `FINDINGS.md` only when it is checked and would change a decision. Everything else stays in `log/`.
- Each finding: number, date, plain-English conclusion, evidence and sample size, confidence, what it could change in the app, status (new / picked up / parked / rejected).
- A finding is information, not approval. The owner approves every change to the app.
- Research never edits `firefox/`, `tools/`, `CLAUDE.md` or `handoff/`.
