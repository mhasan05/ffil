import { Component, type ReactNode } from 'react';

export const Failure = ({ title, text }: { title: string; text: string }) => (
  <main className="nf" style={{ minHeight: '100dvh' }}>
    <div className="wrap stack" style={{ '--gap': '20px' }}>
      <img src="/assets/ffil-logo.png" alt="FFIL" style={{ height: 72, width: 'auto', alignSelf: 'flex-start' }} />
      <h1 className="h2">{title}</h1>
      <p className="lead" style={{ maxWidth: 520 }}>{text}</p>
      <div className="btn-row">
        <button type="button" className="btn btn-green" onClick={() => location.reload()}>Reload page</button>
        <a href="/" className="btn btn-outline">Back to Home</a>
      </div>
    </div>
  </main>
);

/** Shows a recovery screen instead of a blank page when something crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    return this.state.failed
      ? <Failure title="Something went wrong" text="Sorry, this page could not be shown. Please reload it. If the problem continues, go back to the home page." />
      : this.props.children;
  }
}
