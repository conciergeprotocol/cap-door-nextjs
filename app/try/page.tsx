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
  confirm?: {
    authorization_details: { type: string; [key: string]: unknown }
    id: string
    summary?: string
  }
  confirmDone?: boolean
  loginRequired?: boolean
  writeRequired?: boolean
}

type AuthState = {
  token: string
  customerId: string
  scope?: string
} | null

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

const accountQuestions = [
  { label: 'My orders', message: 'Show me my recent orders' },
  { label: 'View cart', message: 'What\'s in my cart?' },
  { label: 'Add to cart', message: 'Add the Trail Runner Pro in size 10 to my cart' },
]

const AGENT_ID = 'test-agent'

function getStorageKey(): string {
  return `cap_auth_${AGENT_ID}`
}

function saveAuth(auth: AuthState): void {
  if (auth) {
    sessionStorage.setItem(getStorageKey(), JSON.stringify(auth))
  } else {
    sessionStorage.removeItem(getStorageKey())
  }
}

function loadAuth(): AuthState {
  try {
    const stored = sessionStorage.getItem(getStorageKey())
    if (stored) {
      return JSON.parse(stored)
    }
  } catch {
    // Ignore
  }
  return null
}

export default function TryPage() {
  const searchParams = useSearchParams()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [agentTxt, setAgentTxt] = useState('')
  const [showRaw, setShowRaw] = useState(false)
  const lastAssistantRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null)
  const [compareError, setCompareError] = useState<string | null>(null)
  const [comparing, setComparing] = useState(false)
  const [activeTab, setActiveTab] = useState<'chat' | 'compare'>('chat')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const compareTextareaRef = useRef<HTMLTextAreaElement>(null)
  const chatInputRef = useRef<HTMLDivElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const hasAutoSubmitted = useRef(false)
  const [auth, setAuth] = useState<AuthState>(null)
  const [loginInProgress, setLoginInProgress] = useState(false)
  const pendingMessageRef = useRef<string | null>(null)

  useEffect(() => {
    fetch('/agent.txt')
      .then(res => res.text())
      .then(setAgentTxt)
      .catch(console.error)
    
    // Load auth state from sessionStorage
    setAuth(loadAuth())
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

  // Scroll to bottom when user sends a message
  const scrollToBottom = useCallback(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
    }
  }, [])

  // Scroll to the start of the newest assistant message when it arrives
  useEffect(() => {
    if (messages.length > 0 && messages[messages.length - 1].role === 'assistant') {
      setTimeout(() => {
        if (lastAssistantRef.current && messagesContainerRef.current) {
          const container = messagesContainerRef.current
          const element = lastAssistantRef.current
          const elementTop = element.offsetTop - container.offsetTop
          container.scrollTo({ top: Math.max(0, elementTop - 16), behavior: 'smooth' })
        }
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

  // OAuth Device Flow login
  const startDeviceLogin = useCallback(async (retryMessage?: string) => {
    setLoginInProgress(true)
    if (retryMessage) {
      pendingMessageRef.current = retryMessage
    }
    
    try {
      // Step 1: Get device code (using form data as per CAP spec)
      // Request 'read write' scope so we can perform actions
      const deviceRes = await fetch('/oauth/device', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'CAP-Version': '1.0',
          'CAP-From': `agent:${AGENT_ID}`,
        },
        body: `client_id=${encodeURIComponent(window.location.origin + '/test-client.json')}&scope=read%20write`,
      })
      
      if (!deviceRes.ok) {
        const errorData = await deviceRes.json().catch(() => ({}))
        throw new Error(errorData.error_description || 'Failed to start login')
      }
      
      const deviceData = await deviceRes.json()
      const { device_code, verification_uri_complete, interval = 5, expires_in = 300 } = deviceData
      
      // Step 2: Open popup for user to approve
      const popup = window.open(
        verification_uri_complete,
        'cap_oauth',
        'width=500,height=600,scrollbars=yes'
      )
      
      // Step 3: Poll for token
      const startTime = Date.now()
      const pollInterval = (interval || 5) * 1000
      const expiresAt = startTime + (expires_in || 300) * 1000
      
      while (Date.now() < expiresAt) {
        await new Promise(r => setTimeout(r, pollInterval))
        
        // Check if popup was closed without completing
        if (popup?.closed) {
          throw new Error('Login window was closed')
        }
        
        const tokenRes = await fetch('/oauth/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'CAP-Version': '1.0',
            'CAP-From': `agent:${AGENT_ID}`,
          },
          body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
            device_code,
            client_id: window.location.origin + '/test-client.json',
          }).toString(),
        })
        
        const tokenData = await tokenRes.json()
        
        if (tokenData.error === 'authorization_pending') {
          continue
        }
        
        if (tokenData.error === 'slow_down') {
          await new Promise(r => setTimeout(r, 5000))
          continue
        }
        
        if (tokenData.error) {
          throw new Error(tokenData.error_description || tokenData.error)
        }
        
        if (tokenData.access_token) {
          popup?.close()
          
          // Fetch user info to get the actual customer ID and name
          let customerId = tokenData.access_token.replace(/^cap_(at_)?/, '')
          try {
            const userInfoRes = await fetch('/api/userinfo', {
              headers: { 'Authorization': `Bearer ${tokenData.access_token}` }
            })
            if (userInfoRes.ok) {
              const userInfo = await userInfoRes.json()
              customerId = userInfo.name || userInfo.sub || customerId
            }
          } catch {
            // Fall back to token-based ID
          }
          
          const newAuth: AuthState = {
            token: tokenData.access_token,
            customerId,
            scope: tokenData.scope || 'read write',
          }
          setAuth(newAuth)
          saveAuth(newAuth)
          
          // Re-send pending message if any
          if (pendingMessageRef.current) {
            const msg = pendingMessageRef.current
            pendingMessageRef.current = null
            setLoginInProgress(false)
            setTimeout(() => sendMessage(msg, newAuth), 100)
            return
          }
          
          setLoginInProgress(false)
          return
        }
      }
      
      popup?.close()
      throw new Error('Login timed out')
    } catch (err) {
      console.error('Login failed:', err)
      const errorMsg: Message = {
        role: 'assistant',
        content: `Login failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      }
      setMessages(prev => [...prev, errorMsg])
    } finally {
      setLoginInProgress(false)
      pendingMessageRef.current = null
    }
  }, [])

  const logout = useCallback(() => {
    setAuth(null)
    saveAuth(null)
  }, [])

  // Handle confirmation (for place_order etc.)
  // Opens confirmation page and polls for status
  const confirmAction = useCallback(async (messageIndex: number, action: 'approve' | 'deny' = 'approve') => {
    const msg = messages[messageIndex]
    if (!msg.confirm || !auth) return
    
    const confirmId = msg.confirm.id
    
    // Open the OAuth confirmation page in a popup (not the API endpoint)
    const confirmPageUrl = `/oauth/confirm?id=${encodeURIComponent(confirmId)}`
    const popup = window.open(
      confirmPageUrl,
      'cap_confirm',
      'width=500,height=600,scrollbars=yes'
    )
    
    setLoading(true)
    const startTime = Date.now()
    const timeout = 300000 // 5 minutes
    const pollInterval = 2000 // 2 seconds
    
    try {
      // Poll the API endpoint for confirmation status
      while (Date.now() - startTime < timeout) {
        await new Promise(r => setTimeout(r, pollInterval))
        
        const statusRes = await fetch(`/cap/v1/confirmations/${encodeURIComponent(confirmId)}`, {
          headers: {
            'Accept': 'application/json',
            'CAP-Version': '1.0',
            'CAP-From': `agent:${AGENT_ID}`,
            'Authorization': `Bearer ${auth.token}`,
          },
        })
        
        if (!statusRes.ok) {
          const text = await statusRes.text()
          throw new Error(`Server returned ${statusRes.status}: ${text.slice(0, 100)}`)
        }
        
        const contentType = statusRes.headers.get('content-type') || ''
        if (!contentType.includes('application/json')) {
          throw new Error('Server returned non-JSON response')
        }
        
        const statusData = await statusRes.json()
        
        if (statusData.status === 'done') {
          popup?.close()
          
          // Update the message to show confirmed state with order number
          setMessages(prev => {
            const updated = [...prev]
            updated[messageIndex] = {
              ...updated[messageIndex],
              confirm: undefined,
              confirmDone: true,
            }
            return updated
          })
          
          // Add result message with order number
          const orderMatch = statusData.result?.message?.match(/Order\s+(ORD-\w+)/i)
          const orderNumber = orderMatch ? orderMatch[1] : null
          const resultMsg: Message = {
            role: 'assistant',
            content: orderNumber 
              ? `Order ${orderNumber} placed successfully!`
              : (statusData.result?.message || 'Action completed successfully!'),
            time: Date.now() - startTime,
          }
          setMessages(prev => [...prev, resultMsg])
          return
        }
        
        if (statusData.status === 'denied' || statusData.status === 'failed') {
          popup?.close()
          
          setMessages(prev => {
            const updated = [...prev]
            updated[messageIndex] = {
              ...updated[messageIndex],
              confirm: undefined,
            }
            return updated
          })
          
          const deniedMsg: Message = {
            role: 'assistant',
            content: statusData.status === 'denied' ? 'Action was denied.' : 'Action failed.',
            time: Date.now() - startTime,
          }
          setMessages(prev => [...prev, deniedMsg])
          return
        }
        
        if (statusData.status === 'expired') {
          popup?.close()
          
          setMessages(prev => {
            const updated = [...prev]
            updated[messageIndex] = {
              ...updated[messageIndex],
              confirm: undefined,
            }
            return updated
          })
          
          const expiredMsg: Message = {
            role: 'assistant',
            content: 'Confirmation expired. Please try again.',
            time: Date.now() - startTime,
          }
          setMessages(prev => [...prev, expiredMsg])
          return
        }
        
        // Check if popup was closed without completing
        if (popup?.closed) {
          const closedMsg: Message = {
            role: 'assistant',
            content: 'Confirmation window was closed. The action is still pending.',
            time: Date.now() - startTime,
          }
          setMessages(prev => [...prev, closedMsg])
          return
        }
      }
      
      popup?.close()
      const timeoutMsg: Message = {
        role: 'assistant',
        content: 'Confirmation timed out.',
        time: Date.now() - startTime,
      }
      setMessages(prev => [...prev, timeoutMsg])
    } catch (err) {
      popup?.close()
      const errorMsg: Message = {
        role: 'assistant',
        content: `Confirmation failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      }
      setMessages(prev => [...prev, errorMsg])
    } finally {
      setLoading(false)
    }
  }, [messages, auth])

  const stopRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setLoading(false)
    setComparing(false)
  }, [])

  const sendMessage = async (message: string, overrideAuth?: AuthState) => {
    if (!message.trim() || loading) return

    const currentAuth = overrideAuth || auth

    const userMessage: Message = { role: 'user', content: message }
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    // Scroll to bottom when sending
    setTimeout(scrollToBottom, 50)

    abortControllerRef.current = new AbortController()
    const signal = abortControllerRef.current.signal

    const startTime = Date.now()

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'CAP-Version': '1.0',
        'CAP-From': `agent:${AGENT_ID}`,
      }
      
      if (currentAuth?.token) {
        headers['Authorization'] = `Bearer ${currentAuth.token}`
        headers['CAP-Scope'] = 'write'
      }

      const res = await fetch('/cap/v1/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify({ message, accept: ['items'] }),
        signal,
      })

      let data = await res.json()
      
      // Handle login_required error
      if (data.error?.code === 'login_required') {
        const loginMessage: Message = {
          role: 'assistant',
          content: data.error.message || 'Sign in to access your account',
          loginRequired: true,
          time: Date.now() - startTime,
        }
        setMessages(prev => [...prev, loginMessage])
        // Store the message to retry after login
        pendingMessageRef.current = message
        setLoading(false)
        abortControllerRef.current = null
        return
      }
      
      // Handle write_required error (need to re-login with write scope)
      if (data.error?.code === 'write_required') {
        const writeMessage: Message = {
          role: 'assistant',
          content: data.error.message || 'This action requires write access. Please sign in again and allow changes.',
          writeRequired: true,
          time: Date.now() - startTime,
        }
        setMessages(prev => [...prev, writeMessage])
        // Store the message to retry after login
        pendingMessageRef.current = message
        setLoading(false)
        abortControllerRef.current = null
        return
      }
      
      if (data.status === 'working' && data.id) {
        while (data.status === 'working') {
          if (signal.aborted) throw new Error('Stopped')
          await new Promise(r => setTimeout(r, 1000))
          const pollRes = await fetch(`/cap/v1/messages/${data.id}?accept=items`, {
            headers: {
              'CAP-Version': '1.0',
              'CAP-From': `agent:${AGENT_ID}`,
              ...(currentAuth?.token && {
                'Authorization': `Bearer ${currentAuth.token}`,
                'CAP-Scope': 'write',
              }),
            },
            signal,
          })
          data = await pollRes.json()
        }
      }
      
      // Check if this is a confirmation response (CAP server returns `confirmation`, mock mode returns `confirm`)
      let confirm: Message['confirm'] = undefined
      const confirmData = data.confirmation || data.confirm
      
      // Try to extract confirmation ID from the reply URL if not in confirmData
      let confirmId = confirmData?.id
      if (!confirmId && data.reply) {
        const urlMatch = data.reply.match(/\/oauth\/confirm\?id=([^\s&]+)/)
        if (urlMatch) {
          confirmId = urlMatch[1]
        }
      }
      
      if (confirmData && confirmData.authorization_details) {
        confirm = {
          authorization_details: confirmData.authorization_details,
          id: confirmId || data.id,
          summary: confirmData.summary,
        }
      }
      
      // Strip confirmation URL from reply if there's a confirmation card
      let replyContent = data.reply || data.error?.message || 'No response'
      if (confirm) {
        // Remove the confirm URL from the reply text since the card covers it
        replyContent = replyContent.replace(/\s*https?:\/\/[^\s]+\/oauth\/confirm\?id=[^\s]*/gi, '').trim()
      }
      
      const assistantMessage: Message = {
        role: 'assistant',
        content: replyContent,
        items: data.items as CapCard[] | undefined,
        raw: data,
        time: Date.now() - startTime,
        confirm,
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
                
                <div className="chat-messages" ref={messagesContainerRef}>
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
                                  {msg.loginRequired && (
                                    <div className="login-card">
                                      <div className="login-card-header">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                          <path d="M7 11V7a5 5 0 0110 0v4"/>
                                        </svg>
                                        <span>Sign in required</span>
                                      </div>
                                      <p>Sign in to access your orders, cart, and account features.</p>
                                      <button 
                                        onClick={() => startDeviceLogin(pendingMessageRef.current || undefined)}
                                        disabled={loginInProgress}
                                        className="btn btn-gold"
                                      >
                                        {loginInProgress ? 'Signing in...' : 'Sign In with CAP'}
                                      </button>
                                      <p className="login-hint">Demo accounts: alex/alex or jordan/jordan</p>
                                    </div>
                                  )}
                                  {msg.writeRequired && (
                                    <div className="login-card write-required">
                                      <div className="login-card-header">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                                        </svg>
                                        <span>Allow changes</span>
                                      </div>
                                      <p>Allow Harbor Goods to act for you. Sign in again to grant write access.</p>
                                      <button 
                                        onClick={() => {
                                          // Log out first to force re-auth with write scope
                                          logout()
                                          setTimeout(() => startDeviceLogin(pendingMessageRef.current || undefined), 100)
                                        }}
                                        disabled={loginInProgress}
                                        className="btn btn-gold"
                                      >
                                        {loginInProgress ? 'Signing in...' : 'Allow Changes'}
                                      </button>
                                      <p className="login-hint">Demo accounts: alex/alex or jordan/jordan</p>
                                    </div>
                                  )}
                                  {msg.confirm && (
                                    <div className="confirm-card">
                                      <div className="confirm-card-header">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                                          <path d="M9 12l2 2 4-4"/>
                                        </svg>
                                        <span>Confirmation Required</span>
                                      </div>
                                      {msg.confirm.summary ? (
                                        <p className="confirm-summary">{msg.confirm.summary}</p>
                                      ) : (
                                        <pre className="confirm-details">
                                          {JSON.stringify(msg.confirm.authorization_details, null, 2)}
                                        </pre>
                                      )}
                                      <div className="confirm-actions">
                                        <button 
                                          onClick={() => confirmAction(i)}
                                          disabled={loading}
                                          className="btn btn-gold"
                                        >
                                          {loading ? 'Waiting for approval...' : 'Approve'}
                                        </button>
                                        <button 
                                          onClick={() => {
                                            setMessages(prev => {
                                              const updated = [...prev]
                                              updated[i] = { ...updated[i], confirm: undefined }
                                              return updated
                                            })
                                          }}
                                          className="btn btn-secondary"
                                          disabled={loading}
                                        >
                                          Deny
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                  {msg.confirmDone && (
                                    <div className="confirm-card done">
                                      <div className="confirm-card-header">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                          <path d="M9 12l2 2 4-4"/>
                                          <circle cx="12" cy="12" r="10"/>
                                        </svg>
                                        <span>Action Completed</span>
                                      </div>
                                    </div>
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
                  {/* Auth state display */}
                  {auth && (
                    <div className="auth-status">
                      <div className="auth-status-info">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
                          <circle cx="12" cy="7" r="4"/>
                        </svg>
                        <span>Signed in as <strong>{auth.customerId}</strong></span>
                      </div>
                      <button onClick={logout} className="auth-logout-btn">
                        Sign out
                      </button>
                    </div>
                  )}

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
                      {auth && (
                        <>
                          <span className="chip-divider">|</span>
                          {accountQuestions.map((q, i) => (
                            <button
                              key={`acct-${i}`}
                              onClick={() => sendMessage(q.message)}
                              className="chip chip-account"
                              disabled={loading}
                            >
                              {q.label}
                            </button>
                          ))}
                        </>
                      )}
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
