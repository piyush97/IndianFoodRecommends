import Link from "next/link";

/**
 * One row of tappable chips that scrolls sideways on phones and wraps on wide screens, so a long
 * list of dishes or neighbourhoods costs one line of height above the ranked places.
 */
export function ChipRow({
  label,
  items,
}: {
  /** Names the navigation for screen readers, such as "Dishes in Delhi". */
  label: string;
  items: { href: string; name: string; count?: number }[];
}) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-step)] px-3 text-sm font-semibold whitespace-nowrap no-underline shadow-[inset_0_0_0_1.5px_var(--color-line)] hover:bg-cloth hover:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
            >
              {item.name}
              {item.count !== undefined && (
                <span className="font-normal text-muted tabular-nums">{item.count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
