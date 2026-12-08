import Link from 'next/link'

export function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="header-brand">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
            <polyline points="9,22 9,12 15,12 15,22"/>
          </svg>
          Harbor Goods
        </Link>
        <nav className="header-nav">
          <Link href="/products" className="hide-mobile">Products</Link>
          <Link href="/policies/faq">FAQ</Link>
          <Link href="/try" className="btn btn-primary header-cta">Try CAP</Link>
        </nav>
      </div>
    </header>
  )
}
