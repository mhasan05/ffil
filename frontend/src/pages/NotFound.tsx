import { Link } from 'react-router';
import { photo } from '../api/catalogue';
import { str } from '../api/sections';
import { usePage } from '../api/selectors';
import { useSeo } from '../components/layout';

export default function NotFound() {
  const s = usePage('not-found').section('richText');
  useSeo('Page not found | Foster Feed Industries Ltd.', '', { noindex: true });
  return (
    <section className="nf">
      <div className="wrap cols center" style={{ '--min': '360px', '--gap': '48px' }}>
        <div className="stack" style={{ '--gap': '20px' }}>
          <span className="nf-code" aria-hidden="true">4<i>0</i>4</span>
          <h1 className="h2 xs">{str(s, 'title') || 'Page not found'}</h1>
          <p className="lead" style={{ maxWidth: 480 }}>{str(s, 'body')}</p>
          <div className="btn-row">
            <Link to="/" className="btn btn-green">Back to Home</Link>
            <Link to="/products" className="btn btn-outline">Browse Products</Link>
          </div>
        </div>
        <img className="house" style={{ aspectRatio: '4/3' }} src={photo('poultry2', 1200)} alt="" />
      </div>
    </section>
  );
}
