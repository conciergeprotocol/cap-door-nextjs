'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Markdown } from '@/components/Markdown'
import { CardList, type CapCard } from '@/components/ProductCard'

type Message = {
  role: 'user' | 'assistant'
  content: string
  items?: CapCard[]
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
    error?: string
  }
  fetch: {
    reply: string
    toolCalls: string[]
    steps: number
    tokens: { input: number; output: number; total: number }
    timeMs: number
    error?: string
  }
  message: string
  error?: string
}

const demoQuestions = [
  { label: 'Search products', message: 'Show me trail running shoes under $150' },
  { label: 'Shipping policy', message: 'What is your shipping policy?' },
  { label: 'Returns', message: 'How do I return an item?' },
]

export default function TryPage() {
  const searchParams = useSearchParams()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [agentTxt, setAgentTxt] = useState('')
  const [showRaw, setShowRaw] = useState(false)
  const lastAssistantRef = useRef<HTMLDivElement>(null)
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [compareError, setCompareError] = useState<string | null>(null)
  const [comparing, setComparing] = useState(false)
  const [activeTab, setActiveTab] = useState<'chat' | 'compare'>('chat')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const compareTextareaRef = useRef<HTMLTextAreaElement>(null)
  const chatInputRef = useRef<HTMLDivElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const hasAutoSubmitted = useRef(false)

  useEffect(() => {
    fetch('/agent.txt')
      .then(res => res.text())
      .then(setAgentTxt)
      .catch(console.error)
  }, [])

  // Auto-resize textarea
  const adjustTextareaHeight = useCallback((textarea: HTMLTextAreaElement | null) => {
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`
  }, [])

  useEffect(() => {
    adjustTextareaHeight(textareaRef.current)
  }, [input, adjustTextareaHeight])

  // Scroll to the start of the newest assistant message
  useEffect(() => {
    if (messages.length > 0 && messages[messages.length - 1].role === 'assistant') {
      setTimeout(() => {
        lastAssistantRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 100)
    }
  }, [messages])

  // Auto-submit on ?q= parameter
  useEffect(() => {
    const q = searchParams.get('q')
    if (q && !hasAutoSubmitted.current && !loading && messages.length === 0) {
      hasAutoSubmitted.current = true
      setInput(q)
      // Use setTimeout to ensure state is set before submitting
      setTimeout(() => {
        sendMessage(q)
        // Scroll to show input and answer area
        setTimeout(() => {
          chatInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 200)
      }, 100)
    }
  }, [searchParams, loading, messages.length])

  const stopRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setLoading(false)
    setComparing(false)
  }, [])

  const sendMessage = async (message: string) => {
    if (!message.trim() || loading) return

    const userMessage: Message = { role: 'user', content: message }
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    abortControllerRef.current = new AbortController()
    const signal = abortControllerRef.current.signal

    const startTime = Date.now()

    try {
      const res = await fetch('/cap/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CAP-Version': '1.0',
          'CAP-From': 'agent:try-page-demo',
        },
        body: JSON.stringify({ message, accept: ['items'] }),
        signal,
      })

      let data = await res.json()
      
      if (data.status === 'working' && data.id) {
        while (data.status === 'working') {
          if (signal.aborted) throw new Error('Stopped')
          await new Promise(r => setTimeout(r, 1000))
          const pollRes = await fetch(`/cap/v1/messages/${data.id}?accept=items`, {
            headers: {
              'CAP-Version': '1.0',
              'CAP-From': 'agent:try-page-demo',
            },
            signal,
          })
          data = await pollRes.json()
        }
      }
      
      const assistantMessage: Message = {
        role: 'assistant',
        content: data.reply || data.error?.message || 'No response',
        items: data.items as CapCard[] | undefined,
        raw: data,
        time: Date.now() - startTime,
      }
      setMessages(prev => [...prev, assistantMessage])
    } catch (err) {
      if ((err as Error).name === 'AbortError' || (err as Error).message === 'Stopped') {
        const stoppedMessage: Message = {
          role: 'assistant',
          content: 'Stopped',
          time: Date.now() - startTime,
        }
        setMessages(prev => [...prev, stoppedMessage])
      } else {
        const errorMessage: Message = {
          role: 'assistant',
          content: `Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        }
        setMessages(prev => [...prev, errorMessage])
      }
    } finally {
      setLoading(false)
      abortControllerRef.current = null
    }
  }

  const runComparison = async (message: string) => {
    if (!message.trim() || comparing) return
    
    setComparing(true)
    setCompareResult(null)
    setCompareError(null)
    setInput('')
    
    abortControllerRef.current = new AbortController()
    const signal = abortControllerRef.current.signal
    
    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
        signal,
      })
      
      // Handle non-JSON responses gracefully
      const contentType = res.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        const text = await res.text()
        throw new Error(text.includes('timeout') || text.includes('FUNCTION_INVOCATION_TIMEOUT') 
          ? 'Request timed out. The comparison takes a while - try again or use a simpler question.'
          : `Server error: ${text.slice(0, 100)}`)
      }
      
      const data = await res.json()
      if (data.error && !data.cap && !data.fetch) {
        setCompareError(data.error)
      } else {
        setCompareResult(data)
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setCompareError('Stopped')
      } else {
        setCompareError(err instanceof Error ? err.message : 'Comparison failed')
      }
    } finally {
      setComparing(false)
      abortControllerRef.current = null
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  return (
    <div className="try-page">
      <div className="container">
        <div className="try-header">
          <h1>Try the CAP Door</h1>
          <p>Send questions to Harbor Goods through the Concierge Agent Protocol</p>
        </div>

        <div className="tab-switcher">
          <button
            onClick={() => setActiveTab('chat')}
            className={`tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
          >
            Chat with CAP
          </button>
          <button
            onClick={() => setActiveTab('compare')}
            className={`tab-btn ${activeTab === 'compare' ? 'active' : ''}`}
          >
            Compare CAP vs Fetch
          </button>
        </div>

        {activeTab === 'chat' ? (
          <div className="chat-layout">
            <div className="chat-main">
              <div className="card chat-card">
                <h2>Ask the Concierge</h2>
                
                <div className="chat-messages">
                  {messages.length === 0 ? (
                    <div className="chat-empty">
                      Ask a question to get started
                    </div>
                  ) : (
                    <div className="messages-list">
                      {messages.map((msg, i) => {
                        const isLastAssistant = msg.role === 'assistant' && i === messages.length - 1
                        return (
                          <div 
                            key={i} 
                            className={`message ${msg.role}`}
                            ref={isLastAssistant ? lastAssistantRef : undefined}
                          >
                            <div className="message-bubble">
                              {msg.role === 'assistant' ? (
                                <>
                                  <Markdown content={msg.content} className="message-content" />
                                  {msg.items && msg.items.length > 0 && (
                                    <CardList cards={msg.items} />
                                  )}
                                </>
                              ) : (
                                <div className="message-content">{msg.content}</div>
                              )}
                              {msg.time && (
                                <div className="message-time">{(msg.time / 1000).toFixed(1)}s</div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                      {loading && (
                        <div className="message assistant">
                          <div className="message-bubble">
                            <div className="typing-indicator">
                              <span></span><span></span><span></span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="chat-input-area" ref={chatInputRef}>
                  <div className="chip-section">
                    <div className="chips">
                      {demoQuestions.map((q, i) => (
                        <button
                          key={i}
                          onClick={() => sendMessage(q.message)}
                          className="chip"
                          disabled={loading}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleSubmit} className="modern-input-form">
                    <div className="modern-input-container">
                      <textarea
                        ref={textareaRef}
                        value={input}
                        onChange={e => {
                          setInput(e.target.value)
                          adjustTextareaHeight(e.target)
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask about products, policies..."
                        disabled={loading}
                        rows={1}
                      />
                      <button 
                        type={loading ? 'button' : 'submit'} 
                        className={`send-btn ${loading ? 'stop' : ''}`}
                        onClick={loading ? stopRequest : undefined}
                        aria-label={loading ? 'Stop' : 'Send'}
                      >
                        {loading ? (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                            <rect x="3" y="3" width="10" height="10" rx="1" />
                          </svg>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M8 12V4M8 4L4 8M8 4L12 8" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <div className="input-helper">
                      Press Enter to send, Shift+Enter for new line
                    </div>
                  </form>
                </div>
              </div>
            </div>

            <aside className="chat-sidebar">
              <div className="card">
                <div className="card-header">
                  <h3>agent.txt</h3>
                  <Link href="/agent.txt" className="link-muted">View raw</Link>
                </div>
                <pre className="agent-txt-preview">{agentTxt || 'Loading...'}</pre>
              </div>

              <div className="card">
                <h3>The Three Pillars</h3>
                <div className="pillars-list">
                  <div className="pillar">
                    <span className="pillar-num">01</span>
                    <div>
                      <strong>Ask</strong>
                      <p>Public questions about products and policies</p>
                    </div>
                  </div>
                  <div className="pillar">
                    <span className="pillar-num">02</span>
                    <div>
                      <strong>Sign In</strong>
                      <p>OAuth login for order history and cart</p>
                    </div>
                  </div>
                  <div className="pillar">
                    <span className="pillar-num">03</span>
                    <div>
                      <strong>Act</strong>
                      <p>Add to cart, place orders (with confirmation)</p>
                    </div>
                  </div>
                </div>
              </div>

              {messages.length > 0 && (
                <div className="card">
                  <div className="card-header">
                    <h3>Last Response</h3>
                    <button onClick={() => setShowRaw(!showRaw)} className="link-muted">
                      {showRaw ? 'Hide' : 'Show'} JSON
                    </button>
                  </div>
                  {showRaw && messages.filter(m => m.role === 'assistant').slice(-1).map((msg, i) => (
                    <pre key={i} className="json-preview">
                      {JSON.stringify(msg.raw, null, 2)}
                    </pre>
                  ))}
                </div>
              )}

              <div className="card card-muted">
                <h3>Demo Accounts</h3>
                <p>Sign in through the OAuth flow to test account features:</p>
                <div className="demo-accounts">
                  <code>alex / alex</code>
                  <code>jordan / jordan</code>
                </div>
              </div>
            </aside>
          </div>
        ) : (
          <div className="compare-layout">
            <div className="card compare-intro">
              <h2>Compare: CAP vs Agent Fetching HTML Pages</h2>
              <p>
                See the same question answered two ways: via CAP tools (structured database queries) 
                vs by an agent fetching and parsing HTML pages. Both use real AI model calls with actual token usage.
              </p>
              
              <div className="compare-input-area">
                <div className="chip-section">
                  <div className="chips">
                    {demoQuestions.map((q, i) => (
                      <button
                        key={i}
                        onClick={() => runComparison(q.message)}
                        className="chip"
                        disabled={comparing}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="modern-input-form">
                  <div className="modern-input-container">
                    <textarea
                      ref={compareTextareaRef}
                      value={input}
                      onChange={e => {
                        setInput(e.target.value)
                        adjustTextareaHeight(e.target)
                      }}
                      onKeyDown={handleKeyDown}
                      placeholder="Enter a question to compare..."
                      disabled={comparing}
                      rows={1}
                    />
                    <button 
                      type={comparing ? 'button' : 'submit'} 
                      className={`send-btn ${comparing ? 'stop' : ''}`}
                      onClick={comparing ? stopRequest : undefined}
                      aria-label={comparing ? 'Stop' : 'Compare'}
                    >
                      {comparing ? (
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                          <rect x="3" y="3" width="10" height="10" rx="1" />
                        </svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 12V4M8 4L4 8M8 4L12 8" />
                        </svg>
                      )}
                    </button>
                  </div>
                  <div className="input-helper">
                    Press Enter to compare, Shift+Enter for new line
                  </div>
                </form>
              </div>
            </div>

            {comparing && (
              <div className="compare-loading">
                <div className="loading-spinner"></div>
                <p>Running both approaches with the AI model...</p>
              </div>
            )}

            {compareError && (
              <div className="card compare-error">
                <h3>Comparison {compareError === 'Stopped' ? 'Stopped' : 'Failed'}</h3>
                <p>{compareError}</p>
                {compareError !== 'Stopped' && (
                  <p className="error-hint">
                    The comparison requires AI Gateway authentication. On Vercel, this uses OIDC automatically. 
                    For local development, set <code>AI_GATEWAY_API_KEY</code>.
                  </p>
                )}
              </div>
            )}

            {compareResult && (
              <>
                <div className="compare-results">
                  <div className="card compare-card cap-result">
                    <div className="compare-card-header">
                      <h3>Via CAP Door</h3>
                      <span className="badge badge-gold">Structured Tools</span>
                    </div>
                    
                    {compareResult.cap.error ? (
                      <div className="compare-error-state">
                        <span className="error-icon">⚠</span>
                        <span>{compareResult.cap.error}</span>
                      </div>
                    ) : (
                      <>
                        <div className="compare-metrics">
                          <div className="metric">
                            <span className="metric-value">{compareResult.cap.steps}</span>
                            <span className="metric-label">Tool Calls</span>
                          </div>
                          <div className="metric">
                            <span className="metric-value">{compareResult.cap.tokens.total}</span>
                            <span className="metric-label">Tokens</span>
                          </div>
                          <div className="metric">
                            <span className="metric-value">{(compareResult.cap.timeMs / 1000).toFixed(1)}s</span>
                            <span className="metric-label">Time</span>
                          </div>
                        </div>

                        <div className="compare-detail">
                          <h4>Tool Calls:</h4>
                          <div className="code-block">
                            {compareResult.cap.toolCalls.length === 0 ? (
                              <span className="text-muted">No tools called</span>
                            ) : (
                              compareResult.cap.toolCalls.map((call, i) => <div key={i}>{call}</div>)
                            )}
                          </div>
                        </div>

                        <div className="compare-detail">
                          <h4>Response:</h4>
                          <div className="response-block">
                            <Markdown content={compareResult.cap.reply} />
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="card compare-card fetch-result">
                    <div className="compare-card-header">
                      <h3>Agent Fetching HTML Pages</h3>
                      <span className="badge">Web Scraping</span>
                    </div>
                    
                    {compareResult.fetch.error ? (
                      <div className="compare-error-state">
                        <span className="error-icon">⚠</span>
                        <span>{compareResult.fetch.error}</span>
                      </div>
                    ) : (
                      <>
                        <div className="compare-metrics">
                          <div className="metric">
                            <span className="metric-value">{compareResult.fetch.steps}</span>
                            <span className="metric-label">Page Fetches</span>
                          </div>
                          <div className="metric">
                            <span className="metric-value">{compareResult.fetch.tokens.total}</span>
                            <span className="metric-label">Tokens</span>
                          </div>
                          <div className="metric">
                            <span className="metric-value">{(compareResult.fetch.timeMs / 1000).toFixed(1)}s</span>
                            <span className="metric-label">Time</span>
                          </div>
                        </div>

                        <div className="compare-detail">
                          <h4>Pages Fetched:</h4>
                          <div className="code-block">
                            {compareResult.fetch.toolCalls.length === 0 ? (
                              <span className="text-muted">No pages fetched</span>
                            ) : (
                              compareResult.fetch.toolCalls.map((call, i) => <div key={i}>{call}</div>)
                            )}
                          </div>
                        </div>

                        <div className="compare-detail">
                          <h4>Response:</h4>
                          <div className="response-block">
                            <Markdown content={compareResult.fetch.reply} />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {!compareResult.cap.error && !compareResult.fetch.error && (
                  <div className="card compare-summary">
                    <h3>Comparison Summary</h3>
                    <div className="summary-metrics">
                      <div className="summary-metric">
                        <span className={`summary-value ${compareResult.cap.tokens.total <= compareResult.fetch.tokens.total ? 'positive' : 'negative'}`}>
                          {compareResult.fetch.tokens.total > 0 
                            ? compareResult.cap.tokens.total < compareResult.fetch.tokens.total
                              ? `${Math.round((1 - compareResult.cap.tokens.total / compareResult.fetch.tokens.total) * 100)}% fewer`
                              : `${Math.round((compareResult.cap.tokens.total / compareResult.fetch.tokens.total - 1) * 100)}% more`
                            : 'N/A'}
                        </span>
                        <span className="summary-label">Tokens (CAP vs Fetch)</span>
                      </div>
                      <div className="summary-metric">
                        <span className={`summary-value ${compareResult.cap.steps <= compareResult.fetch.steps ? 'positive' : 'negative'}`}>
                          {compareResult.fetch.steps > 0
                            ? compareResult.cap.steps < compareResult.fetch.steps
                              ? `${Math.round((1 - compareResult.cap.steps / compareResult.fetch.steps) * 100)}% fewer`
                              : compareResult.cap.steps === compareResult.fetch.steps
                                ? 'Same'
                                : `${Math.round((compareResult.cap.steps / compareResult.fetch.steps - 1) * 100)}% more`
                            : 'N/A'}
                        </span>
                        <span className="summary-label">Steps (CAP vs Fetch)</span>
                      </div>
                      <div className="summary-metric">
                        <span className={`summary-value ${compareResult.cap.timeMs <= compareResult.fetch.timeMs ? 'positive' : 'negative'}`}>
                          {compareResult.fetch.timeMs > 0
                            ? compareResult.cap.timeMs < compareResult.fetch.timeMs
                              ? `${Math.round((1 - compareResult.cap.timeMs / compareResult.fetch.timeMs) * 100)}% faster`
                              : `${Math.round((compareResult.cap.timeMs / compareResult.fetch.timeMs - 1) * 100)}% slower`
                            : 'N/A'}
                        </span>
                        <span className="summary-label">Time (CAP vs Fetch)</span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {!comparing && !compareResult && !compareError && (
              <div className="compare-empty">
                <p>Enter a question above to see how CAP compares to web scraping</p>
              </div>
            )}
          </div>
        )}

        <footer className="try-footer">
          <p>
            Benchmark reference: 78% lower cost than fetching, 85% lower than browsing, 74% fewer steps.
            <br />
            <span className="text-muted">50 tasks run three times on one synthetic store. This page measures live requests.</span>
          </p>
        </footer>
      </div>
    </div>
  )
}
