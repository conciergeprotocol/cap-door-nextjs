'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

type Message = {
  role: 'user' | 'assistant'
  content: string
  raw?: unknown
  tokens?: { input?: number; output?: number }
  time?: number
}

type DemoQuestion = {
  label: string
  message: string
  pillar: 'ask' | 'signin' | 'act'
  requiresAuth?: boolean
}

const demoQuestions: DemoQuestion[] = [
  { label: 'Search products', message: 'Trail shoe in size 10, in stock, under $150', pillar: 'ask' },
  { label: 'Check shipping', message: 'What is your shipping policy?', pillar: 'ask' },
  { label: 'Returns policy', message: 'How do I return an item?', pillar: 'ask' },
  { label: 'View my orders', message: 'Where is my order?', pillar: 'signin', requiresAuth: true },
  { label: 'View cart', message: 'What\'s in my cart?', pillar: 'signin', requiresAuth: true },
  { label: 'Add to cart', message: 'Add the Trail Runner Pro in size 10 to my cart', pillar: 'act', requiresAuth: true },
]

export default function TryPage() {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [agentTxt, setAgentTxt] = useState('')
  const [showRaw, setShowRaw] = useState(false)

  useEffect(() => {
    fetch('/agent.txt')
      .then(res => res.text())
      .then(setAgentTxt)
      .catch(console.error)
  }, [])

  const sendMessage = async (message: string) => {
    if (!message.trim() || loading) return

    const userMessage: Message = { role: 'user', content: message }
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    const startTime = Date.now()

    try {
      const res = await fetch('/cap/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CAP-Version': '1.0',
          'CAP-From': 'agent:try-page-demo',
        },
        body: JSON.stringify({ message }),
      })

      const data = await res.json()
      const endTime = Date.now()

      if (data.status === 'working' && data.id) {
        let result = data
        while (result.status === 'working') {
          await new Promise(r => setTimeout(r, 1000))
          const pollRes = await fetch(`/cap/v1/messages/${result.id}`, {
            headers: {
              'CAP-Version': '1.0',
              'CAP-From': 'agent:try-page-demo',
            },
          })
          result = await pollRes.json()
        }
        
        const assistantMessage: Message = {
          role: 'assistant',
          content: result.reply || result.error?.message || 'No response',
          raw: result,
          time: Date.now() - startTime,
        }
        setMessages(prev => [...prev, assistantMessage])
      } else {
        const assistantMessage: Message = {
          role: 'assistant',
          content: data.reply || data.error?.message || 'No response',
          raw: data,
          time: endTime - startTime,
        }
        setMessages(prev => [...prev, assistantMessage])
      }
    } catch (err) {
      const errorMessage: Message = {
        role: 'assistant',
        content: `Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendMessage(input)
  }

  return (
    <div className="py-8">
      <div className="container">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">Try the CAP Door</h1>
            <p className="text-muted">
              Send questions to Harbor Goods through the Concierge Agent Protocol
            </p>
          </div>

          <div className="grid grid-2 gap-8">
            {/* Chat panel */}
            <div className="card">
              <h2 className="font-semibold mb-4">Ask the Concierge</h2>
              
              {/* Demo questions */}
              <div className="mb-4">
                <div className="text-sm text-muted mb-2">Try these questions:</div>
                <div className="flex flex-wrap gap-2">
                  {demoQuestions.filter(q => !q.requiresAuth).map((q, i) => (
                    <button
                      key={i}
                      onClick={() => sendMessage(q.message)}
                      className="text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                      disabled={loading}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Messages */}
              <div className="border rounded-lg h-80 overflow-y-auto mb-4 p-4 bg-gray-50 dark:bg-gray-800/50">
                {messages.length === 0 ? (
                  <div className="text-center text-muted text-sm h-full flex items-center justify-center">
                    Ask a question to get started
                  </div>
                ) : (
                  <div className="space-y-4">
                    {messages.map((msg, i) => (
                      <div key={i} className={`${msg.role === 'user' ? 'text-right' : ''}`}>
                        <div
                          className={`inline-block max-w-[85%] rounded-lg px-4 py-2 text-sm ${
                            msg.role === 'user'
                              ? 'bg-navy text-white'
                              : 'bg-white dark:bg-gray-700 border'
                          }`}
                        >
                          <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                          {msg.time && (
                            <div className="text-xs opacity-60 mt-1">
                              {(msg.time / 1000).toFixed(1)}s
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loading && (
                      <div className="inline-block rounded-lg px-4 py-2 bg-white dark:bg-gray-700 border">
                        <div className="flex gap-1">
                          <span className="animate-bounce">●</span>
                          <span className="animate-bounce" style={{ animationDelay: '0.1s' }}>●</span>
                          <span className="animate-bounce" style={{ animationDelay: '0.2s' }}>●</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Input */}
              <form onSubmit={handleSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Ask about products, policies..."
                  className="flex-1"
                  disabled={loading}
                />
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  Send
                </button>
              </form>
            </div>

            {/* Info panel */}
            <div className="space-y-6">
              {/* agent.txt */}
              <div className="card">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">agent.txt</h3>
                  <Link href="/agent.txt" className="text-xs text-muted hover:text-foreground">
                    View raw
                  </Link>
                </div>
                <pre className="text-xs bg-gray-100 dark:bg-gray-800 p-3 rounded overflow-x-auto">
                  {agentTxt || 'Loading...'}
                </pre>
              </div>

              {/* Three pillars */}
              <div className="card">
                <h3 className="font-semibold mb-3">The Three Pillars</h3>
                <div className="space-y-3 text-sm">
                  <div className="flex gap-3">
                    <span className="text-gold font-mono">01</span>
                    <div>
                      <div className="font-medium">Ask</div>
                      <div className="text-muted">Public questions about products and policies</div>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <span className="text-gold font-mono">02</span>
                    <div>
                      <div className="font-medium">Sign In</div>
                      <div className="text-muted">OAuth login for order history and cart</div>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <span className="text-gold font-mono">03</span>
                    <div>
                      <div className="font-medium">Act</div>
                      <div className="text-muted">Add to cart, place orders (with confirmation)</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Raw response toggle */}
              {messages.length > 0 && (
                <div className="card">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold">Last Response</h3>
                    <button
                      onClick={() => setShowRaw(!showRaw)}
                      className="text-xs text-muted hover:text-foreground"
                    >
                      {showRaw ? 'Hide' : 'Show'} raw JSON
                    </button>
                  </div>
                  {showRaw && messages.filter(m => m.role === 'assistant').slice(-1).map((msg, i) => (
                    <pre key={i} className="text-xs bg-gray-100 dark:bg-gray-800 p-3 rounded overflow-x-auto max-h-48">
                      {JSON.stringify(msg.raw, null, 2)}
                    </pre>
                  ))}
                </div>
              )}

              {/* Demo accounts */}
              <div className="card bg-gray-50 dark:bg-gray-800/50">
                <h3 className="font-semibold mb-2">Demo Accounts</h3>
                <p className="text-sm text-muted mb-3">
                  Sign in through the OAuth flow to test account features:
                </p>
                <div className="space-y-2 text-sm font-mono">
                  <div>alex@example.com / alex</div>
                  <div>jordan@example.com / jordan</div>
                </div>
              </div>
            </div>
          </div>

          {/* Benchmark note */}
          <div className="mt-12 text-center">
            <p className="text-sm text-muted">
              CAP benchmark: 50 tasks run three times on one synthetic store showed 78% lower cost than fetching, 
              85% lower than browsing. This demo measures live requests, not the benchmark.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
