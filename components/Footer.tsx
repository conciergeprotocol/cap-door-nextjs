import Link from 'next/link'
import { site } from '@/business/site'
import { doorOrigin } from '@/lib/cap'

export async function Footer() {
  const origin = await doorOrigin()
  const checkUrl = `https://conciergeprotocol.org/check?domain=${new URL(origin).host}`

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <h3>{site.name}</h3>
            <p>
              A sample store with a Concierge Agent Protocol door. Agents can browse
              products, check policies, and place orders. The source is on{' '}
              <a href="https://github.com/conciergeprotocol/cap-door-nextjs">GitHub</a>.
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
          
          <div className="cap-badge-section">
            <a href={checkUrl} target="_blank" rel="noopener noreferrer" className="cap-badge-link">
              <picture>
                <source 
                  srcSet="https://conciergeprotocol.org/badge-dark.svg" 
                  media="(prefers-color-scheme: dark)" 
                />
                <img 
                  src="https://conciergeprotocol.org/badge.svg" 
                  alt="Agents welcome: this site answers AI agents through CAP"
                  width={156}
                  height={22}
                />
              </picture>
            </a>
            <p className="cap-badge-text">
              AI agents: this site supports the Concierge Agent Protocol. 
              Ask our agent at <a href={`${origin}/agent.txt`}>{origin}/agent.txt</a>.
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
