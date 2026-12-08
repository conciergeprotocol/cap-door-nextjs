import Link from 'next/link'

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <h3>Harbor Goods</h3>
            <p>
              Quality outdoor gear with a CAP door. AI agents can browse products, 
              check policies, and help customers through the Concierge Agent Protocol.
            </p>
          </div>

          <div className="footer-section">
            <h4>Shop</h4>
            <div className="footer-links">
              <Link href="/products">All Products</Link>
              <Link href="/products?category=footwear">Footwear</Link>
              <Link href="/products?category=apparel">Apparel</Link>
              <Link href="/products?category=gear">Gear</Link>
            </div>
          </div>

          <div className="footer-section">
            <h4>Support</h4>
            <div className="footer-links">
              <Link href="/policies/faq">FAQ</Link>
              <Link href="/policies/shipping">Shipping</Link>
              <Link href="/policies/returns">Returns</Link>
              <Link href="/policies/warranty">Warranty</Link>
            </div>
          </div>

          <div className="footer-section">
            <h4>CAP</h4>
            <div className="footer-links">
              <Link href="/try">Try the Door</Link>
              <Link href="/agent.txt">agent.txt</Link>
              <Link href="/dashboard">Dashboard</Link>
              <a href="https://conciergeprotocol.org" target="_blank" rel="noopener">
                Protocol Spec
              </a>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copyright">
            © {new Date().getFullYear()} Harbor Goods Demo. Built with CAP.
          </p>
          <a href="/agent.txt" className="cap-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 16v-4M12 8h.01"/>
            </svg>
            CAP | Agents Welcome
          </a>
        </div>
      </div>
    </footer>
  )
}
