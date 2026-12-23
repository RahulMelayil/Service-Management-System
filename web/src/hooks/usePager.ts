import { useState } from 'react';

export const PAGE_SIZES = [10, 15, 20];
const KEY = 'sd.pageSize';

const stored = () => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return PAGE_SIZES.includes(n) ? n : PAGE_SIZES[0];
  } catch {
    return PAGE_SIZES[0];
  }
};

/** Page + rows-per-page state for a list. The chosen size is remembered across pages and visits. */
export function usePager() {
  const [page, setPage] = useState(0);
  const [limit, setLimitState] = useState(stored);

  const setLimit = (n: number) => {
    setLimitState(n);
    setPage(0);
    try { localStorage.setItem(KEY, String(n)); } catch { /* private mode: just don't remember */ }
  };

  return { page, limit, setPage, setLimit, reset: () => setPage(0), query: `page=${page + 1}&limit=${limit}` };
}

export type Pager = ReturnType<typeof usePager>;
