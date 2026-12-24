import { Component, Suspense, type ReactNode } from 'react';

/** Holds a part of the app that loads when first needed. If it can't load, only that part is missing. */
export class Part extends Component<{ children: ReactNode; waiting?: ReactNode; onFail?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail?.(); }
  render() {
    const { children, waiting = null } = this.props;
    return this.state.failed ? waiting : <Suspense fallback={waiting}>{children}</Suspense>;
  }
}
