import { Fragment, type ReactNode } from 'react';

/** Inline marks: **bold**, *italic*, [label](url), ![alt](url). Rendered as React nodes, never as raw HTML. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /!\[([^\]]*)\]\((\S+?)\)|\[([^\]]+)\]\((\S+?)\)|\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    out.push(text.slice(last, m.index));
    const key = m.index;
    if (m[2]) out.push(<img key={key} src={m[2]} alt={m[1]} className="photo" loading="lazy" />);
    else if (m[4]) out.push(/^(https?:|mailto:|tel:|\/)/i.test(m[4]) ? <a key={key} href={m[4]}>{m[3]}</a> : m[3]);
    else if (m[5]) out.push(<strong key={key}>{m[5]}</strong>);
    else out.push(<em key={key}>{m[6]}</em>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

/** Article and rich-text body: blank line = new block, "## " heading, "> " quote, "- " list. */
export function Prose({ text }: { text: string }) {
  return <>{text.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map((b, i) => {
    if (b.startsWith('## ')) return <h2 key={i}>{inline(b.slice(3))}</h2>;
    if (b.startsWith('> ')) {
      const [quote, by] = b.replace(/^> ?/gm, '').split(/ — (?=[^—]*$)/);
      return <blockquote key={i}>{inline(quote)}{by && <cite>— {by}</cite>}</blockquote>;
    }
    if (/^(- .*(\n|$))+$/.test(b)) return <ul key={i}>{b.split('\n').map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
    return <p key={i}>{b.split('\n').map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
  })}</>;
}
