/**
 * Harbor Goods Store Policies
 * 
 * Edit this file to customize your store's policies and FAQ.
 */

export type Page = {
  id: string
  title: string
  slug: string
  content: string
  pageType: 'policy' | 'faq' | 'about'
}

export const pages: Page[] = [
  {
    id: 'shipping',
    title: 'Shipping Policy',
    slug: 'shipping',
    pageType: 'policy',
    content: `# Shipping Policy

## Free Shipping
Orders over $75 ship free within the continental United States. All other US orders ship for a flat $7.95.

## Processing Time
Orders placed before 2pm PT on business days ship same day. Orders placed after 2pm or on weekends ship the next business day.

## Delivery Times
- **Standard Shipping**: 3-5 business days
- **Express Shipping**: 1-2 business days ($15.95)
- **Overnight**: Next business day ($29.95)

## International Shipping
We ship to Canada and Mexico. International orders typically arrive within 7-14 business days. Customs fees are the responsibility of the recipient.

## Tracking
You'll receive a tracking number via email once your order ships. If you have an account, sign in through the CAP agent to check your order status.

## Questions?
Ask our concierge agent any shipping questions, or contact support for help.
`,
  },
  {
    id: 'returns',
    title: 'Returns & Exchanges',
    slug: 'returns',
    pageType: 'policy',
    content: `# Returns & Exchanges

## 60-Day Return Policy
Not satisfied? Return any unworn item within 60 days for a full refund. No questions asked.

## How to Return
1. Sign in through our CAP agent using your account credentials
2. Ask the concierge to help start a return for your order
3. We'll send you a prepaid shipping label via email
4. Drop off at any UPS location

## Exchanges
Need a different size? Ask our concierge to start an exchange and we'll ship your new item as soon as we receive your return.

## Worn Gear
Tried it on a trail and it didn't work out? We'll still take it back within 30 days. That's our Trail Tested Promise.

## Refund Timing
- Original payment method: 5-7 business days after we receive your return
- Store credit: Issued immediately when return is received

## Exceptions
Final sale items (marked on product page) cannot be returned. Gift cards are non-refundable.
`,
  },
  {
    id: 'warranty',
    title: 'Warranty',
    slug: 'warranty',
    pageType: 'policy',
    content: `# Warranty

## Lifetime Warranty
Harbor Goods stands behind everything we sell. If a product fails due to a manufacturing defect, we'll repair or replace it, no matter how long you've owned it.

## What's Covered
- Stitching and seam failures
- Hardware defects (zippers, buckles, closures)
- Material failures under normal use
- Sole delamination on footwear

## What's Not Covered
- Normal wear and tear
- Damage from misuse or accidents
- Cosmetic damage that doesn't affect function
- Items purchased from unauthorized retailers

## How to File a Claim
Ask our concierge agent to help start a warranty claim. Have your order details ready:
- Your order number (if purchased from us)
- Description of the defect
- We may ask for photos

We'll respond within 2 business days with next steps.
`,
  },
  {
    id: 'faq',
    title: 'Frequently Asked Questions',
    slug: 'faq',
    pageType: 'faq',
    content: `# Frequently Asked Questions

## Orders & Shipping

**How do I track my order?**
Once your order ships, you'll receive an email with a tracking link. You can also sign in through the CAP agent to check your order status and history.

**Can I change or cancel my order?**
Ask our concierge agent to help modify your order. We can usually make changes within 1 hour of placement. Once shipped, you'll need to return the item.

**Do you ship internationally?**
Yes, we ship to Canada and Mexico. Full international shipping details are on our [shipping page](/policies/shipping).

## Products & Sizing

**How do your shoes fit?**
Most of our footwear runs true to size. Check the size guide on each product page for specific recommendations. When in doubt, size up for hiking boots.

**Are your products waterproof?**
Items marked "waterproof" are fully waterproof. Items marked "water-resistant" handle light rain but aren't meant for heavy downpours.

**What's your most popular trail running shoe?**
The Trail Runner Pro is our bestseller. It's lightweight with great grip, perfect for technical terrain. Ask our concierge to show you the details!

## Returns & Warranty

**What's your return policy?**
60 days, no questions asked, on unworn items. We also accept worn gear within 30 days if it didn't work out on the trail. See our [returns page](/policies/returns) for details.

**How long does the warranty last?**
Our warranty is lifetime. If a product fails due to a defect, we'll fix or replace it. See our [warranty page](/policies/warranty) for details.

## Account & Privacy

**Is my information secure?**
Yes. We use industry-standard encryption and never sell your data.

**How do I manage my account?**
Sign in through the CAP agent to view orders, start returns, or manage your cart. For account deletion requests, ask our concierge for assistance.
`,
  },
  {
    id: 'about',
    title: 'About Harbor Goods',
    slug: 'about',
    pageType: 'about',
    content: `# About Harbor Goods

## Our Story
Harbor Goods started in a garage in Portland, Oregon in 2015. What began as a small selection of carefully curated outdoor gear has grown into a trusted destination for hikers, runners, and adventurers.

## Our Mission
We believe everyone deserves access to quality outdoor gear. We test everything we sell, stand behind it with our lifetime warranty, and price it fairly.

## What We Sell
- Trail running and hiking footwear
- Technical apparel for all conditions
- Essential gear and accessories

## Our Promise
Every product at Harbor Goods is:
- **Tested** – Our team uses everything before we sell it
- **Guaranteed** – Lifetime warranty on all products
- **Fairly Priced** – No markups on gear that gets you outside

## Contact Us
Have questions? Ask our [CAP concierge](/try) anytime. It can help with products, orders, returns, and more. Or browse our [policies](/policies/faq) for quick answers.
`,
  },
]

/** Policy copy for the concierge prompt, so a shipping or returns question is one model call. */
export function policyText(): string {
  return pages.map((page) => `${page.title}\n${page.content.trim()}`).join('\n\n')
}

export const demoCustomers = [
  {
    id: 'alex',
    email: 'alex@example.com',
    name: 'Alex Chen',
    password: 'alex',
  },
  {
    id: 'jordan',
    email: 'jordan@example.com',
    name: 'Jordan Smith',
    password: 'jordan',
  },
]

export const demoOrders = [
  {
    customerId: 'alex',
    status: 'delivered',
    items: [
      { productId: 'trail-runner-pro', size: '10', quantity: 1 },
      { productId: 'merino-socks', size: 'M (8-10)', quantity: 2 },
    ],
  },
  {
    customerId: 'alex',
    status: 'shipped',
    items: [
      { productId: 'rain-shell', size: 'L', quantity: 1 },
    ],
  },
  {
    customerId: 'jordan',
    status: 'delivered',
    items: [
      { productId: 'day-pack-25', size: 'One Size', quantity: 1 },
      { productId: 'headlamp-pro', size: 'One Size', quantity: 1 },
    ],
  },
]
