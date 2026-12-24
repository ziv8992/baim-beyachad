"use client";

// A Hebrew date-range picker for one availability window: Hebrew month and day
// names, week starts on Sunday, right-to-left, dates shown as day/month/year.
import { useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { he } from "react-day-picker/locale";
import "react-day-picker/style.css";

type Value = { start: string; end: string }; // YYYY-MM-DD, or "" when not chosen

type Props = {
  id: string;
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  /** First day that can be picked (YYYY-MM-DD). */
  minDate: string;
  errors?: { start?: string; end?: string };
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Local date -> YYYY-MM-DD. */
const toIso = (d: Date | undefined) => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : "");
/** YYYY-MM-DD -> local midnight. */
const parseISO = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const toDate = (iso: string) => (iso ? parseISO(iso) : undefined);
/** 01/05/2027 */
export const showDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

export function DateRangeField({ id, label, value, onChange, minDate, errors = {} }: Props) {
  const [open, setOpen] = useState(!value.start);
  const selected: DateRange | undefined = value.start ? { from: toDate(value.start), to: toDate(value.end) } : undefined;
  const errorText = [errors.start, errors.end].filter(Boolean);
  const errorId = `${id}-error`;

  function select(range: DateRange | undefined) {
    const start = toIso(range?.from);
    // One click gives from = to: that's only a start so far.
    const end = range?.to && toIso(range.to) !== start ? toIso(range.to) : "";
    onChange({ start, end });
    if (start && end) setOpen(false);
  }

  const summary = value.start
    ? value.end
      ? `${showDate(value.start)} – ${showDate(value.end)}`
      : `${showDate(value.start)} – בחרו תאריך סיום`
    : "בחירת תאריכים";

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="font-medium">{label}</span>
      <button
        type="button"
        id={id}
        aria-expanded={open}
        aria-controls={`${id}-calendar`}
        aria-labelledby={`${id}-label ${id}`}
        aria-invalid={errorText.length > 0 || undefined}
        aria-describedby={errorText.length ? errorId : undefined}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-12 items-center justify-between gap-2 rounded-2xl border bg-white px-4 text-start text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 ${
          errorText.length ? "border-red-600" : "border-slate-300"
        } ${value.start ? "text-slate-900" : "text-slate-500"}`}
      >
        <span dir="auto">{summary}</span>
        <span aria-hidden className="text-slate-500">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div
          id={`${id}-calendar`}
          className="date-range-panel self-start rounded-xl border border-slate-200 bg-white p-2"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <p className="px-2 pt-1 text-sm text-slate-600">
            {value.start && !value.end ? "עכשיו בחרו את תאריך הסיום" : "בחרו תאריך התחלה ואז תאריך סיום"}
          </p>
          <DayPicker
            mode="range"
            locale={he}
            dir="rtl"
            weekStartsOn={0}
            selected={selected}
            onSelect={select}
            resetOnSelect
            disabled={{ before: parseISO(minDate) }}
            captionLayout="dropdown"
            startMonth={parseISO(minDate)}
            endMonth={new Date(parseISO(minDate).getFullYear() + 2, 11)}
            defaultMonth={toDate(value.start) ?? parseISO(minDate)}
          />
        </div>
      )}

      {errorText.length > 0 && (
        <p id={errorId} className="text-sm font-medium text-red-700">{errorText.join(" ")}</p>
      )}
    </div>
  );
}
