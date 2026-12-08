import { ImageResponse } from 'next/og'

export const runtime = 'edge'

export const alt = 'Harbor Goods - A store with a CAP door'
export const size = {
  width: 1200,
  height: 630,
}

export const contentType = 'image/png'

export default function OGImage() {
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
            marginBottom: '32px',
          }}
        >
          <svg
            width="120"
            height="120"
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
            fontSize: '72px',
            fontWeight: 700,
            color: 'white',
            marginBottom: '16px',
            letterSpacing: '-2px',
          }}
        >
          Harbor Goods
        </div>

        {/* Subtitle */}
        <div
          style={{
            display: 'flex',
            fontSize: '32px',
            fontWeight: 400,
            color: '#DFA75C',
            marginBottom: '48px',
          }}
        >
          A store with a CAP door
        </div>

        {/* Tagline */}
        <div
          style={{
            display: 'flex',
            fontSize: '24px',
            fontWeight: 400,
            color: 'rgba(255, 255, 255, 0.7)',
            marginBottom: '48px',
          }}
        >
          AI agents ask. The store answers.
        </div>

        {/* Official CAP Badge - using divs since satori doesn't support svg text */}
        {/* Scaled to ~400px wide (roughly 2.5x original 156px) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderRadius: '10px',
            overflow: 'hidden',
            border: '2px solid rgba(255, 255, 255, 0.2)',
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
