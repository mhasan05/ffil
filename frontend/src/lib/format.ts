export const taka = (n: number) => '৳' + Math.round(n).toLocaleString('en-IN');

/** Local date as YYYY-MM-DD. */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 2026-11-12 -> 12 Nov 2026 */
export const longDate = (iso: string) => {
  const d = new Date(iso + 'T00:00:00');
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');
};

export const initials = (name: string) => name.split(' ').filter(Boolean).map(x => x[0]).join('').slice(0, 2);
export const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const digits = (t: string) => t.replace(/\D/g, '');
export const isEmail = (t: string) => /.+@.+\..+/.test(t);
export const isVideo = (url: string) => /\.(mp4|webm)(\?|$)/i.test(url);
export const telHref = (phone: string) => 'tel:' + phone.replace(/[^\d+]/g, '');
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');
/** Ask Pexels for a different width; other URLs pass through unchanged. */
export const sized = (url: string, w: number) => url.replace(/([?&]w=)\d+/, '$1' + w);
