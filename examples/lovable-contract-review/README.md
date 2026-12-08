# Lovable contract review agent

A Lovable app ("Contract Companion") that sends each uploaded contract PDF to a RocketRide agent. The agent extracts twelve typed fields, checks them against a legal ops playbook, and returns a verdict (approve, negotiate or escalate) that the app saves.

Blog post: [How to Add an AI Agent to a Lovable App](https://joshuarocket.hashnode.dev/how-to-add-an-ai-agent-to-a-lovable-app). Verified Dec 4, 2026.

## What's here

| Path | What it is |
| --- | --- |
| `contract-review.pipe` | The RocketRide agent: webhook, parser, review agent, field extraction, playbook skill, Gemini |
| `start_agent.py` | Starts the agent with no idle timeout and prints its token and pk_ key |
| `skills/contract-playbook/SKILL.md` | The legal ops playbook the agent checks against |
| `lovable/src/routes/api/extract-contract.ts` | Server route: checks the session, forwards the PDF with the key, checks the reply's shape |
| `lovable/src/lib/extractContract.ts` | Browser helper: posts the file with the user's session, returns the review |
| `lovable/prompts/` | The Lovable prompts used to build and wire the app |
| `samples/acme-msa.pdf`, `samples/acme-msa-no-cap.pdf` | Test contracts (the second has no liability cap) |
| `runs/` | Logs from real runs, including the published app on Dec 4, 2026 |

## Prerequisites

- A Lovable project (apps created from May 13, 2026 use TanStack Start; older apps use an edge function for the route)
- A RocketRide Cloud account
- A Gemini API key
- Python 3

## 1. Set up RocketRide

In this folder:

```bash
pip install rocketride
rocketride login
echo "ROCKETRIDE_GEMINI_KEY=your-gemini-key" >> .env
```

`rocketride login` opens the browser and saves your RocketRide address and API key to `.env`. The Gemini key stays in this `.env` and reaches RocketRide, never Lovable.

Give `contract-review.pipe` your own `project_id` (a new GUID from `uuidgen`); the webhook is tied to it. If the Gemini preview model in the file is retired, switch to a current one.

## 2. Build the app in Lovable

Start with `lovable/prompts/1-build-app.txt`. It fixes the contracts table's column names and types before any code exists, because the agent fills them. The app the post describes uses twelve columns: party_a, party_b, agreement_type, effective_date (date), term_months (integer), total_value_usd (numeric), payment_terms, notice_period_days (integer), auto_renew (text), governing_law, liability_cap, signatories.

## 3. Start the agent

```bash
python3 start_agent.py
```

It prints a token and a key that starts with `pk_`. The webhook address is `https://api.rocketride.ai/webhook/<project_id>/webhook_1`. In Lovable, open Secrets and add:

- `ROCKETRIDE_WEBHOOK_URL`: the webhook address
- `ROCKETRIDE_PUBLIC_KEY`: the pk_ key

To stop the agent: `rocketride stop --token <token>`.

## 4. Add the route and wire the upload

Copy `lovable/src/routes/api/extract-contract.ts` and `lovable/src/lib/extractContract.ts` into the app as written. Then give Lovable the wiring prompt in `lovable/prompts/3-wire-review.txt`; it adds `review_verdict` and `review_findings` columns and tells Lovable not to change the two files.

## 5. Test it

Publish the app, sign in and upload `samples/acme-msa.pdf`. Expected: the row goes to ready with an Escalate verdict and two findings (net 45 payment terms, a value over 250,000 USD). `samples/acme-msa-no-cap.pdf` should come back as negotiate with a null liability cap. Without a session the route returns 401.

## Troubleshooting

- Every upload fails after a quiet period: the agent was started without `ttl=0` and stopped after 15 idle minutes. Restart it with `start_agent.py`.
- Every upload fails after a restart: the pk_ key changed. Update `ROCKETRIDE_PUBLIC_KEY` in Lovable's Secrets.
- "The agent returned no review: Task was stopped.": the agent is stopped; its webhook still answers HTTP 200 with the error in the body.
- The effective date shows a day early: format stored dates with `timeZone: "UTC"` (see `lovable/src/lib/formatDate-fix.ts`).
