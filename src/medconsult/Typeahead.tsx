import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { InfoDot, drugMarked } from "./DrugInfo";
import { ParenText } from "./EditableChip";

export type TypeaheadItem = {
  id: string;
  label: string;
  hint?: string;
  /** Вторая строка мельче: кратность и схема. */
  detail?: string;
  /** Третья строка ещё мельче: поле «прочее». */
  note?: string;
  name?: string;
  /** Схема, если запрос совпал с её примечанием. */
  scheme?: { dosage: string; frequency: string; duration: string; label: string };
  /** Карточка МНН, если в строку пишется торговое название. */
  parent?: string;
  /** Записанные: принятый зелёный, остальные красные. */
  tone?: "ok" | "wait";
};

export function Typeahead({
  value,
  onChange,
  items,
  onPick,
  onSubmitCustom,
  placeholder,
  idleLabel,
  disabled,
  emptyHint,
  inputClassName,
  clearOnPick = true,
  autoFocus,
  inline,
  focusNonce = 0,
  wrapLabels,
  fillOnArrow,
}: {
  value: string;
  onChange: (v: string) => void;
  items: TypeaheadItem[];
  onPick: (item: TypeaheadItem, how?: "click" | "enter" | "tab") => void;
  onSubmitCustom?: (raw: string) => void;
  placeholder?: string;
  idleLabel?: ReactNode;
  disabled?: boolean;
  emptyHint?: ReactNode;
  inputClassName?: string;
  /** Жалобы и лекарства очищают строку после выбора. Код МКБ остаётся в поле. */
  clearOnPick?: boolean;
  autoFocus?: boolean;
  /** Список под полем, а не поверх страницы. Для окна Ctrl+K. */
  inline?: boolean;
  /** Увеличьте число, чтобы вернуть курсор в поле. */
  focusNonce?: number;
  /** Назначения: строка с скобками переносится, а не обрезается. */
  wrapLabels?: boolean;
  /** Стрелки подставляют пункт списка в поле, список при этом не схлопывается. */
  fillOnArrow?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const [idx, setIdx] = useState(0);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lock = useRef<TypeaheadItem[] | null>(null);
  const queryBefore = useRef(value);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 240, maxH: 240 });

  useEffect(() => {
    if (lock.current) return;
    setIdx(0);
    setArmed(false);
  }, [items, value]);

  useEffect(() => {
    if (!focusNonce) return;
    inputRef.current?.focus();
  }, [focusNonce]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      if (!inputRef.current) return;
      const r = inputRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - r.bottom - 8;
      const spaceAbove = r.top - 8;
      const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
      const maxH = Math.max(96, Math.min(280, openUp ? spaceAbove : spaceBelow));
      setPos({
        top: openUp ? Math.max(8, r.top - maxH - 4) : r.bottom + 4,
        left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 220) - 8)),
        width: Math.max(r.width, 220),
        maxH,
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, items.length, value]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${idx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [idx, open]);

  function pick(item: TypeaheadItem, how: "click" | "enter" | "tab" = "click") {
    lock.current = null;
    onPick(item, how);
    if (clearOnPick) onChange("");
    setOpen(false);
  }

  function moveArrow(dir: 1 | -1) {
    const source = lock.current ?? items;
    if (!source.length) {
      setOpen(true);
      return;
    }
    if (fillOnArrow && !lock.current) {
      queryBefore.current = value;
      lock.current = items.slice();
    }
    const list = lock.current ?? items;
    let next = idx;
    if (!armed) next = list[0]?.id === "__as_is__" && list.length > 1 ? 1 : Math.min(Math.max(idx, 0), list.length - 1);
    else if (dir > 0) next = Math.min(idx + 1, list.length - 1);
    else next = Math.max(idx - 1, 0);
    setOpen(true);
    setArmed(true);
    setIdx(next);
    if (fillOnArrow && list[next]) {
      const label = list[next].label;
      onChange(label);
      requestAnimationFrame(() => inputRef.current?.setSelectionRange(label.length, label.length));
    }
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    const shown = lock.current ?? items;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (fillOnArrow) moveArrow(1);
      else {
        setOpen(true);
        setArmed(true);
        setIdx((i) => Math.min(i + 1, Math.max(items.length - 1, 0)));
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (fillOnArrow) moveArrow(-1);
      else {
        setOpen(true);
        setArmed(true);
        setIdx((i) => Math.max(i - 1, 0));
      }
      return;
    }
    if (e.key === "Escape" && lock.current) {
      e.preventDefault();
      lock.current = null;
      onChange(queryBefore.current);
      setArmed(false);
      setIdx(0);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (open && shown[idx]) pick(shown[idx], "enter");
      else if (value.trim() && onSubmitCustom) {
        lock.current = null;
        onSubmitCustom(value.trim());
        if (clearOnPick) onChange("");
        setOpen(false);
      } else if (shown[idx]) {
        setOpen(true);
        pick(shown[idx], "enter");
      }
      return;
    }
    if (e.key === "Tab" && open && shown[idx]) {
      e.preventDefault();
      pick(shown[idx], "tab");
      return;
    }
    if (e.key === " ") {
      // Список открыт — Chrome отдаёт пробел пункту, а не полю. Особенно в конце строки.
      if (!open || shown.length === 0) return;
      e.preventDefault();
      lock.current = null;
      const el = e.currentTarget;
      const start = el.selectionStart ?? value.length;
      const end = el.selectionEnd ?? value.length;
      const next = `${value.slice(0, start)} ${value.slice(end)}`;
      onChange(next);
      const caret = start + 1;
      requestAnimationFrame(() => el.setSelectionRange(caret, caret));
      return;
    }
  }

  const shownItems = lock.current ?? items;
  const showList = open && (shownItems.length > 0 || (!!value.trim() && !!emptyHint));
  const showIdle = !value && !!idleLabel && !focused;

  const list = (
    <div
      ref={listRef}
      style={inline ? { maxHeight: 320 } : { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH }}
      className={
        inline
          ? "mt-1 overflow-auto rounded-md border border-line bg-surface shadow-lg"
          : "fixed z-[80] overflow-auto rounded-md border border-line bg-surface shadow-lg"
      }
    >
      {shownItems.length === 0 && emptyHint ? (
        <div className="px-2 py-1.5 text-xs text-mute">{emptyHint}</div>
      ) : (
        <ul role="listbox">
          {shownItems.map((it, i) => {
            const marked = drugMarked(it.name || it.label);
            return (
              <li key={it.id} role="presentation">
                <div
                  data-idx={i}
                  className={`flex w-full items-start gap-1.5 px-2 py-1.5 text-sm ${
                    it.tone === "ok"
                      ? "bg-ok-soft text-ok"
                      : it.tone === "wait"
                        ? "bg-danger-soft text-danger"
                        : i === idx
                          ? "bg-teal-soft text-teal"
                          : "hover:bg-paper"
                  } ${i === idx ? "ring-2 ring-inset ring-teal" : ""} ${marked ? "border-l-2 border-l-teal" : ""}`}
                >
                  <button
                    type="button"
                    id={`ta-opt-${i}`}
                    role="option"
                    aria-selected={i === idx}
                    onMouseEnter={() => setIdx(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(it)}
                    className="flex min-w-0 flex-1 flex-col items-start text-left"
                  >
                    <span className={wrapLabels ? "w-full whitespace-normal" : "w-full truncate"}>
                      <ParenText text={it.label} />
                    </span>
                    {it.detail && (
                      <span className="w-full truncate text-[11px] leading-tight font-normal !text-mute">{it.detail}</span>
                    )}
                    {it.note && (
                      <span className="line-clamp-2 w-full text-[10px] leading-tight font-normal break-words !text-mute">{it.note}</span>
                    )}
                  </button>
                    {it.hint && (
                      <span className="mt-0.5 shrink-0 rounded bg-teal-soft px-1.5 text-[10px] font-semibold text-teal">
                        {it.hint}
                      </span>
                    )}
                  {marked ? <InfoDot query={it.name || it.label} /> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <div className="relative">
      <input
        ref={inputRef}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          lock.current = null;
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          setFocused(true);
          setOpen(true);
        }}
        onBlur={() => {
          setFocused(false);
          lock.current = null;
          setTimeout(() => setOpen(false), 180);
        }}
        onKeyDown={onKey}
        placeholder={showIdle ? "" : placeholder}
        className={inputClassName || `w-full rounded-md border border-line bg-paper px-2 py-1.5 text-sm ${showIdle ? "text-transparent caret-ink" : ""}`}
        autoComplete="off"
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={showList}
        aria-activedescendant={armed && showList && shownItems[idx] ? `ta-opt-${idx}` : undefined}
      />
      {showIdle && (
        <span className="pointer-events-none absolute inset-0 flex items-center truncate px-2 text-sm font-medium text-ink">
          {idleLabel}
        </span>
      )}
      {showList && (inline || typeof document === "undefined" ? list : createPortal(list, document.body))}
    </div>
  );
}
