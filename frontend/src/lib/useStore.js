import { useEffect, useReducer } from 'react';
import NS from './store';

/** Re-renders the component whenever the shop store changes. */
export default function useStore() {
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => { const off = NS.onChange(bump); NS.ready.then(bump); return off; }, []);
  return NS;
}
