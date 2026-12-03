/** Every request the screens make. Each function calls one backend route, then updates the local copy. */
import { blankSection } from './sections';
import { ApiError, http } from './http';
import { apply, dropAdmin, getDb, loadAdmin } from './store';
import type { Application, Job, Article, Category, Dealer, DealerStatus, Enquiry, EnquiryStatus, Media, NewEnquiry, NewOrder, Order, OrderStatus, Page, Product, Section, SectionType, Settings, User } from './types';

/* Staff changes run one at a time and in order, so a quick second edit builds on the first. */
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;
export const isSaving = () => waiting > 0;
function staff<T>(job: () => Promise<T>): Promise<T> {
  waiting++;
  const run = queue.then(job).catch(async e => {
    if (e instanceof ApiError && e.status === 401) await dropAdmin().catch(() => {});
    throw e;
  }).finally(() => { waiting--; });
  queue = run.catch(() => {});
  return run;
}
/** Show the change at once; if the server refuses it, load the server's version back. */
function optimistic<T>(change: Parameters<typeof apply>[0], job: () => Promise<T>): Promise<T> {
  apply(change);
  return staff(async () => {
    try { return await job(); } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) await loadAdmin().catch(() => {});
      throw e;
    }
  });
}
const swap = <T,>(list: T[], item: T, same: (x: T) => boolean) => { const i = list.findIndex(same); if (i >= 0) list[i] = item; };

/* ---------- sign-in ---------- */
export const isSignedIn = () => !!getDb().me;
export async function signIn(email: string, password: string, remember: boolean) {
  await http('POST', '/api/auth/login', { email, password, remember });
  await loadAdmin();
}
export async function signOut() { await http('POST', '/api/auth/logout', {}).catch(() => {}); await dropAdmin(); }
export const forgotPassword = (email: string) => http('POST', '/api/auth/forgot', { email });
export async function setPassword(token: string, password: string) {
  await http('POST', '/api/auth/set-password', { token, password });
  await loadAdmin();
}
export async function refresh() {
  if (isSaving()) return;
  try { await loadAdmin(); } catch (e) { if (e instanceof ApiError && e.status === 401) await dropAdmin(); }
}

/* ---------- public website ---------- */
export const deliveryFee = (sub: number) => {
  const { fee, free } = getDb().settings.order;
  return sub === 0 || sub >= free ? 0 : fee;
};
export const placeOrder = (o: NewOrder) => http<Order>('POST', '/api/orders', o);
export const sendEnquiry = (e: NewEnquiry) => http('POST', '/api/enquiries', e);

/* ---------- orders & dealers ---------- */
export const setOrderStatus = (no: string, status: OrderStatus) => staff(async () => {
  const o = await http<Order>('PATCH', `/api/admin/orders/${no}`, { status });
  apply(d => swap(d.orders, o, x => x.no === no));
});
export const setDealerStatus = (id: string, status: DealerStatus) => staff(async () => {
  const x = await http<Dealer>('PATCH', `/api/admin/dealers/${id}`, { status });
  apply(d => swap(d.dealers, x, y => y.id === id));
});

/* ---------- catalogue ---------- */
export const saveProduct = (p: Product) => staff(async () => {
  const { id, ...body } = p;
  const x = await http<Product>(id ? 'PUT' : 'POST', '/api/admin/products' + (id && '/' + id), body);
  apply(d => { if (id) swap(d.products, x, y => y.id === id); else d.products.unshift(x); });
  return x;
});
export const patchProduct = (id: string, patch: Partial<Pick<Product, 'status' | 'featured' | 'stock'>>) => staff(async () => {
  const x = await http<Product>('PATCH', `/api/admin/products/${id}`, patch);
  apply(d => swap(d.products, x, y => y.id === id));
});
export const deleteProduct = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/products/${id}`);
  apply(d => { d.products = d.products.filter(x => x.id !== id); });
});
export const addCategory = () => staff(async () => {
  const c = await http<Category>('POST', '/api/admin/categories', {});
  apply(d => { d.categories.push(c); });
});
export const patchCategory = (id: string, patch: Partial<Category>) => optimistic(
  d => { Object.assign(d.categories.find(x => x.id === id) ?? {}, patch); },
  () => http('PATCH', `/api/admin/categories/${id}`, patch));
export const deleteCategory = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/categories/${id}`);
  apply(d => { d.categories = d.categories.filter(x => x.id !== id); });
});

