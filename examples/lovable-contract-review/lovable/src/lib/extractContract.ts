import { supabase } from "@/integrations/supabase/client";

// null when the contract leaves a field out
export interface ContractFields {
  party_a: string | null;
  party_b: string | null;
  agreement_type: string | null;
  effective_date: string | null;
  term_months: number | null;
  total_value_usd: number | null;
  payment_terms: string | null;
  notice_period_days: number | null;
  auto_renew: string | null;
  governing_law: string | null;
  liability_cap: string | null;
  signatories: string | null;
}

export interface ContractReview {
  fields: ContractFields;
  verdict: "approve" | "negotiate" | "escalate";
  findings: string[];
}

export async function extractContract(file: File): Promise<ContractReview> {
  const body = new FormData();
  body.append("file", file);
  const { data } = await supabase.auth.getSession(); // the route only accepts signed-in users
  const res = await fetch("/api/extract-contract", {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body,
  });
  if (!res.ok) throw new Error((await res.text()) || `Review failed (${res.status})`);
  return (await res.json()) as ContractReview;
}
