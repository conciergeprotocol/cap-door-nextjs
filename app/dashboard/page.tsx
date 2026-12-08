import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import Link from 'next/link'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Conversation = {
  id: string
  agent_id: string
  customer_id: string | null
  question: string
  answer: string | null
  actions: string | null
  pending_confirm: string | null
  created_at: Date
}

function isDashboardAllowed(): boolean {
  const password = process.env.DASHBOARD_PASSWORD
  if (!password) {
    return process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview'
  }
  return true
}

export default async function DashboardPage() {
  const allowed = isDashboardAllowed()
  
  if (!allowed && process.env.DASHBOARD_PASSWORD) {
    return (
      <div className="py-16">
        <div className="container max-w-md text-center">
          <h1 className="text-2xl font-bold mb-4">Dashboard Protected</h1>
          <p className="text-muted mb-6">
            Set DASHBOARD_PASSWORD environment variable to enable dashboard access,
            or access from preview/development environments.
          </p>
          <Link href="/" className="btn btn-secondary">
            Back to Home
          </Link>
        </div>
      </div>
    )
  }

  try {
    await ensureSeeded()
  } catch (err) {
    console.error('Seed error:', err)
  }

  let conversations: Conversation[] = []
  let stats = { total: 0, authenticated: 0, withActions: 0 }

  try {
    const result = await query<Conversation>(`
      SELECT * FROM conversations
      ORDER BY created_at DESC
      LIMIT 50
    `)
    conversations = result.rows

    const statsResult = await query<{ total: string; authenticated: string; with_actions: string }>(`
      SELECT 
        COUNT(*) as total,
        COUNT(customer_id) as authenticated,
        COUNT(actions) as with_actions
      FROM conversations
    `)
    if (statsResult.rows[0]) {
      stats = {
        total: Number(statsResult.rows[0].total),
        authenticated: Number(statsResult.rows[0].authenticated),
        withActions: Number(statsResult.rows[0].with_actions),
      }
    }
  } catch (err) {
    console.error('Query error:', err)
  }

  return (
    <div className="py-8">
      <div className="container">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">Dashboard</h1>
            <p className="text-muted mt-1">
              Conversations agents have had with the door
            </p>
          </div>
          <span className="badge">
            {!process.env.DASHBOARD_PASSWORD ? 'Demo Mode' : 'Protected'}
          </span>
        </div>

        {/* Stats */}
        <div className="grid grid-3 gap-6 mb-8">
          <div className="card">
            <div className="text-3xl font-bold">{stats.total}</div>
            <div className="text-sm text-muted">Total Conversations</div>
          </div>
          <div className="card">
            <div className="text-3xl font-bold">{stats.authenticated}</div>
            <div className="text-sm text-muted">Authenticated</div>
          </div>
          <div className="card">
            <div className="text-3xl font-bold">{stats.withActions}</div>
            <div className="text-sm text-muted">With Actions</div>
          </div>
        </div>

        {/* Conversations table */}
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-4 font-medium">Time</th>
                  <th className="text-left p-4 font-medium">Agent</th>
                  <th className="text-left p-4 font-medium">Customer</th>
                  <th className="text-left p-4 font-medium">Question</th>
                  <th className="text-left p-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {conversations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted">
                      No conversations yet. Try the CAP door to generate some!
                    </td>
                  </tr>
                ) : (
                  conversations.map(conv => (
                    <tr key={conv.id} className="border-b hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td className="p-4 text-muted whitespace-nowrap">
                        {new Date(conv.created_at).toLocaleString()}
                      </td>
                      <td className="p-4 font-mono text-xs">
                        {conv.agent_id.length > 20 
                          ? `${conv.agent_id.slice(0, 20)}...` 
                          : conv.agent_id}
                      </td>
                      <td className="p-4">
                        {conv.customer_id ? (
                          <span className="badge badge-green">{conv.customer_id}</span>
                        ) : (
                          <span className="text-muted">Anonymous</span>
                        )}
                      </td>
                      <td className="p-4 max-w-md truncate">
                        {conv.question}
                      </td>
                      <td className="p-4">
                        {conv.answer ? (
                          <span className="badge badge-green">Answered</span>
                        ) : conv.pending_confirm ? (
                          <span className="badge badge-gold">Pending</span>
                        ) : (
                          <span className="badge">Working</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Info */}
        <div className="mt-8 text-sm text-muted">
          <p>
            This dashboard shows conversations between AI agents and the CAP door.
            {!process.env.DASHBOARD_PASSWORD && (
              <> In demo mode, only seeded demo data is shown, never other users' private data.</>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
