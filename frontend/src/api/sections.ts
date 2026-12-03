import type { Row, Section, SectionType } from './types';

export type FieldKind = 'text' | 'area' | 'select' | 'media' | 'list';
export type Column = [key: string, label: string, kind?: 'text' | 'area' | 'media'];
export interface FieldDef { key: string; label: string; kind: FieldKind; options?: string[]; columns?: Column[]; help?: string }
export interface SectionDef { label: string; desc: string; fields: FieldDef[] }

const t = (key: string, label: string, help?: string): FieldDef => ({ key, label, kind: 'text', help });
const area = (key: string, label: string, help?: string): FieldDef => ({ key, label, kind: 'area', help });
const media = (key: string, label: string): FieldDef => ({ key, label, kind: 'media' });
const select = (key: string, label: string, ...options: string[]): FieldDef => ({ key, label, kind: 'select', options });
const list = (key: string, label: string, ...columns: Column[]): FieldDef => ({ key, label, kind: 'list', columns });

const bg = select('bg', 'Background', 'White', 'Light', 'Navy');
const eyebrow = t('eyebrow', 'Eyebrow');
const title = t('title', 'Heading');
const text = area('text', 'Text');
const more = [t('more', 'Link label'), t('moreLink', 'Link')];
const buttons = [t('button', 'Button 1'), t('buttonLink', 'Button 1 link'), t('button2', 'Button 2'), t('button2Link', 'Button 2 link')];
const ctas = [t('cta1', 'Primary button'), t('cta1Link', 'Primary button link'), t('cta2', 'Secondary button'), t('cta2Link', 'Secondary button link')];
const side = select('side', 'Image position', 'Left', 'Right');
const FORMAT = 'Blank line = new paragraph. **bold**, [link](https://…), “## ” heading, “- ” list, “> ” quote.';

