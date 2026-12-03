import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { boot } from './api/store';
import { ErrorBoundary, Failure } from './components/ErrorBoundary';
import { SiteLayout } from './components/layout';
import Order from './pages/Order';
import SitePage from './pages/SitePage';
import { CategoryPage, ProductPage } from './pages/catalogue';
import { ArticlePage } from './pages/news';
import { JobPage } from './pages/careers';
import './styles/base.css';
import './styles/site.css';

const Admin = lazy(() => import('./admin/Admin'));

const root = createRoot(document.getElementById('root')!);
const app = (
  <StrictMode>
    <BrowserRouter useTransitions={false}>
      <ErrorBoundary>
      <Routes>
        <Route path="/admin/*" element={<Suspense fallback={null}><Admin /></Suspense>} />
        <Route element={<SiteLayout />}>
          <Route path="products/category/:id" element={<CategoryPage />} />
          <Route path="products/:id" element={<ProductPage />} />
          <Route path="news/:id" element={<ArticlePage />} />
          <Route path="careers/:id" element={<JobPage />} />
          <Route path="order" element={<Order />} />
          <Route path="*" element={<SitePage />} />
        </Route>
      </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  </StrictMode>
);
boot().then(() => root.render(app), () => root.render(<Failure title="The website is not reachable" text="Please check your internet connection and reload the page." />));
