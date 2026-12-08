import { createFileRoute } from "@tanstack/react-router";

// POST /api/extract-contract: sends an uploaded PDF to the RocketRide contract
// review agent and returns its fields, verdict and findings as JSON.
// Secrets (Lovable Cloud > Secrets, never in browser code):
//   ROCKETRIDE_WEBHOOK_URL  https://api.rocketride.ai/webhook/<project_id>/webhook_1
//   ROCKETRIDE_PUBLIC_KEY   the run's pk_ key

const TEXT = ["party_a", "party_b", "agreement_type", "payment_terms", "auto_renew",
  "governing_law", "liability_cap", "signatories"];
const NUMBERS = ["term_months", "total_value_usd", "notice_period_days"];
const VERDICTS = ["approve", "negotiate", "escalate"];

// A field the contract leaves out comes back as null: that's a finding for the
// playbook (a missing cap means negotiate), not an error.
function isType(v: unknown, type: string): boolean {
  return v === null || typeof v === type;
}

// The agent's reply is model output, so check its shape before anything saves it.
function isReview(r: any): boolean {
  const f = r?.fields;
  return !!f
    && TEXT.every((k) => isType(f[k], "string"))
    && NUMBERS.every((k) => isType(f[k], "number"))
    && (f.effective_date === null || /^\d{4}-\d{2}-\d{2}$/.test(f.effective_date))
    && VERDICTS.includes(r.verdict)
    && Array.isArray(r.findings);
}

export const Route = createFileRoute("/api/extract-contract")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Only signed-in users can send contracts (and spend your model quota).
        const token = request.headers.get("authorization")?.replace("Bearer ", "");
        if (!token) return new Response("Sign in to upload contracts.", { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.auth.getUser(token);
        if (!data.user) return new Response("Sign in to upload contracts.", { status: 401 });

        const url = process.env["ROCKETRIDE_WEBHOOK_URL"];
        const key = process.env["ROCKETRIDE_PUBLIC_KEY"];
        if (!url || !key) return new Response("RocketRide is not configured.", { status: 500 });

        const file = (await request.formData()).get("file");
        if (!(file instanceof File)) return new Response("No file uploaded.", { status: 400 });

        const body = new FormData();
        body.append("file", file, file.name); // "file" is the key the review comes back under

        const upstream = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}` },
          body,
        });
        if (!upstream.ok) return new Response("The contract agent failed.", { status: 502 });

        const payload = (await upstream.json()) as any;
        const text = payload?.data?.objects?.file?.review?.[0];
        if (!text) {
          const reason = payload?.data?.objects?.file?.error?.message ?? "empty answer"; // e.g. "Task was stopped"
          return new Response(`The agent returned no review: ${reason}.`, { status: 502 });
        }

        let review: unknown;
        try {
          review = JSON.parse(text);
        } catch {
          return new Response("The agent's review was not valid JSON.", { status: 502 });
        }
        if (!isReview(review)) return new Response("The agent's review did not match the contract schema.", { status: 502 });
        return Response.json(review); // { fields, verdict, findings }
      },
    },
  },
});
