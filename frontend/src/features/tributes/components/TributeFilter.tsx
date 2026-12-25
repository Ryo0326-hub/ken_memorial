import type { AuthorFilter } from "../api";

const options = [["all", "All"], ["false", "Named"], ["true", "Anonymous"]] as const;

/** Expose the three visibility queries as a single keyboard selection. */
export function TributeFilter({ value, onChange }: { value: AuthorFilter; onChange: (value: AuthorFilter) => void }) {
  return (
    <div className="wall-filter" role="radiogroup" aria-label="Filter tributes by author visibility">
      {options.map(([key, text]) => (
        <label key={key}>
          <input type="radio" name="visibility" value={key} checked={value === key} onChange={() => onChange(key)} />
          <span>{text}</span>
        </label>
      ))}
    </div>
  );
}
