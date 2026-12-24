// Gemini, server side only. Never import this file from a "use client" file.
// The key is GEMINI_API_KEY (in .env.local and in Vercel), never NEXT_PUBLIC_.
// Without a key, or when Gemini fails, callers fall back to text written by code.

const API = "https://generativelanguage.googleapis.com/v1beta/models";

export function geminiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

// After a rate-limit answer, stop calling for a minute (free tier limits).
let pausedUntil = 0;

/** Sends one prompt and returns the parsed JSON answer, or null on any failure. */
export async function askGeminiJson(prompt: string): Promise<unknown | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || Date.now() < pausedUntil) return null;
  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const send = () =>
    fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  try {
    let res = await send();
    // "High demand" (503) is usually brief: try once more.
    if (res.status === 503 || res.status === 500) {
      await new Promise((r) => setTimeout(r, 1000));
      res = await send();
    }
    if (res.status === 429) pausedUntil = Date.now() + 60_000;
    if (!res.ok) {
      console.warn(`Gemini: HTTP ${res.status}`);
      return null;
    }
    const data = await res.json();
    const text: unknown = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === "string" ? JSON.parse(text) : null;
  } catch (e) {
    console.warn("Gemini: failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/** A small in-memory cache, so the same data doesn't call Gemini again. */
export class SmallCache<T> {
  private map = new Map<string, T>();
  constructor(private max = 200) {}
  get(key: string) {
    return this.map.get(key);
  }
  set(key: string, value: T) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value!);
    this.map.set(key, value);
  }
}