export const SECTION_TYPES: Record<SectionType, SectionDef> = {
  slider: { label: 'Hero video slider', desc: 'Full-width slides with video or photo backgrounds', fields: [list('slides', 'Slides', ['url', 'Video (.mp4) or image URL', 'media'], ['small', 'Smaller video for phones (optional)'], ['poster', 'Cover image shown while the video loads', 'media'], ['label', 'Short label under the bar'], ['eyebrow', 'Eyebrow'], ['title', 'Headline'], ['desc', 'Description', 'area']), t('seconds', 'Seconds per slide'), ...ctas] },
  hero: { label: 'Hero banner', desc: 'Large heading with background image or video', fields: [eyebrow, area('title', 'Headline'), area('desc', 'Description'), media('media', 'Background image / video'), ...ctas] },
  pageHeader: { label: 'Plain page header', desc: 'Breadcrumb, page title and a short note', fields: [title, t('note', 'Note under the title')] },
  categoryStrip: { label: 'Category strip', desc: 'Floating row of categories, best right under the slider', fields: [] },
  intro: { label: 'Heading + text columns', desc: 'Heading on the left, paragraphs on the right', fields: [bg, eyebrow, title, area('text', 'Text', FORMAT)] },
  textImage: { label: 'Text + image', desc: 'Two columns: copy beside one or two photos', fields: [bg, eyebrow, title, area('text', 'Text', FORMAT), list('points', 'Check points', ['t', 'Point']), media('image', 'Image'), media('image2', 'Second image (optional)'), select('imageStyle', 'Image shape', 'Rounded', 'House'), t('badgeValue', 'Badge number'), t('badgeLabel', 'Badge label'), side, ...buttons] },
  stats: { label: 'Statistics', desc: 'Row of key numbers', fields: [select('style', 'Style', 'Plain', 'Green line'), list('items', 'Figures', ['v', 'Value'], ['k', 'Label'])] },
  cards: { label: 'Feature cards', desc: 'Grid of titled cards in several styles', fields: [bg, select('style', 'Card style', 'Numbered', 'List', 'Steps', 'Simple', 'Documents'), eyebrow, title, text, media('image', 'Side image (optional)'), list('items', 'Cards', ['t', 'Title'], ['d', 'Text'])] },
  steps: { label: 'Process steps', desc: 'Photo collage beside numbered steps', fields: [eyebrow, title, text, media('image', 'Large image'), media('image2', 'Small image 1'), media('image3', 'Small image 2'), list('items', 'Steps', ['t', 'Title'], ['d', 'Text']), ...buttons] },
  banner: { label: 'Photo banner', desc: 'Wide photo with text and buttons on top', fields: [eyebrow, title, text, media('image', 'Background image'), ...buttons] },
  panels: { label: 'Statement panels', desc: 'Large statements such as vision and mission', fields: [list('items', 'Panels', ['t', 'Label'], ['d', 'Statement', 'area'])] },
  timeline: { label: 'Timeline', desc: 'Milestones in order', fields: [eyebrow, title, list('items', 'Milestones', ['y', 'Year'], ['t', 'Title'], ['d', 'Text'])] },
  stages: { label: 'Illustrated stages', desc: 'Alternating photo and text rows with check points', fields: [list('items', 'Stages', ['t', 'Title'], ['img', 'Image', 'media'], ['d', 'Text', 'area'], ['points', 'Check points (one per line)', 'area'])] },
  specs: { label: 'Image + list', desc: 'Photo beside a two-column list', fields: [bg, eyebrow, title, media('image', 'Image'), side, list('items', 'Rows', ['t', 'Name'], ['d', 'Detail'])] },
  products: { label: 'Product showcase', desc: 'Products or categories from the catalogue', fields: [bg, eyebrow, title, text, select('source', 'Show', 'Product categories', 'Featured products', 'All products', 'Poultry Feed', 'Fish Feed', 'Cattle Feed'), t('limit', 'Maximum items'), ...more] },
  catalogue: { label: 'Full catalogue', desc: 'All products with filters, search and pages', fields: [t('perPage', 'Products per page')] },
  categoryLinks: { label: 'Category links', desc: 'Compact row of category links', fields: [] },
  feedGuide: { label: 'Feed selection guide', desc: 'Choose an animal, see the feed for each stage', fields: [eyebrow, title, text] },
  resources: { label: 'Guides & downloads', desc: 'Cards with PDF download links', fields: [eyebrow, title, list('items', 'Guides', ['tag', 'Tag'], ['t', 'Title'], ['img', 'Image', 'media'], ['file', 'PDF link (empty = visitors request it)', 'media'])] },
  gallery: { label: 'Image gallery', desc: 'Photo grid with lightbox', fields: [eyebrow, title, select('layout', 'Layout', 'Grid', 'Mosaic'), ...more, list('items', 'Images', ['url', 'Image', 'media'], ['cap', 'Caption'])] },
  faq: { label: 'FAQ', desc: 'Expandable questions and answers', fields: [eyebrow, title, text, list('items', 'Questions', ['q', 'Question'], ['a', 'Answer', 'area'])] },
  support: { label: 'Support contacts', desc: 'Hotline, email and visit request cards', fields: [t('phoneLabel', 'Phone label'), t('emailLabel', 'Email label'), t('emailNote', 'Email note'), t('visitLabel', 'Third card label'), t('visitTitle', 'Third card title'), t('visitNote', 'Third card note'), t('visitLink', 'Third card link')] },
  news: { label: 'Latest news', desc: 'Most recent published articles', fields: [bg, eyebrow, title, t('limit', 'Number of articles'), ...more] },
  newsIndex: { label: 'News index', desc: 'All articles with a featured story and filters', fields: [title, area('desc', 'Description'), t('perPage', 'Articles per page')] },
  contactCards: { label: 'Contact cards', desc: 'Phone, email and address from Settings', fields: [t('phoneLabel', 'Phone label'), t('emailLabel', 'Email label'), t('emailNote', 'Email note'), t('officeLabel', 'Office label')] },
  contact: { label: 'Contact form', desc: 'Enquiry form, with an optional map beside it', fields: [title, t('address', 'Map address', 'Leave empty to show the form without a map.'), t('followTitle', 'Social box title'), t('followText', 'Social box text')] },
  map: { label: 'Map', desc: 'Office location map', fields: [t('address', 'Address')] },
  cta: { label: 'Call to action', desc: 'Green banner with buttons', fields: [title, text, t('button1', 'Button 1'), t('button1Link', 'Button 1 link'), t('button2', 'Button 2'), t('button2Link', 'Button 2 link')] },
  jobs: { label: 'Open positions', desc: 'Positions from Careers, each linking to its apply page', fields: [eyebrow, title, text, area('empty', 'Message when nothing is open')] },
  richText: { label: 'Rich text', desc: 'Headings and paragraphs', fields: [title, area('body', 'Body', FORMAT)] },
};

export const blankSection = (type: SectionType, fields: Section['fields'] = {}): Section => ({
  id: 's' + Date.now() + Math.random().toString(36).slice(2, 6),
  type,
  enabled: true,
  fields: {
    ...Object.fromEntries(SECTION_TYPES[type].fields.map(f => [f.key, f.kind === 'list' ? [] : f.kind === 'select' ? f.options![0] : ''])),
    ...fields,
  },
});

/** Safe readers: page content is user-edited, so fields may be missing. */
export const str = (s: Section | undefined, key: string): string => {
  const v = s?.fields[key];
  return typeof v === 'string' ? v : '';
};
export const rows = (s: Section | undefined, key = 'items'): Row[] => {
  const v = s?.fields[key];
  return Array.isArray(v) ? v : [];
};
