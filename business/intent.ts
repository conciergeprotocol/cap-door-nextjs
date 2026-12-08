/**
 * Account questions have to fail closed, before the model answers them.
 * A public question stays 'public'. Edit the patterns with the tools in tools.ts.
 */

export type AskKind = 'public' | 'account' | 'write'

const WRITE = /\b(add to (my )?cart|place (an |the |my )?order|check ?out|purchase|buy)\b/
const FOLLOW_UP = /^(y(es|ep|eah)?|ok(ay)?|sure|please|do it|go ahead|that one|confirm|size\s+[\w./+-]+|[smlx]{1,4}|l\/xl|one size|\d{1,2}(\.\d)?)$/i

export function askKind(message: string): AskKind {
  const text = message.toLowerCase()
  if (WRITE.test(text)) return 'write'
  if (/\b(my orders?|my recent orders|order status|where is my|my cart|in my cart)\b/.test(text)) {
    return 'account'
  }
  return 'public'
}

/** A size or a yes keeps a purchase going. The model never sees those turns without the cart tools. */
export function threadKind(message: string, history: { message?: string }[] = []): AskKind {
  const current = askKind(message)
  if (current !== 'public') return current
  const buying = history.some((turn) => WRITE.test(String(turn.message || '').toLowerCase()))
  if (buying && FOLLOW_UP.test(message.trim())) return 'write'
  return 'public'
}
