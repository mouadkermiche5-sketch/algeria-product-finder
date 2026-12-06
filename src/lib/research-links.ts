/**
 * Deep links to public sources where YOU can collect real evidence.
 * The app does not scrape or fabricate any of this data.
 */
export interface ResearchLink { label: string; url: string; purpose: string }

export function researchLinks(term: string): ResearchLink[] {
  const q = encodeURIComponent(term.trim());
  if (!q) return [];
  return [
    { label: "Meta Ad Library (Algeria)", purpose: "Count active competitor ads", url: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=DZ&q=${q}&search_type=keyword_unordered&media_type=all` },
    { label: "Google Trends (Algeria)", purpose: "Search interest over time", url: `https://trends.google.com/trends/explore?geo=DZ&q=${q}` },
    { label: "Jumia Algeria", purpose: "Local listings and prices", url: `https://www.jumia.com.dz/catalog/?q=${q}` },
    { label: "Ouedkniss (via Google)", purpose: "Local classifieds", url: `https://www.google.com/search?q=${q}+site%3Aouedkniss.com` },
    { label: "AliExpress", purpose: "Supplier prices", url: `https://www.aliexpress.com/wholesale?SearchText=${q}` },
    { label: "Alibaba", purpose: "Bulk supplier prices", url: `https://www.alibaba.com/trade/search?SearchText=${q}` },
  ];
}
