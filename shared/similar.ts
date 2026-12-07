// Near-duplicate check for post ideas: "done is a claim" vs "done is a word", "docs that keep up" vs "documents that keep up".
const STOP = new Set(['a', 'an', 'the', 'is', 'it', 'its', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'your', 'you', 'that', 'this', 'with', 'not', 'one', 'by'])
const SAME: Record<string, string> = { docs: 'document', documents: 'document', doc: 'document', screenshot: 'screenshot', screenshots: 'screenshot', agents: 'agent', people: 'person', asks: 'ask', decides: 'decide' }

export function words(s: string) {
  return new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w)).map(w => SAME[w] ?? w.replace(/s$/, '')))
}

// True when two titles or hooks share most of their meaningful words.
export function similar(a: string, b: string, threshold = 0.5) {
  const x = words(a), y = words(b)
  if (!x.size || !y.size) return false
  let shared = 0
  for (const w of x) if (y.has(w)) shared++
  return shared / Math.min(x.size, y.size) >= threshold
}
