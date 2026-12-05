/**
 * Privacy-respecting analytics & Google Search Console readiness.
 * Only activates GA4 if PUBLIC_GA_MEASUREMENT_ID is explicitly provided at build time.
 * Never injects fake IDs or sends uploaded images/filenames externally.
 */
export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as {
    gtag?: (cmd: string, name: string, p?: Record<string, unknown>) => void;
  };
  if (typeof w.gtag === 'function') {
    w.gtag('event', eventName, params);
  }
}
