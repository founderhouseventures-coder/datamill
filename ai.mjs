export class LimitError extends Error {
  constructor(seconds) { super("Aether is out of free tokens"); this.waitMs = Math.max(seconds, 3600) * 1000; }
}

/** One JSON answer from Aether. Adds the tokens spent to state.tokens. */
export async function askJson(state, prompt, temperature = 0.7) {
  if (state.tokens >= state.budget) throw new LimitError(0);
  const res = await fetch("https://aether-yrs.vercel.app/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(75_000),
    headers: { authorization: `Bearer ${process.env.AETHER_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "aether", temperature, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
  });
  if (res.status === 429) throw new LimitError(Number(res.headers.get("retry-after")) || 0);
  if (!res.ok) throw new Error(`Aether ${res.status}`);
  const json = await res.json();
  const text = json.choices?.[0]?.message?.content ?? "";
  state.tokens += json.usage?.total_tokens ?? Math.ceil((prompt.length + text.length) / 3);
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
}
