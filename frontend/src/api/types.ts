/** Data contracts shared by the website, the admin console and (later) the backend. */

export interface KV { k: string; v: string }
export interface Pack { size: string; price: number }
export type PublishStatus = 'Published' | 'Draft';

export interface Product {
  id: string; name: string; code: string; cat: string; form: string; stage: string;
  short: string; overview: string; packs: Pack[]; nutrition: KV[]; feeding: KV[];
  benefits: string[]; stock: number; status: PublishStatus; featured: boolean;
  shelfLife: string; storage: string;
  /** Packaging photo. When empty, the feed-bag illustration is drawn instead. */
  image?: string;
}

export interface Category {
  id: string; name: string; short: string; desc: string; color: string; img: string;
  status: 'Active' | 'Hidden';
}

export type OrderStatus = 'Pending' | 'Confirmed' | 'Dispatched' | 'Delivered' | 'Cancelled';
export type BuyerType = 'Farmer' | 'Dealer' | 'Wholesale buyer';
export interface CartItem { id: string; pack: string; qty: number }
export interface OrderItem extends CartItem { name: string; price: number }
export interface LogEntry { s: string; t: string }
export interface Order {
  no: string; name: string; phone: string; business?: string; district: string; address: string;
  type: BuyerType; items: OrderItem[]; sub: number; fee: number; total: number; pay: string;
  status: OrderStatus; date: string; note: string; log: LogEntry[];
}
export type NewOrder = Pick<Order, 'name' | 'phone' | 'business' | 'district' | 'address' | 'type' | 'pay' | 'note'> & { items: CartItem[]; requestId: string; website?: string };

export type EnquiryStatus = 'New' | 'Replied' | 'Closed';
export interface Enquiry {
  id: string; type: string; name: string; phone: string; email: string; subject: string;
  message: string; status: EnquiryStatus; date: string; replies?: { t: string; d: string; sent?: boolean }[];
}
export type NewEnquiry = Pick<Enquiry, 'type' | 'name' | 'phone' | 'email' | 'subject' | 'message'> & { website?: string };

export type DealerStatus = 'Pending' | 'Approved' | 'Rejected';
export interface Dealer {
  id: string; biz: string; name: string; district: string; phone: string; volume: string;
  status: DealerStatus; date: string;
}

export interface Article {
  id: string; title: string; cat: string; date: string; excerpt: string; body: string;
  img: string; status: PublishStatus;
}

export interface User { id: string; name: string; email: string; role: string; status: 'Active' | 'Invited'; last: string }
export interface Media { id: string; name: string; url: string; size: string }

export type SectionType =
  | 'slider' | 'hero' | 'pageHeader' | 'categoryStrip' | 'intro' | 'textImage' | 'stats' | 'cards' | 'steps'
  | 'banner' | 'panels' | 'timeline' | 'stages' | 'specs' | 'products' | 'catalogue' | 'categoryLinks' | 'feedGuide'
  | 'resources' | 'gallery' | 'faq' | 'support' | 'news' | 'newsIndex' | 'contactCards' | 'contact' | 'map'
  | 'cta' | 'richText' | 'jobs';
export type Row = Record<string, string>;
export interface Section { id: string; type: SectionType; enabled: boolean; fields: Record<string, string | Row[]> }
export interface Page {
  id: string; title: string; slug: string; status: PublishStatus; updated: string;
  seoTitle: string; seoDesc: string;
  /** Ships with the site: its URL is fixed because menus and buttons link to it. */
  builtIn: boolean;
  /** Cannot be deleted. */
  system: boolean;
  note?: string; sections: Section[];
  /** Goes up with every save; stops two people overwriting each other. */
  rev: number;
}

/** Wording used across the site, outside page sections. */
export interface SiteContent {
  brand1: string; brand2: string; headerButton: string; headerButtonLink: string;
  footerText: string; footerTitle1: string; footerLinks1: Link[]; footerTitle2: string; footerLinks2: Link[]; legalLinks: Link[];
  perks: string[]; productNote: string; usageNote: string; analysisNote: string; feedingNote: string;
  productCtaTitle: string; productCtaText: string; categoryCtaTitle: string; categoryCtaText: string;
  newsAuthor: string; newsAuthorNote: string;
  districts: string[]; inquiryTypes: string[]; newsCategories: string[];
}
export type Link = { label: string; to: string };

export interface Settings {
  content: SiteContent;
  company: { name: string; short: string; phone: string; email: string; address: string; hours: string; facebook: string; linkedin: string; youtube: string; logo: string };
  order: { enabled: boolean; fee: number; free: number; cod: boolean; bkash: boolean; bank: boolean; prefix: string };
  notify: { newOrder: boolean; newEnquiry: boolean; dealerApp: boolean; lowStock: boolean; jobApp: boolean; lowStockAt: number; email: string };
}

export type Area = 'orders' | 'dealers' | 'catalogue' | 'content' | 'enquiries' | 'careers' | 'system';

export interface Job {
  id: string; posted: string; title: string; department: string; location: string; type: 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
  vacancies: number; experience: string; salary: string; deadline: string; summary: string; description: string; status: 'Published' | 'Draft' | 'Closed';
}
export interface Application {
  id: string; jobId: string; jobTitle: string; name: string; phone: string; email: string; location: string; experience: string; salary: string;
  coverLetter: string; cvFile: string; cvName: string; cvSize: string; status: 'New' | 'Shortlisted' | 'Interview' | 'Hired' | 'Rejected'; notes: string; date: string;
}
export interface Me { id: string; name: string; email: string; role: string; areas: Area[] }

export interface Db {
  siteUrl: string; me: Me | null; mailEnabled: boolean;
  products: Product[]; categories: Category[]; orders: Order[]; enquiries: Enquiry[];
  dealers: Dealer[]; news: Article[]; users: User[]; media: Media[]; pages: Page[]; menu: string[];
  jobs: Job[]; applications: Application[];
  settings: Settings;
}
