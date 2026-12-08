import { cn } from "@/lib/utils";

interface PillOption<T extends string> {
  value: T;
  label: string;
}

interface PillSelectorProps<T extends string> {
  options: Array<PillOption<T>>;
  value: T;
  onChange: (value: T) => void;
}

export function PillSelector<T extends string>({ options, value, onChange }: PillSelectorProps<T>) {
  return (
    // flex-wrap, not a single row: the cash flow page now lists six presets,
    // which overflow a phone's width. Wrapping inside the border keeps every
    // pill reachable without a horizontal scroll, and changes nothing for
    // the shorter selectors that still fit on one line.
    <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-surface-1 p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              active ? "bg-surface-2 text-text-primary" : "text-text-muted hover:text-text-primary"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
