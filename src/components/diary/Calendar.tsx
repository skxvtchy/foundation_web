"use client";

import { SKIN_FEELS, addDays, fromKey, hasContent, toKey } from "@/lib/diary/model";
import type { EntryMap } from "@/lib/diary/store";
import { ChevronIcon } from "./icons";

const feelColor = (v: number | null | undefined) => SKIN_FEELS.find((f) => f.value === v)?.color;
const feelLabel = (v: number | null | undefined) => SKIN_FEELS.find((f) => f.value === v)?.label;

function dayLabel(key: string, entries: EntryMap, today: string) {
  const e = entries[key];
  const date = fromKey(key).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const bits = [key === today ? `Today, ${date}` : date];
  if (e?.skinFeel) bits.push(`skin ${feelLabel(e.skinFeel)}`);
  else if (hasContent(e)) bits.push("logged");
  return bits.join(", ");
}

/** The last seven days, today last. */
export function WeekStrip({
  entries,
  today,
  selected,
  onSelect,
}: {
  entries: EntryMap;
  today: string;
  selected: string;
  onSelect: (d: string) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <nav className="dy-week" aria-label="This week">
      {days.map((k) => {
        const e = entries[k];
        const color = feelColor(e?.skinFeel);
        const d = fromKey(k);
        return (
          <button
            key={k}
            type="button"
            className={`dy-week-day${k === selected ? " is-sel" : ""}${k === today ? " is-today" : ""}`}
            aria-current={k === selected ? "date" : undefined}
            aria-label={dayLabel(k, entries, today)}
            onClick={() => onSelect(k)}
          >
            <span className="dy-week-name">{d.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
            <span className="dy-week-num">{d.getDate()}</span>
            <span
              className={`dy-dot${hasContent(e) ? "" : " is-empty"}`}
              style={color ? { background: color } : undefined}
              aria-hidden
            />
          </button>
        );
      })}
    </nav>
  );
}

/** Month calendar with a dot per logged day, colored by skin feel. */
export function MonthCalendar({
  entries,
  today,
  selected,
  month,
  onMonth,
  onSelect,
}: {
  entries: EntryMap;
  today: string;
  selected: string;
  /** First day of the shown month, YYYY-MM-01. */
  month: string;
  onMonth: (m: string) => void;
  onSelect: (d: string) => void;
}) {
  const first = fromKey(month);
  const title = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  // Weeks start on Monday.
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null)];
  for (let i = 1; i <= daysIn; i++) cells.push(toKey(new Date(first.getFullYear(), first.getMonth(), i)));
  while (cells.length % 7) cells.push(null);
  const shift = (n: number) => onMonth(toKey(new Date(first.getFullYear(), first.getMonth() + n, 1)));
  const thisMonth = today.slice(0, 7) + "-01";
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" }));

  return (
    <section className="dy-card dy-cal" aria-labelledby="dy-cal-title">
      <div className="dy-cal-head">
        <h2 id="dy-cal-title" className="dy-card-title" aria-live="polite">
          {title}
        </h2>
        <div className="dy-cal-nav">
          <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>
            <ChevronIcon dir="left" />
          </button>
          <button type="button" aria-label="Next month" disabled={month >= thisMonth} onClick={() => shift(1)}>
            <ChevronIcon dir="right" />
          </button>
        </div>
      </div>
      <div className="dy-cal-grid" role="grid" aria-labelledby="dy-cal-title">
        <div role="row" className="dy-cal-row">
          {names.map((n, i) => (
            <span key={i} role="columnheader" className="dy-cal-name">
              {n}
            </span>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <div role="row" className="dy-cal-row" key={w}>
            {cells.slice(w * 7, w * 7 + 7).map((k, i) => {
              if (!k) return <span key={i} role="gridcell" className="dy-cal-cell is-blank" />;
              const e = entries[k];
              const color = feelColor(e?.skinFeel);
              const future = k > today;
              return (
                <span key={k} role="gridcell" className="dy-cal-cell">
                  <button
                    type="button"
                    className={`dy-cal-day${k === selected ? " is-sel" : ""}${k === today ? " is-today" : ""}${hasContent(e) ? " has-entry" : ""}`}
                    disabled={future}
                    aria-current={k === selected ? "date" : undefined}
                    aria-label={dayLabel(k, entries, today)}
                    onClick={() => onSelect(k)}
                  >
                    {fromKey(k).getDate()}
                    {hasContent(e) && <span className="dy-dot" style={color ? { background: color } : undefined} aria-hidden />}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <ul className="dy-legend" aria-label="Skin feel colors">
        {SKIN_FEELS.map((f) => (
          <li key={f.value}>
            <span className="dy-dot" style={{ background: f.color }} aria-hidden /> {f.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
