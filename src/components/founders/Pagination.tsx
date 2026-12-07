import Link from "next/link";
import { discoverHref, type DiscoverParams } from "./discover-params.mjs";
import "./discover.css";

type PaginationProps = {
  params: DiscoverParams;
  page: number;
  totalPages: number;
};

/** Previous / Next with the current position. Links keep the search and filters in the URL. Hidden for a single page. */
export function Pagination({ params, page, totalPages }: PaginationProps) {
  if (totalPages <= 1) return null;
  const hasPrev = page > 1;
  const hasNext = page < totalPages;
  return (
    <nav className="rf-disc__pager" aria-label="Result pages">
      {hasPrev ? (
        <Link href={discoverHref(params, { page: page - 1 })} rel="prev" className="rf-disc__pager-link">
          <span aria-hidden="true">←</span> Previous
        </Link>
      ) : (
        <span className="rf-disc__pager-link is-disabled" aria-disabled="true">
          <span aria-hidden="true">←</span> Previous
        </span>
      )}
      <span className="rf-disc__pager-status">
        Page {page} of {totalPages}
      </span>
      {hasNext ? (
        <Link href={discoverHref(params, { page: page + 1 })} rel="next" className="rf-disc__pager-link">
          Next <span aria-hidden="true">→</span>
        </Link>
      ) : (
        <span className="rf-disc__pager-link is-disabled" aria-disabled="true">
          Next <span aria-hidden="true">→</span>
        </span>
      )}
    </nav>
  );
}
