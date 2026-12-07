"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconSearch } from "./icons";

export type SelectOption = { value: string; label: string; hint?: string };

type Props = {
  /** Accessible name (and search placeholder), e.g. "Team". */
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** id for a visible <label htmlFor>. */
  id?: string;
  /** Adds a hidden input so the value is sent with a <form>. */
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  busy?: boolean;
  /** md: form field · sm: filter pill · xs: compact (tables). */
  size?: "md" | "sm" | "xs";
  /** Extra class on the button, e.g. a colour for the current status. */
  tone?: string;
  searchable?: boolean;
  invalid?: boolean;
};

/**
 * Styled replacement for <select> (native option lists can't be styled).
 * Listbox pattern: the button opens it; ↑ ↓ Home End move, Enter picks, Esc closes, typing filters
 * when searchable. The list is position: fixed under (or above) the button, so table cells and
 * dialogs with scrolling don't clip it.
 */
export function Select({ label, value, options, onChange, id, name, placeholder, disabled, busy, size = "md", tone = "", searchable = options.length > 8, invalid }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;

  const current = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const place = useCallback(() => {
    const b = btnRef.current?.getBoundingClientRect();
    if (!b) return;
    const width = Math.min(Math.max(b.width, 220), window.innerWidth - 16);
    const left = Math.min(Math.max(8, b.left), window.innerWidth - width - 8);
    const below = window.innerHeight - b.bottom - 8;
    const above = b.top - 8;
    const want = 340;
    if (below >= Math.min(want, 220) || below >= above) setPos({ left, top: b.bottom + 6, width, maxHeight: Math.min(want, below - 6) });
    else setPos({ left, bottom: window.innerHeight - b.top + 6, width, maxHeight: Math.min(want, above - 6) });
  }, []);

  function openList() {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    place();
    setOpen(true);
  }
  function close(focusButton = true) {
    setOpen(false);
    if (focusButton) btnRef.current?.focus();
  }
  function pick(o: SelectOption | undefined) {
    if (!o) return;
    close();
    if (o.value !== value) onChange(o.value);
  }

  useLayoutEffect(() => {
    if (!open) return;
    (searchable ? searchRef.current : listRef.current)?.focus();
  }, [open, searchable]);

  // Close on outside click; follow the button on scroll/resize.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !btnRef.current?.contains(t)) close(false);
    };
    const onMove = () => place();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);
  useEffect(() => setActive(0), [query]);

  function onKey(e: React.KeyboardEvent) {
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp" || k === "Home" || k === "End" || k === "Enter" || k === "Escape") e.preventDefault();
    if (k === "ArrowDown") setActive((a) => Math.min(shown.length - 1, a + 1));
    else if (k === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (k === "Home") setActive(0);
    else if (k === "End") setActive(shown.length - 1);
    else if (k === "Enter") pick(shown[active]);
    else if (k === "Escape") close();
    else if (k === "Tab") close(false);
    else if (!searchable && k.length === 1) {
      // Type-to-jump in short lists.
      const i = shown.findIndex((o) => o.label.toLowerCase().startsWith(k.toLowerCase()));
      if (i >= 0) setActive(i);
    }
  }
  const optId = (i: number) => `${uid}-o${i}`;

  return (
    <div className={`sel sel-${size}`}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={btnRef}
        id={id}
        type="button"
        className={`sel-btn ${open ? "sel-open" : ""} ${tone}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${label}: ${current?.label ?? placeholder ?? "none"}`}
        aria-invalid={invalid || undefined}
        aria-busy={busy || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openList();
          }
        }}
      >
        <span className={current ? "sel-value" : "sel-value sel-placeholder"}>{current?.label ?? placeholder ?? "Select"}</span>
        {current?.hint ? <span className="sel-count">{current.hint}</span> : null}
        <svg className="sel-chev" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && pos ? (
        <div ref={popRef} className="sel-pop" style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width }} onKeyDown={onKey}>
          {searchable ? (
            <label className="sel-search">
              <IconSearch size={15} />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${label.toLowerCase()}`}
                aria-label={`Search ${label.toLowerCase()}`}
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={shown.length ? optId(active) : undefined}
              />
            </label>
          ) : null}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            tabIndex={searchable ? -1 : 0}
            aria-activedescendant={!searchable && shown.length ? optId(active) : undefined}
            className="sel-list"
            style={{ maxHeight: Math.max(120, pos.maxHeight - (searchable ? 48 : 0)) }}
          >
            {shown.map((o, i) => {
              const selected = o.value === value;
              return (
                <li
                  key={o.value || "__empty"}
                  id={optId(i)}
                  data-i={i}
                  role="option"
                  aria-selected={selected}
                  className={`sel-opt ${i === active ? "sel-active" : ""} ${selected ? "sel-selected" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                >
                  <span className="sel-check" aria-hidden="true">
                    {selected ? <IconCheck size={14} /> : null}
                  </span>
                  <span className="sel-label">{o.label}</span>
                  {o.hint ? <span className="sel-count">{o.hint}</span> : null}
                </li>
              );
            })}
            {shown.length === 0 ? <li className="sel-empty">No match for “{query}”</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
