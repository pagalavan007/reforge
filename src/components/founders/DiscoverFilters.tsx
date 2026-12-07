import Form from "next/form";
import Link from "next/link";
import type { DirectoryFilterOptions } from "@/types/directory";
import { DISCOVER_PATH, hasActiveFilters, type DiscoverParams } from "./discover-params.mjs";
import "./discover.css";

type DiscoverFiltersProps = {
  params: DiscoverParams;
  /** Values that can return founders. Null when they could not be loaded; the form still works. */
  options: DirectoryFilterOptions | null;
};

/** Keeps the current value selectable even if it is not in the list (for example a hand-edited URL). */
function withCurrent(values: readonly string[], current: string): string[] {
  if (!current) return [...values];
  return values.some((value) => value.toLowerCase() === current.toLowerCase()) ? [...values] : [current, ...values];
}

function SelectField({
  id,
  name,
  label,
  anyLabel,
  values,
  current,
}: {
  id: string;
  name: string;
  label: string;
  anyLabel: string;
  values: readonly string[];
  current: string;
}) {
  const list = withCurrent(values, current);
  // Match the stored spelling when the URL differs only by case.
  const selected = list.find((value) => value.toLowerCase() === current.toLowerCase()) ?? "";
  return (
    <div className="rf-disc__field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={selected}>
        <option value="">{anyLabel}</option>
        {list.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Search box plus industry, state, city and stage filters. It is a plain GET form: submitting it reloads
 * /discover with the choices in the URL (and page reset to 1), so it works without client JavaScript and
 * every result view can be shared or bookmarked.
 */
export function DiscoverFilters({ params, options }: DiscoverFiltersProps) {
  const active = hasActiveFilters(params);
  return (
    <section className="rf-disc__filters" aria-label="Search and filter founders">
      <Form action={DISCOVER_PATH} className="rf-disc__form" role="search">
        <input type="hidden" name="mode" value="browse" />
        <div className="rf-disc__field rf-disc__field--search">
          <label htmlFor="rf-disc-q">Search founders and startups</label>
          <input
            id="rf-disc-q"
            name="q"
            type="search"
            defaultValue={params.q}
            maxLength={100}
            placeholder="Founder name, startup name or a keyword, e.g. payments"
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>

        <SelectField
          id="rf-disc-industry"
          name="industry"
          label="Industry"
          anyLabel="Any industry"
          values={options?.industries ?? []}
          current={params.industry}
        />
        <SelectField
          id="rf-disc-state"
          name="state"
          label="State"
          anyLabel="Any state"
          values={options?.states ?? []}
          current={params.state}
        />
        <SelectField
          id="rf-disc-city"
          name="city"
          label="City"
          anyLabel="Any city"
          values={options?.cities ?? []}
          current={params.city}
        />
        <SelectField
          id="rf-disc-stage"
          name="stage"
          label="Startup stage"
          anyLabel="Any stage"
          values={options?.stages ?? []}
          current={params.stage}
        />

        <div className="rf-disc__field">
          <label htmlFor="rf-disc-sort">Sort</label>
          <select id="rf-disc-sort" name="sort" defaultValue={params.sort}>
            <option value="">Directory order</option>
            <option value="relevance">Relevance to your profile</option>
          </select>
        </div>

        <div className="rf-disc__form-actions">
          <button type="submit" className="rf-btn rf-btn--primary rf-btn--md">
            <span className="rf-btn__label">Search</span>
          </button>
          {active && (
            <Link href={DISCOVER_PATH} className="rf-disc__clear">
              Clear all
            </Link>
          )}
        </div>
      </Form>

      {options === null && (
        <p className="rf-disc__note" role="status">
          The filter lists couldn’t be loaded, so only the search box is fully available right now.
        </p>
      )}
    </section>
  );
}