/* ---------- news, media, enquiries ---------- */
export const saveArticle = (a: Article) => staff(async () => {
  const { id, ...body } = a;
  const x = await http<Article>(id ? 'PUT' : 'POST', '/api/admin/news' + (id && '/' + id), body);
  apply(d => { if (id) swap(d.news, x, y => y.id === id); else d.news.unshift(x); });
});
export const deleteArticle = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/news/${id}`);
  apply(d => { d.news = d.news.filter(x => x.id !== id); });
});
export const uploadFile = (file: Blob, name: string) => staff(async () => {
  const form = new FormData();
  form.append('file', file, name);
  const m = await http<Media>('POST', '/api/admin/media', form);
  apply(d => { d.media.unshift(m); });
  return m;
});
export const deleteMedia = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/media/${id}`);
  apply(d => { d.media = d.media.filter(x => x.id !== id); });
});
const gotEnquiry = (e: Enquiry) => { apply(d => swap(d.enquiries, e, x => x.id === e.id)); return e; };
export const setEnquiryStatus = (id: string, status: EnquiryStatus) => staff(async () => gotEnquiry(await http('PATCH', `/api/admin/enquiries/${id}`, { status })));
export const replyToEnquiry = (id: string, text: string) => staff(async () => gotEnquiry(await http('POST', `/api/admin/enquiries/${id}/reply`, { text })));
export const deleteEnquiry = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/enquiries/${id}`);
  apply(d => { d.enquiries = d.enquiries.filter(x => x.id !== id); });
});
export const enquiryToDealer = (id: string) => staff(async () => {
  const x = await http<Dealer>('POST', `/api/admin/enquiries/${id}/dealer`, {});
  apply(d => { d.dealers.unshift(x); });
});

/* ---------- pages & menu ---------- */
export const createPage = (title: string, slug: string, template: string) => staff(async () => {
  const sections =
    template === 'Landing page' ? [blankSection('hero', { title }), blankSection('textImage'), blankSection('cards'), blankSection('cta')]
    : template === 'Text page' ? [blankSection('richText', { title })]
    : [];
  const p = await http<Page>('POST', '/api/admin/pages', { title, slug, sections });
  apply(d => { d.pages.push(p); });
  return p;
});
const pageNow = (id: string) => {
  const p = getDb().pages.find(x => x.id === id);
  if (!p) throw new Error('This page no longer exists');
  return p;
};
/** Only the revision comes back into the local copy, so edits made meanwhile are kept. */
const sendPage = async (id: string, body: () => Partial<Page>) => {
  const saved = await http<Page>('PATCH', `/api/admin/pages/${id}`, { ...body(), rev: pageNow(id).rev });
  apply(d => { const p = d.pages.find(x => x.id === id); if (p) { p.rev = saved.rev; p.updated = saved.updated; } });
};
export const patchPage = (id: string, patch: Partial<Pick<Page, 'title' | 'slug' | 'status' | 'seoTitle' | 'seoDesc'>>) => optimistic(
  d => { Object.assign(d.pages.find(x => x.id === id) ?? {}, patch); },
  () => sendPage(id, () => patch));
export const editSections = (id: string, fn: (sections: Section[]) => void) => optimistic(
  d => { const p = d.pages.find(x => x.id === id); if (p) fn(p.sections); },
  () => sendPage(id, () => ({ sections: pageNow(id).sections })));
export async function addSection(id: string, type: SectionType) {
  const s = blankSection(type);
  await editSections(id, list => { list.push(s); });
  return s.id;
}
export const duplicatePage = (id: string) => staff(async () => {
  const p = await http<Page>('POST', `/api/admin/pages/${id}/duplicate`, {});
  apply(d => { d.pages.splice(d.pages.findIndex(x => x.id === id) + 1, 0, p); });
});
export const deletePage = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/pages/${id}`);
  apply(d => { d.pages = d.pages.filter(x => x.id !== id); d.menu = d.menu.filter(x => x !== id); });
});
export const setMenu = (menu: string[]) => optimistic(d => { d.menu = menu; }, () => http('PUT', '/api/admin/menu', { menu }));

/* ---------- careers ---------- */
export const applyForJob = (id: string, form: FormData) => http('POST', `/api/careers/${id}/apply`, form);
export const saveJob = (j: Job) => staff(async () => {
  const { id, posted: _, ...body } = j;
  const x = await http<Job>(id ? 'PUT' : 'POST', '/api/admin/jobs' + (id && '/' + id), body);
  apply(d => { if (id) swap(d.jobs, x, y => y.id === id); else d.jobs.unshift(x); });
  return x;
});
export const deleteJob = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/jobs/${id}`);
  apply(d => { d.jobs = d.jobs.filter(x => x.id !== id); });
});
export const patchApplication = (id: string, patch: Partial<Pick<Application, 'status' | 'notes'>>) => staff(async () => {
  const x = await http<Application>('PATCH', `/api/admin/applications/${id}`, patch);
  apply(d => swap(d.applications, x, y => y.id === id));
});
export const deleteApplication = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/applications/${id}`);
  apply(d => { d.applications = d.applications.filter(x => x.id !== id); });
});

/* ---------- users, settings, content restore ---------- */
export interface Invite { sent: boolean; link?: string }
export const inviteUser = (name: string, email: string, role: string) => staff(async () => {
  const r = await http<Invite & { user: User }>('POST', '/api/admin/users', { name, email, role });
  apply(d => { d.users.push(r.user); });
  return r as Invite;
});
export const resendInvite = (id: string) => staff(() => http<Invite>('POST', `/api/admin/users/${id}/invite`, {}));
export const setUserRole = (id: string, role: string) => staff(async () => {
  const u = await http<User>('PATCH', `/api/admin/users/${id}`, { role });
  apply(d => swap(d.users, u, x => x.id === id));
});
export const removeUser = (id: string) => staff(async () => {
  await http('DELETE', `/api/admin/users/${id}`);
  apply(d => { d.users = d.users.filter(x => x.id !== id); });
});
export const saveSettings = (s: Settings) => staff(async () => {
  const saved = await http<Settings>('PUT', '/api/admin/settings', s);
  apply(d => { d.settings = saved; });
});
export const importContent = (data: unknown) => staff(async () => {
  await http('POST', '/api/admin/import', data);
  await loadAdmin();
});
