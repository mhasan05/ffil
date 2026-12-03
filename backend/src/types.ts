/** Request shapes are validated with these schemas; types come from the same definitions. */
import { z } from 'zod';

const line = (max = 200) => z.string().max(max);
const text = (max = 5000) => z.string().max(max);
const id = z.string().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const kv = z.object({ k: line(), v: line() });
const taka = z.number().int().min(0).max(10_000_000);

export const ROLES = ['Super Admin', 'Sales Manager', 'Content Editor', 'Quality Officer', 'HR Manager'] as const;
export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'] as const;

export const productFields = z.object({
  name: line().trim().min(1), code: line(60).trim().min(1), cat: id, form: line(), stage: line(), short: line(400), overview: text(3000),
  packs: z.array(z.object({ size: line(40).trim().min(1), price: taka.min(1) })).min(1, 'Add at least one pack').max(20)
    .refine(p => new Set(p.map(x => x.size.toLowerCase())).size === p.length, 'Each pack needs a different size'),
  nutrition: z.array(kv).max(40), feeding: z.array(kv).max(40), benefits: z.array(line(300)).max(30),
  stock: z.number().int().min(0).max(10_000_000), status: z.enum(['Published', 'Draft']), featured: z.boolean(),
  shelfLife: line(), storage: line(400), image: text(1000).optional(),
});
export const productSchema = productFields.extend({ id });
export type Product = z.infer<typeof productSchema>;

export const categoryFields = z.object({ name: line(80).trim().min(1), short: line(300), desc: text(2000), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), img: text(1000), status: z.enum(['Active', 'Hidden']) });
export const categorySchema = categoryFields.extend({ id });
export type Category = z.infer<typeof categorySchema>;

export const articleFields = z.object({ title: line(250).trim().min(1), cat: line(80), date, excerpt: text(1000), body: text(60_000), img: text(1000), status: z.enum(['Published', 'Draft']) });
export const articleSchema = articleFields.extend({ id });
export type Article = z.infer<typeof articleSchema>;

const fieldValue = z.union([text(60_000), z.array(z.record(line(40), text(5000))).max(100)]);
export const sectionSchema = z.object({ id: line(80), type: line(40), enabled: z.boolean(), fields: z.record(line(40), fieldValue) });
export const sectionsSchema = z.array(sectionSchema).max(80);
const slug = z.string().max(120).regex(/^\/[a-z0-9-]*$/, 'Use letters, numbers and dashes in the URL');
export const pageSchema = z.object({
  id, title: line(150).trim().min(1), slug, status: z.enum(['Published', 'Draft']), updated: date, seoTitle: line(250), seoDesc: line(500),
  builtIn: z.boolean(), system: z.boolean(), note: line(400).optional(), sections: sectionsSchema, rev: z.number().int().default(0),
});
export type Page = z.infer<typeof pageSchema>;
export const pagePatch = pageSchema.pick({ title: true, slug: true, status: true, seoTitle: true, seoDesc: true, sections: true }).partial().extend({ rev: z.number().int() });
export const newPage = z.object({ title: line(150).trim().min(1), slug: line(120), sections: sectionsSchema });

const link = z.object({ label: line(), to: line(500) });
const list = z.array(line()).max(200);
export const settingsSchema = z.object({
  content: z.object({
    brand1: line(), brand2: line(), headerButton: line(), headerButtonLink: line(500), footerText: text(1000),
    footerTitle1: line(), footerLinks1: z.array(link).max(30), footerTitle2: line(), footerLinks2: z.array(link).max(30), legalLinks: z.array(link).max(10),
    perks: list, productNote: text(1000), usageNote: text(1000), analysisNote: text(1000), feedingNote: text(1000),
    productCtaTitle: line(), productCtaText: line(500), categoryCtaTitle: line(), categoryCtaText: line(500), newsAuthor: line(), newsAuthorNote: line(),
    districts: list, inquiryTypes: list, newsCategories: list,
  }),
  company: z.object({ name: line(), short: line(), phone: line(), email: line(), address: line(400), hours: line(), facebook: line(500), linkedin: line(500), youtube: line(500), logo: text(1000) }),
  order: z.object({ enabled: z.boolean(), fee: taka, free: taka, cod: z.boolean(), bkash: z.boolean(), bank: z.boolean(), prefix: z.string().max(10).regex(/^[A-Za-z0-9-]*$/, 'Use letters, numbers and dashes in the order prefix') }),
  notify: z.object({ newOrder: z.boolean(), newEnquiry: z.boolean(), dealerApp: z.boolean(), lowStock: z.boolean(), jobApp: z.boolean().default(true), lowStockAt: z.number().int().min(0).max(1_000_000), email: line() }),
});
export type Settings = z.infer<typeof settingsSchema>;

const phone = z.string().trim().max(25).refine(p => { const n = p.replace(/\D/g, '').length; return n >= 10 && n <= 15; }, 'Enter a valid phone number');
export const newOrder = z.object({
  requestId: z.string().min(8).max(80), website: z.string().max(200).optional(),
  name: line(120).trim().min(1), phone, business: line(150).trim(), district: line(80), address: text(500).trim().min(5), type: z.enum(['Farmer', 'Dealer', 'Wholesale buyer']),
  pay: line(60), note: text(500).trim(),
  items: z.array(z.object({ id, pack: line(40), qty: z.number().int().min(1).max(999) })).min(1, 'Your order is empty').max(50),
});
export const newEnquiry = z.object({
  website: z.string().max(200).optional(),
  type: line(80), name: line(120).trim().min(1), phone, email: z.union([z.literal(''), z.email().max(150)]), subject: line(200).trim().min(1), message: text(4000).trim().min(1),
});

export const jobFields = z.object({
  title: line(150).trim().min(1), department: line(100), location: line(150), type: z.enum(['Full-time', 'Part-time', 'Contract', 'Internship']),
  vacancies: z.number().int().min(1).max(999), experience: line(150), salary: line(150), deadline: z.union([z.literal(''), date]),
  summary: line(500), description: text(20_000), status: z.enum(['Published', 'Draft', 'Closed']),
});
export type Job = z.infer<typeof jobFields> & { id: string; posted: string };

export const applicationFields = z.object({
  name: line(120).trim().min(1, 'Please enter your name'), phone, email: z.email('Please enter a valid email').max(150),
  location: line(150).trim(), experience: line(150).trim(), salary: line(100).trim(), coverLetter: text(5000).trim(), consent: z.boolean(),
});
export interface Application {
  id: string; jobId: string; jobTitle: string; name: string; phone: string; email: string; location: string; experience: string; salary: string;
  coverLetter: string; cvFile: string; cvName: string; cvSize: string; status: 'New' | 'Shortlisted' | 'Interview' | 'Hired' | 'Rejected'; notes: string; date: string;
}

export interface OrderItem { id: string; name: string; pack: string; qty: number; price: number }
export interface Order {
  no: string; name: string; phone: string; business?: string; district: string; address: string; type: string; items: OrderItem[];
  sub: number; fee: number; total: number; pay: string; status: string; date: string; note: string; log: { s: string; t: string }[];
}
export interface Enquiry { id: string; type: string; name: string; phone: string; email: string; subject: string; message: string; status: 'New' | 'Replied' | 'Closed'; date: string; replies?: { t: string; d: string; sent?: boolean }[] }
export interface Dealer { id: string; biz: string; name: string; district: string; phone: string; volume: string; status: 'Pending' | 'Approved' | 'Rejected'; date: string }
export const mediaSchema = z.object({ id, name: line(200), url: text(1000), size: line(40) });
export type Media = z.infer<typeof mediaSchema>;
