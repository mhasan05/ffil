/** Any admin-managed page: finds it by URL and draws its visible sections. */
import { useLocation } from 'react-router';
import { isSignedIn } from '../api';
import { rows, str } from '../api/sections';
import { useDb } from '../api/store';
import type { Page } from '../api/types';
import { useSeo } from '../components/layout';
import { SectionView } from '../components/sections';
import NotFound from './NotFound';

const pageDesc = (p: Page) => {
  const lead = p.sections.find(s => s.enabled && ['hero', 'slider', 'newsIndex'].includes(s.type));
  return p.seoDesc || str(lead, 'desc') || rows(lead, 'slides')[0]?.desc || '';
};

export default function SitePage() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = useDb().pages.find(p => p.slug === path && p.id !== 'not-found' && p.id !== 'order');
  const shown = page && (page.status === 'Published' || isSignedIn()) ? page : undefined;
  useSeo(shown ? shown.seoTitle || shown.title : 'Page not found', shown ? pageDesc(shown) : '', { noindex: !shown || shown.status === 'Draft', image: str(shown?.sections.find(s => s.type === 'hero'), 'media') });
  if (!shown) return <NotFound />;
  return <>{shown.sections.filter(s => s.enabled).map((s, i) => <SectionView key={s.id} s={s} pageTitle={shown.title} first={i === 0} />)}</>;
}
