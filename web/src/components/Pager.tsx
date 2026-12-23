import { TablePagination } from '@mui/material';
import { PAGE_SIZES, type Pager } from '../hooks/usePager';

/** Footer for every list: page arrows plus a 10 / 15 / 20 rows selector. */
export function Pager({ pager, total }: { pager: Pager; total: number }) {
  return (
    <TablePagination
      component="div"
      count={total}
      page={Math.min(pager.page, Math.max(Math.ceil(total / pager.limit) - 1, 0))}
      rowsPerPage={pager.limit}
      rowsPerPageOptions={PAGE_SIZES}
      onPageChange={(_, p) => pager.setPage(p)}
      onRowsPerPageChange={(e) => pager.setLimit(Number(e.target.value))}
      labelRowsPerPage="Rows per page"
    />
  );
}
