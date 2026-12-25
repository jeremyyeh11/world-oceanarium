// Reads the animals' rows for hooks/useCreatures.js. A file of its own, without React or Vite, so
// tests/creatureLoading.test.mjs can run it.

// A request that never answers has to end: no reserve opens without its animals. The rows are about
// 18 kB compressed, so this leaves room for a slow phone. Only seconds on screen count: a locked
// phone stops the network too, and the visitor would come back to a failure.
export const CREATURES_LIMIT_S = 20

export async function fetchCreatureRows(url, { headers, signal } = {}) {
  const request = new AbortController()
  const abort = () => request.abort()
  signal?.addEventListener('abort', abort, { once: true })
  let left = CREATURES_LIMIT_S
  const clock = setInterval(() => {
    if (!globalThis.document?.hidden) left -= 1
    if (left <= 0) abort()
  }, 1000)

  try {
    const response = await fetch(url, { signal: request.signal, headers })
    if (!response.ok) throw new Error(`Supabase creatures fetch failed (${response.status})`)
    // The clock runs on: a body can stall after its headers have arrived.
    const rows = await response.json()
    if (!Array.isArray(rows)) throw new Error('Supabase creatures answer is not a list')
    return rows
  } catch (error) {
    throw left <= 0 ? new Error(`Supabase creatures gave no answer in ${CREATURES_LIMIT_S} s`) : error
  } finally {
    clearInterval(clock)
    signal?.removeEventListener('abort', abort)
  }
}
