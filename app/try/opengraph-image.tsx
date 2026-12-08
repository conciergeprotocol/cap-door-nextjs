import { ImageResponse } from 'next/og'

export const runtime = 'edge'

export const alt = 'Try the CAP Door - Harbor Goods'
export const size = {
  width: 1200,
  height: 630,
}

export const contentType = 'image/png'

export default function TryOGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #182746 0%, #0f1a2e 100%)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Harbor Goods Mark */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '24px',
          }}
        >
          <svg
            width="80"
            height="80"
            viewBox="0 0 32 32"
            fill="none"
          >
            <circle
              cx="16"
              cy="16"
              r="13"
              stroke="white"
              strokeWidth="2"
              fill="none"
            />
            <circle cx="16" cy="16" r="4" fill="#DFA75C" />
          </svg>
        </div>

        {/* Title */}
        <div
          style={{
            display: 'flex',
            fontSize: '64px',
            fontWeight: 700,
            color: 'white',
            marginBottom: '16px',
            letterSpacing: '-2px',
          }}
        >
          Try the CAP Door
        </div>

        {/* Subtitle */}
        <div
          style={{
            display: 'flex',
            fontSize: '28px',
            fontWeight: 400,
            color: 'rgba(255, 255, 255, 0.8)',
            marginBottom: '48px',
            textAlign: 'center',
            maxWidth: '800px',
          }}
        >
          Chat with Harbor Goods through the Concierge Agent Protocol
        </div>

        {/* Features */}
        <div
          style={{
            display: 'flex',
            gap: '32px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '20px 32px',
              background: 'rgba(255, 255, 255, 0.05)',
              borderRadius: '12px',
            }}
          >
            <div style={{ display: 'flex', fontSize: '36px', marginBottom: '8px' }}>💬</div>
            <div style={{ display: 'flex', fontSize: '18px', color: '#DFA75C', fontWeight: 600 }}>Ask</div>
            <div style={{ display: 'flex', fontSize: '14px', color: 'rgba(255,255,255,0.6)' }}>Products & Policies</div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '20px 32px',
              background: 'rgba(255, 255, 255, 0.05)',
              borderRadius: '12px',
            }}
          >
            <div style={{ display: 'flex', fontSize: '36px', marginBottom: '8px' }}>🔐</div>
            <div style={{ display: 'flex', fontSize: '18px', color: '#DFA75C', fontWeight: 600 }}>Sign In</div>
            <div style={{ display: 'flex', fontSize: '14px', color: 'rgba(255,255,255,0.6)' }}>OAuth Login</div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '20px 32px',
              background: 'rgba(255, 255, 255, 0.05)',
              borderRadius: '12px',
            }}
          >
            <div style={{ display: 'flex', fontSize: '36px', marginBottom: '8px' }}>🛒</div>
            <div style={{ display: 'flex', fontSize: '18px', color: '#DFA75C', fontWeight: 600 }}>Act</div>
            <div style={{ display: 'flex', fontSize: '14px', color: 'rgba(255,255,255,0.6)' }}>Cart & Orders</div>
          </div>
        </div>

        {/* Official CAP Badge - scaled to ~400px wide */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderRadius: '10px',
            overflow: 'hidden',
            border: '2px solid rgba(255, 255, 255, 0.2)',
            marginTop: '32px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '110px',
              height: '55px',
              background: '#1c1c1e',
              fontSize: '28px',
              fontWeight: 700,
              color: '#dfa75c',
            }}
          >
            CAP
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '290px',
              height: '55px',
              background: '#0b0b0c',
              fontSize: '28px',
              fontWeight: 700,
              color: '#d1d5db',
              borderLeft: '2px solid rgba(255, 255, 255, 0.2)',
            }}
          >
            Agents welcome
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
