/** Upper bound on pages fetched, so a misbehaving server cannot make us loop forever. */
export const MAX_PAGES = 1000;

/**
 * Fetches every page of a paged list. The archive API numbers pages from 0.
 * Stops at the first page that has fewer rows than `pageSize`.
 * @param fetchPage - Fetches one page by its 0-based number.
 * @param pageSize - The page size passed to `fetchPage`.
 * @returns All rows, in page order.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number, pageSize: number) => Promise<readonly T[]>,
  pageSize: number,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const pageRows = await fetchPage(page, pageSize);
    rows.push(...pageRows);
    if (pageRows.length < pageSize) {
      break;
    }
  }
  return rows;
}
