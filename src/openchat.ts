// TEMPORARY: a general chatbot for the Ask LENS widget, running an open-weights model through free public endpoints
// that need no key. Remove this file and its call in AskWidget.tsx when the real assistant is ready.
// Only the question, the recent chat and a few aggregate numbers leave the browser. No posts are sent.
export type ChatTurn = { role: 'user' | 'assistant'; content: string }

const ENDPOINTS: { url: string; model: string }[] = [
  { url: 'https://api.llm7.io/v1/chat/completions', model: 'gemma4:31b' }, // Google Gemma, open weights
  { url: 'https://api.llm7.io/v1/chat/completions', model: 'mistral-Nemo-Instruct-2407' }, // Mistral, open weights
  { url: 'https://text.pollinations.ai/openai', model: 'openai' }, // gpt-oss, open weights
]

export async function openChat(history: ChatTurn[], context: string, lang: 'en' | 'ar'): Promise<string> {
  const system = `You are a friendly, capable assistant inside LENS, a social listening product. You can talk about anything, like a normal chat assistant. Answer in the language the person writes in${lang === 'ar' ? ' (default to Egyptian Arabic)' : ''}. Keep answers short and clear. When the person asks about their LENS data, use only these numbers and say so if they are not enough: ${context}`
  const messages = [{ role: 'system', content: system }, ...history.slice(-10)]
  let last: Error = new Error('no endpoint answered')
  for (const e of ENDPOINTS) {
    try {
      const r = await fetch(e.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: e.model, max_tokens: 700, temperature: 0.6, messages }) })
      if (!r.ok) throw new Error(`${e.model} answered ${r.status}`)
      const j: any = await r.json()
      const out = String(j.choices?.[0]?.message?.content || '').trim()
      if (out) return out
      throw new Error(`${e.model} returned nothing`)
    } catch (err) { last = err as Error }
  }
  throw last
}
