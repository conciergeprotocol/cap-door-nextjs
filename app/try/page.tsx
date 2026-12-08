'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

type Message = {
  role: 'user' | 'assistant'
  content: string
  raw?: unknown
  time?: number
}

type CompareResult = {
  cap: {
    reply: string
    toolCalls: string[]
    steps: number
    tokens: { input: number; output: number; total: number }
    timeMs: number
  }
  fetch: {
    reply: string
    toolCalls: string[]
    steps: number
    tokens: { input: number; output: number; total: number }
    timeMs: number
  }
  message: string
}

const demoQuestions = [
  { label: 'Search products', message: 'Trail shoe in size 10, in stock, under $150', pillar: 'ask' },
  { label: 'Check shipping', message: 'What is your shipping policy?', pillar: 'ask' },
  { label: 'Returns policy', message: 'How do I return an item?', pillar: 'ask' },
]

export default function TryPage() {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [agentTxt, setAgentTxt] = useState('')
  const [showRaw, setShowRaw] = useState(false)
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [comparing, setComparing] = useState(false)
  const [activeTab, setActiveTab] = useState<'chat' | 'compare'>('chat')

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

      let data = await res.json()
      
      if (data.status === 'working' && data.id) {
        while (data.status === 'working') {
          await new Promise(r => setTimeout(r, 1000))
          const pollRes = await fetch(`/cap/v1/messages/${data.id}`, {
            headers: {
              'CAP-Version': '1.0',
              'CAP-From': 'agent:try-page-demo',
            },
          })
          data = await pollRes.json()
        }
      }
      
      const assistantMessage: Message = {
        role: 'assistant',
        content: data.reply || data.error?.message || 'No response',
        raw: data,
        time: Date.now() - startTime,
      }
      setMessages(prev => [...prev, assistantMessage])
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

  const runComparison = async (message: string) => {
    if (!message.trim() || comparing) return
    
    setComparing(true)
    setCompareResult(null)
    setInput('')
    
    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      })
      
      const data = await res.json()
      if (data.error) {
        throw new Error(data.error)
      }
      setCompareResult(data)
    } catch (err) {
      console.error('Comparison failed:', err)
      alert(`Comparison failed: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setComparing(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (activeTab === 'compare') {
      runComparison(input)
    } else {
      sendMessage(input)
    }
  }

  return (
    <div className="py-8">
      <div className="container">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">Try the CAP Door</h1>
            <p className="text-muted">
              Send questions to Harbor Goods through the Concierge Agent Protocol
            </p>
          </div>

          {/* Tab switcher */}
          <div className="flex justify-center gap-2 mb-6">
            <button
              onClick={() => setActiveTab('chat')}
              className={`btn ${activeTab === 'chat' ? 'btn-primary' : 'btn-secondary'}`}
            >
              Chat with CAP
            </button>
            <button
              onClick={() => setActiveTab('compare')}
              className={`btn ${activeTab === 'compare' ? 'btn-primary' : 'btn-secondary'}`}
            >
              Compare CAP vs Fetch
            </button>
          </div>

          {activeTab === 'chat' ? (
            <div className="grid grid-2 gap-8">
              {/* Chat panel */}
              <div className="card">
                <h2 className="font-semibold mb-4">Ask the Concierge</h2>
                
                <div className="mb-4">
                  <div className="text-sm text-muted mb-2">Try these questions:</div>
                  <div className="flex flex-wrap gap-2">
                    {demoQuestions.map((q, i) => (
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
                              <div className="text-xs opacity-60 mt-1">{(msg.time / 1000).toFixed(1)}s</div>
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
                <div className="card">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold">agent.txt</h3>
                    <Link href="/agent.txt" className="text-xs text-muted hover:text-foreground">View raw</Link>
                  </div>
                  <pre className="text-xs bg-gray-100 dark:bg-gray-800 p-3 rounded overflow-x-auto">
                    {agentTxt || 'Loading...'}
                  </pre>
                </div>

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

                <div className="card bg-gray-50 dark:bg-gray-800/50">
                  <h3 className="font-semibold mb-2">Demo Accounts</h3>
                  <p className="text-sm text-muted mb-3">
                    Sign in through the OAuth flow to test account features:
                  </p>
                  <div className="space-y-2 text-sm font-mono">
                    <div>alex / alex</div>
                    <div>jordan / jordan</div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Compare panel */
            <div className="space-y-6">
              <div className="card">
                <h2 className="font-semibold mb-4">Compare: CAP vs Fetching Pages</h2>
                <p className="text-sm text-muted mb-4">
                  See the same question answered two ways: via CAP tools (structured data) vs by fetching and reading HTML pages.
                  This is a live demo measurement, not the benchmark.
                </p>
                
                <div className="mb-4">
                  <div className="text-sm text-muted mb-2">Try these comparisons:</div>
                  <div className="flex flex-wrap gap-2">
                    {demoQuestions.map((q, i) => (
                      <button
                        key={i}
                        onClick={() => runComparison(q.message)}
                        className="text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                        disabled={comparing}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder="Enter a question to compare..."
                    className="flex-1"
                    disabled={comparing}
                  />
                  <button type="submit" className="btn btn-primary" disabled={comparing}>
                    {comparing ? 'Running...' : 'Compare'}
                  </button>
                </form>
              </div>

              {compareResult && (
                <div className="grid grid-2 gap-6">
                  {/* CAP Result */}
                  <div className="card border-gold">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-gold">Via CAP Door</h3>
                      <span className="badge badge-gold">Structured Tools</span>
                    </div>
                    
                    <div className="grid grid-3 gap-4 mb-4 text-center">
                      <div>
                        <div className="text-2xl font-bold">{compareResult.cap.steps}</div>
                        <div className="text-xs text-muted">Tool Calls</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold">{compareResult.cap.tokens.total}</div>
                        <div className="text-xs text-muted">Tokens</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold">{(compareResult.cap.timeMs / 1000).toFixed(1)}s</div>
                        <div className="text-xs text-muted">Time</div>
                      </div>
                    </div>

                    <div className="mb-4">
                      <div className="text-sm font-medium mb-2">Tool Calls:</div>
                      <div className="text-xs font-mono bg-gray-100 dark:bg-gray-800 p-2 rounded max-h-24 overflow-y-auto">
                        {compareResult.cap.toolCalls.length === 0 ? (
                          <span className="text-muted">No tools called</span>
                        ) : (
                          compareResult.cap.toolCalls.map((call, i) => <div key={i}>{call}</div>)
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-sm font-medium mb-2">Response:</div>
                      <div className="text-sm bg-gray-50 dark:bg-gray-800/50 p-3 rounded max-h-48 overflow-y-auto" style={{ whiteSpace: 'pre-wrap' }}>
                        {compareResult.cap.reply}
                      </div>
                    </div>
                  </div>

                  {/* Fetch Result */}
                  <div className="card">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold">Via Page Fetching</h3>
                      <span className="badge">HTML Scraping</span>
                    </div>
                    
                    <div className="grid grid-3 gap-4 mb-4 text-center">
                      <div>
                        <div className="text-2xl font-bold">{compareResult.fetch.steps}</div>
                        <div className="text-xs text-muted">Page Fetches</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold">{compareResult.fetch.tokens.total}</div>
                        <div className="text-xs text-muted">Tokens</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold">{(compareResult.fetch.timeMs / 1000).toFixed(1)}s</div>
                        <div className="text-xs text-muted">Time</div>
                      </div>
                    </div>

                    <div className="mb-4">
                      <div className="text-sm font-medium mb-2">Pages Fetched:</div>
                      <div className="text-xs font-mono bg-gray-100 dark:bg-gray-800 p-2 rounded max-h-24 overflow-y-auto">
                        {compareResult.fetch.toolCalls.length === 0 ? (
                          <span className="text-muted">No pages fetched</span>
                        ) : (
                          compareResult.fetch.toolCalls.map((call, i) => <div key={i}>{call}</div>)
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-sm font-medium mb-2">Response:</div>
                      <div className="text-sm bg-gray-50 dark:bg-gray-800/50 p-3 rounded max-h-48 overflow-y-auto" style={{ whiteSpace: 'pre-wrap' }}>
                        {compareResult.fetch.reply}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {compareResult && (
                <div className="card bg-gray-50 dark:bg-gray-800/50">
                  <h3 className="font-semibold mb-2">Comparison Summary</h3>
                  <div className="grid grid-3 gap-4 text-center">
                    <div>
                      <div className="text-lg font-bold">
                        {compareResult.cap.tokens.total < compareResult.fetch.tokens.total ? (
                          <span className="text-green-600">
                            {Math.round((1 - compareResult.cap.tokens.total / compareResult.fetch.tokens.total) * 100)}% fewer
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {Math.round((compareResult.cap.tokens.total / compareResult.fetch.tokens.total - 1) * 100)}% more
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted">Tokens (CAP vs Fetch)</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold">
                        {compareResult.cap.steps < compareResult.fetch.steps ? (
                          <span className="text-green-600">
                            {Math.round((1 - compareResult.cap.steps / compareResult.fetch.steps) * 100)}% fewer
                          </span>
                        ) : compareResult.cap.steps === compareResult.fetch.steps ? (
                          <span>Same</span>
                        ) : (
                          <span className="text-red-600">
                            {Math.round((compareResult.cap.steps / compareResult.fetch.steps - 1) * 100)}% more
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted">Steps (CAP vs Fetch)</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold">
                        {compareResult.cap.timeMs < compareResult.fetch.timeMs ? (
                          <span className="text-green-600">
                            {Math.round((1 - compareResult.cap.timeMs / compareResult.fetch.timeMs) * 100)}% faster
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {Math.round((compareResult.cap.timeMs / compareResult.fetch.timeMs - 1) * 100)}% slower
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted">Time (CAP vs Fetch)</div>
                    </div>
                  </div>
                  <p className="text-xs text-muted text-center mt-4">
                    Live demo measurement. Benchmark: 50 tasks run three times on one synthetic store.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="mt-8 text-center text-sm text-muted">
            <p>
              Benchmark reference: 78% lower cost than fetching, 85% lower than browsing, 74% fewer steps.
              <br />
              50 tasks run three times on one synthetic store. This page measures live requests, not the benchmark.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
