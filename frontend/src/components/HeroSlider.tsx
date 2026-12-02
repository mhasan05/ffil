import { useEffect, useRef, useState } from 'react';
import { rows, str } from '../api/sections';
import type { Row, Section } from '../api/types';
import { isVideo } from '../lib/format';
import { Eyebrow, SmartLink } from './ui';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/** One slide's background. The poster stays underneath, so a slow or broken video never leaves a blank hero. */
function SlideMedia({ slide, active, playing }: { slide: Row; active: boolean; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    if (active && playing) v.play().catch(() => { /* autoplay blocked: the poster stays */ });
    else v.pause();
  }, [active, playing]);
  const poster = slide.poster || (isVideo(slide.url) ? '' : slide.url);
  return (
    <div className={'hs-media' + (active ? ' on' : '')} aria-hidden="true">
      {poster && <img src={poster} alt="" />}
      {isVideo(slide.url) && !saveData() && (
        <video ref={ref} muted loop playsInline preload={active ? 'auto' : 'metadata'} poster={slide.poster || undefined}>
          {slide.small && <source src={slide.small} media="(max-width: 767px)" />}
          <source src={slide.url} />
        </video>
      )}
    </div>
  );
}

/** Full-width video/image slider. The active tab's progress bar is the timer: when it fills, the next slide shows. */
export function HeroSlider({ s }: { s: Section }) {
  const slides = rows(s, 'slides').filter(r => r.url || r.poster);
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState(() => new Set([0]));
  const [paused, setPaused] = useState(reducedMotion);
  const [visible, setVisible] = useState(true);
  const root = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!root.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  const n = slides.length;
  if (n === 0) return null;
  const cur = Math.min(at, n - 1);
  const go = (i: number) => {
    const to = (i + n) % n;
    setSeen(x => new Set(x).add(to));
    setAt(to);
  };
  const playing = !paused && visible;
  const upNext = (cur + 1) % n;
  const seconds = Math.min(60, Math.max(4, parseInt(str(s, 'seconds')) || 8));

  return (
    <section
      ref={root} className="hs" aria-roledescription="carousel" aria-label="Highlights"
      onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={e => {
        if (!touch.current || n < 2) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        const dy = e.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(cur + (dx < 0 ? 1 : -1));
      }}
    >
      {slides.map((x, i) => (seen.has(i) || i === upNext) && <SlideMedia key={i} slide={x} active={i === cur} playing={playing} />)}
      <div className="hs-shade" aria-hidden="true" />

      <div className="wrap hs-body">
        <div className="hs-copies">
          {slides.map((x, i) => {
            const Title = i === 0 ? 'h1' : 'h2';
            return (
              <div key={i} className={'hs-copy' + (i === cur ? ' on' : '')} inert={i !== cur}>
                {x.eyebrow && <Eyebrow light>{x.eyebrow}</Eyebrow>}
                <Title className="hs-title">{x.title}</Title>
                {x.desc && <p>{x.desc}</p>}
              </div>
            );
          })}
        </div>
        <div className="btn-row">
          {str(s, 'cta1') && <SmartLink to={str(s, 'cta1Link')} className="btn btn-green on-dark">{str(s, 'cta1')} <span aria-hidden="true">→</span></SmartLink>}
          {str(s, 'cta2') && <SmartLink to={str(s, 'cta2Link')} className="btn btn-ghost">{str(s, 'cta2')}</SmartLink>}
        </div>
      </div>

      {n > 1 && (
        <div className="wrap hs-nav">
          <div className="hs-tabs">
            {slides.map((x, i) => (
              <button key={i} type="button" className={i === cur ? 'on' : i < cur ? 'past' : ''} aria-label={`Show slide ${i + 1}: ${x.label || x.title}`} aria-current={i === cur || undefined} onClick={() => go(i)}>
                <span className="hs-bar">
                  {i === cur && <i key={cur} style={{ animationDuration: seconds + 's', animationPlayState: playing ? 'running' : 'paused' }} onAnimationEnd={() => go(cur + 1)} />}
                </span>
                <span className="hs-label"><b>{String(i + 1).padStart(2, '0')}</b>{x.label || x.title}</span>
              </button>
            ))}
          </div>
          <div className="hs-ctrl">
            <button type="button" aria-label="Previous slide" onClick={() => go(cur - 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
            <button type="button" aria-label={paused ? 'Play slides' : 'Pause slides'} onClick={() => setPaused(!paused)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={paused ? 'M8 5l11 7-11 7z' : 'M9 5v14M15 5v14'} /></svg></button>
            <button type="button" aria-label="Next slide" onClick={() => go(cur + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
          </div>
        </div>
      )}
    </section>
  );
}
