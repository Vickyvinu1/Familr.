/** Members only, and the database counts how often each one asks. Everything the AI does shares one daily limit. */
export async function mayAsk(request: Request): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const authorization = request.headers.get("authorization");
  if (!url || !key || !authorization) return false;
  const response = await fetch(`${url}/rest/v1/rpc/use_companion`, { method: "POST", headers: { apikey: key, authorization, "Content-Type": "application/json" }, body: "{}" });
  return response.ok;
}
