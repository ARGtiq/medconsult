import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LiveTextarea } from "./StudyCard";
import {
  composeAnamnesis,
  composeVitae,
  emptyAnamnesis,
  emptyVitae,
  normalizeAnamnesis,
  normalizeVitae,
  cloneVitae,
  withRemoved,
  risksDenied,
  DEV_PRESETS,
  OCC_PRESETS,
  INFECTION_PRESETS,
  HERITAGE_PRESETS,
  TRANSFUSION_PRESETS,
  RELATED_PRESETS,
  SPECIALIST_PRESETS,
  type AnamnesisDraft,
  type VitaeDraft,
  type VitaeItem,
} from "./anamnesisChips";
import { useTemplates, addSurgeryPreset, type VitaePreset } from "./data/templates";
import { diseaseHasBody, diseaseKey, findDisease, listDiseases, rememberDisease, type Disease } from "./diseases";
import { InfoDot, drugMarked } from "./DrugInfo";
import { searchAllergy, searchDrugs } from "./live";
import { store as legacy } from "@/legacy/lib/store";
import { isBuiltinGroupLabel, looksLikeDrugGroup } from "@/legacy/data/drugSafety";
import { useAppStore } from "./store";
import { Typeahead } from "./Typeahead";
import { FieldControl } from "./StudyCard";
import { EditableChips } from "./EditableChip";

/** «1,5» или диапазон «1-2». */
function cleanSpanAmount(raw: string) {
  const v = raw.replace(/\./g, ",").replace(/[–—]/g, "-");
  let out = "";
  let hyphen = false;
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") {
      out += ch;
      continue;
    }
    const side = out.slice(out.lastIndexOf("-") + 1);
    if (ch === "," && side && !side.includes(",") && !side.endsWith(",")) {
      out += ch;
      continue;
    }
    if (ch === "-" && !hyphen && out && !out.endsWith(",") && !out.endsWith("-")) {
      out += "-";
      hyphen = true;
    }
  }
  return out.slice(0, 11);
}

function QuietInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <input
      value={text}
      placeholder={placeholder}
      className={className}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        if (timer.current) clearTimeout(timer.current);
        if (text !== value) onChange(text);
      }}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => onChange(next), 420);
      }}
    />
  );
}
import {
  fillVitaeTemplate,
  templateDefaults,
  vitaeDefaultKey,
  vitaeDraftTouched,
  vitaeTemplates,
  visibleVitaeFields,
  type VitaeTemplate,
} from "./vitaeTemplates";

function ChipRow({
  label,
  options,
  value,
  onChange,
  fallback = "",
  compact = false,
}: {
  label: string;
  options: { id: string; text: string }[];
  value: string;
  onChange: (id: string) => void;
  fallback?: string;
  compact?: boolean;
}) {
  const shown = value || fallback;
  const size = compact ? "text-[10px]" : "text-xs";
  return (
    <div className="mt-1">
      {label ? <div className={`${size} font-semibold text-ink`}>{label}</div> : null}
      <div className="mt-1 flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(shown === o.id ? "" : o.id)}
            className={`rounded-full px-2 py-0.5 ${size} ${
              shown === o.id ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
            }`}
          >
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

function DoneBar({ sentence, onDone, preview = true }: { sentence: string; onDone: () => void; preview?: boolean }) {
  return (
    <div className="mt-2">
      {preview ? (
        sentence ? (
          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-soft">{sentence}</p>
        ) : (
          <p className="text-xs text-mute">Собери фразу чипами — потом станет обычным текстом.</p>
        )
      ) : null}
      <button
        type="button"
        className={`mt-1.5 text-[11px] font-medium ${sentence ? "rounded-md bg-teal px-2 py-1 text-paper" : "text-teal"}`}
        onClick={onDone}
      >
        {sentence ? "готово — как текст" : "править как текст"}
      </button>
    </div>
  );
}

function drugNameOnly(raw: string) {
  const t = raw.trim();
  const cut = t.split(/\s+\d+(?:[.,]\d+)?\s*(?:мг|г|мл|мкг|ме|ед|таб)\b/i)[0] || t;
  return cut.trim() || t;
}

function groupKnown(name: string) {
  const n = name.trim().toLowerCase();
  if (!n) return false;
  try {
    return Object.values(legacy.getCustomGroups() || {}).some(
      (g) => String((g as { label?: string }).label || "").trim().toLowerCase() === n,
    );
  } catch {
    return false;
  }
}

function ensureGroup(name: string) {
  const label = name.trim();
  if (!label || groupKnown(label)) return;
  try {
    legacy.saveCustomGroup("", { label, drugs: [] });
  } catch {
    /* */
  }
}

function drugKnown(name: string) {
  const n = name.trim().toLowerCase();
  if (!n) return false;
  try {
    return !!legacy.getDrugInfo(name);
  } catch {
    return false;
  }
}

function SaveKind({ name, onPick }: { name: string; onPick: (kind: "drug" | "group" | "text") => void }) {
  return (
    <div className="mt-1 rounded-md border border-line bg-paper px-2 py-1">
      <div className="text-[11px] text-ink-soft">«{name}» нет в базе. Что это?</div>
      <div className="mt-1 flex flex-wrap gap-1">
        <button type="button" className="rounded-full bg-teal-soft px-2 py-0.5 text-[11px] text-teal" onClick={() => onPick("drug")}>
          препарат
        </button>
        <button type="button" className="rounded-full bg-teal-soft px-2 py-0.5 text-[11px] text-teal" onClick={() => onPick("group")}>
          группа
        </button>
        <button type="button" className="rounded-full border border-line px-2 py-0.5 text-[11px]" onClick={() => onPick("text")}>
          только сюда
        </button>
      </div>
    </div>
  );
}

function rememberDrug(raw: string) {
  const name = drugNameOnly(raw);
  if (!name) return;
  try {
    if (!legacy.getDrugInfo(name)) legacy.saveDrugInfo({ name });
  } catch {
    /* */
  }
}

function storeGroup(name: string) {
  if (!name.trim() || groupKnown(name) || isBuiltinGroupLabel(name)) return;
  ensureGroup(name);
}

function kindOfHit(label: string, hint?: string): "drug" | "group" | "brand" {
  if (hint === "торговое") return "brand";
  if (groupKnown(label) || isBuiltinGroupLabel(label) || looksLikeDrugGroup(label)) return "group";
  return "drug";
}

function AboutDot({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  const hoverOn = useAppStore((s) => s.settings.infoOnHover);
  const [hover, setHover] = useState(false);
  return (
    <>
      <button
        type="button"
        className="inline-flex size-4 items-center justify-center rounded-full bg-teal text-[10px] font-bold text-paper"
        title="описание"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        i
      </button>
      {hoverOn && hover && (
        <span className="max-w-xs rounded-md border border-line bg-surface px-2 py-1 text-[11px] shadow">{text}</span>
      )}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/30 p-3 sm:items-center" onClick={() => setOpen(false)}>
            <div className="w-full max-w-md rounded-xl border border-line bg-surface p-3" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex items-center justify-between">
                <div className="font-medium">{title}</div>
                <button type="button" className="text-sm text-mute" onClick={() => setOpen(false)}>
                  закрыть
                </button>
              </div>
              <div className="text-sm leading-relaxed">{text}</div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function DiseaseDot({ name }: { name: string }) {
  const info = findDisease(name);
  const hoverOn = useAppStore((s) => s.settings.infoOnHover);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  if (!diseaseHasBody(info) || !info) return null;
  return (
    <>
      <button
        type="button"
        className="inline-flex size-4 items-center justify-center rounded-full bg-teal text-[10px] font-bold text-paper"
        title="карточка болезни"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        i
      </button>
      {hoverOn && hover && (
        <span className="max-w-xs rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-ink shadow">
          {[info.classification, info.diagnosis, info.treatment, info.prevention, info.extra].filter(Boolean).join(" · ")}
        </span>
      )}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/30 p-3 sm:items-center" onClick={() => setOpen(false)}>
            <div className="max-h-[80vh] w-full max-w-md overflow-auto rounded-xl border border-line bg-surface p-3" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex items-center justify-between">
                <div className="font-medium">{info.name}</div>
                <button type="button" className="text-sm text-mute" onClick={() => setOpen(false)}>
                  закрыть
                </button>
              </div>
              <DiseaseRows info={info} />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function DiseaseRows({ info }: { info: Disease }) {
  const rows = [
    ["классификация", info.classification],
    ["диагностика", info.diagnosis],
    ["лечение", info.treatment],
    ["профилактика", info.prevention],
    ["дополнительно", info.extra],
  ];
  return (
    <div className="space-y-1.5">
      {rows.map(([label, value]) =>
        value?.trim() ? (
          <div key={label} className="rounded-md bg-paper px-2 py-1.5">
            <div className="text-[10px] tracking-wide text-mute uppercase">{label}</div>
            <div className="text-sm">{value}</div>
          </div>
        ) : null,
      )}
    </div>
  );
}

function PresetPicker({
  presets,
  selected,
  onChange,
  yearAlways,
  onRemember,
  disease,
  suggest,
  compact = false,
}: {
  presets: VitaePreset[];
  selected: VitaeItem[];
  onChange: (next: VitaeItem[]) => void;
  yearAlways?: boolean;
  onRemember?: (label: string) => void;
  disease?: boolean;
  /** Подсказывать названия из базы, пока печатаешь. */
  suggest?: boolean;
  compact?: boolean;
}) {
  const [custom, setCustom] = useState("");
  const size = compact ? "text-[10px]" : "text-xs";
  const sorted = useMemo(
    () => [...presets].sort((a, b) => a.label.localeCompare(b.label, "ru", { sensitivity: "base" })),
    [presets],
  );
  function toggle(p: VitaePreset) {
    const has = selected.some((s) => s.id === p.id);
    if (has) onChange(selected.filter((s) => s.id !== p.id));
    else onChange([...selected, { id: p.id, label: p.label, date: "" }]);
  }
  function setDate(id: string, date: string) {
    onChange(selected.map((s) => (s.id === id ? { ...s, date } : s)));
  }
  const customSelected = selected.filter((s) => !presets.some((p) => p.id === s.id));
  const suggestions = useMemo(() => {
    if (!suggest) return [];
    const q = custom.trim().toLowerCase();
    if (q.length < 1) return [];
    const seen = new Set<string>();
    const rows: { id: string; label: string }[] = [];
    const add = (id: string, label: string) => {
      const key = label.trim().toLowerCase();
      if (!key || seen.has(key) || !key.includes(q)) return;
      if (selected.some((s) => s.id === id || s.label.toLowerCase() === key)) return;
      seen.add(key);
      rows.push({ id, label: label.trim() });
    };
    presets.forEach((p) => add(p.id, p.label));
    if (disease) listDiseases().forEach((d) => add(diseaseKey(d.name), d.name));
    return rows.slice(0, 8);
  }, [suggest, custom, presets, selected, disease]);
  function addNamed(label: string, id?: string) {
    const key = label.trim().toLowerCase();
    if (!key) return;
    const preset = presets.find((p) => p.id === id || p.label.toLowerCase() === key);
    if (preset) {
      if (!selected.some((s) => s.id === preset.id)) onChange([...selected, { id: preset.id, label: preset.label, date: "" }]);
    } else if (!selected.some((s) => s.label.toLowerCase() === key)) {
      onChange([...selected, { id: `c_${Date.now()}`, label: label.trim() }]);
      onRemember?.(label.trim());
    }
    setCustom("");
  }
  return (
    <div className="mt-1">
      <div className="flex flex-wrap gap-1">
        {customSelected.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onChange(selected.filter((x) => x.id !== s.id))}
            className={`rounded-full bg-teal-soft px-2 py-0.5 ${size} font-medium text-teal`}
            title="Свой пункт. Нажми, чтобы убрать"
          >
            {s.label}
          </button>
        ))}
        {sorted.map((p) => {
          const on = selected.some((s) => s.id === p.id);
          return (
            <span key={p.id} className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => toggle(p)}
                className={`rounded-full px-2 py-0.5 ${size} ${
                  on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
                }`}
              >
                {p.label}
              </button>
              {disease ? <DiseaseDot name={p.label} /> : null}
              {p.about?.trim() ? <AboutDot title={p.label} text={p.about} /> : null}
            </span>
          );
        })}
      </div>
      {selected.map((s) => {
        const preset = presets.find((p) => p.id === s.id);
        const showDate = yearAlways || preset?.needsDate || Boolean(s.date);
        if (!showDate && !yearAlways) return null;
        return (
          <div key={s.id} className="mt-1">
            {showDate && (
              <label className={`flex items-center gap-2 ${size}`}>
                <span className="text-ink-soft">{s.label}</span>
                <input
                  value={s.date || ""}
                  onChange={(e) => setDate(s.id, e.target.value)}
                  placeholder={yearAlways ? "год" : preset?.emptyDateText ? `пусто = ${preset.emptyDateText}` : "год или дата, можно пусто"}
                  className={`w-44 rounded-md border border-line bg-paper px-1.5 py-0.5 ${size}`}
                />
              </label>
            )}
            {yearAlways && (
              <div className={`mt-0.5 ${s.noteOn ? "" : "opacity-50"}`}>
                <button
                  type="button"
                  className="text-[11px] text-teal"
                  onClick={() => onChange(selected.map((x) => (x.id === s.id ? { ...x, noteOn: !x.noteOn } : x)))}
                >
                  + примечание
                </button>
                {s.noteOn && (
                  <QuietInput
                    value={s.note || ""}
                    onChange={(note) => onChange(selected.map((x) => (x.id === s.id ? { ...x, note } : x)))}
                    placeholder="примечание к операции"
                    className={`mt-0.5 w-full rounded-md border border-line bg-paper px-2 py-1 ${size}`}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className="mt-1">
        {suggest ? (
          <Typeahead
            value={custom}
            onChange={setCustom}
            items={suggestions}
            onPick={(it) => addNamed(it.label, it.id)}
            onSubmitCustom={(raw) => addNamed(raw)}
            placeholder="из базы или своё + Enter"
            emptyHint={custom.trim() ? "Enter — добавить своё" : undefined}
            inputClassName={`w-full rounded-md border border-line bg-paper px-2 py-1 ${size}`}
          />
        ) : (
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && custom.trim()) {
                e.preventDefault();
                addNamed(custom.trim());
              }
            }}
            placeholder="своё + Enter"
            className={`min-w-0 w-full flex-1 rounded-md border border-line bg-paper px-2 py-1 ${size}`}
          />
        )}
      </div>
    </div>
  );
}

function HoldText({
  value,
  onCommit,
  placeholder,
  className,
  multiline,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
}) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  const bind = {
    value: text,
    placeholder,
    className,
    onFocus: () => {
      focused.current = true;
    },
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
    onBlur: () => {
      focused.current = false;
      if (text !== value) onCommit(text);
    },
  };
  return multiline ? <textarea {...bind} rows={2} /> : <input {...bind} />;
}

function VitaeSection({
  id,
  title,
  omitted,
  onOmit,
  onRemove,
  children,
}: {
  id: string;
  title: string;
  omitted: boolean;
  onOmit: (id: string, hide: boolean) => void;
  onRemove?: (id: string) => void;
  children: ReactNode;
}) {
  return (
    <div className={omitted ? "opacity-60" : ""}>
      <div className="mt-1.5 flex items-start gap-1">
        <button
          type="button"
          onClick={() => onOmit(id, !omitted)}
          title={omitted ? "Вернуть в протокол" : "Скрыть в протоколе"}
          className={`text-left text-xs font-semibold ${omitted ? "text-mute line-through" : "text-ink"}`}
        >
          {title}
          {omitted ? " · нет в протоколе" : ""}
        </button>
        {onRemove ? (
          <button
            type="button"
            className="ml-auto text-[11px] text-mute"
            title="Убрать пункт из шаблона"
            onClick={() => onRemove(id)}
          >
            ×
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function allergyGroups(): string[] {
  const labels: string[] = [];
  try {
    Object.values(legacy.getCustomGroups() || {}).forEach((g) => {
      const label = String((g as { label?: string }).label || "").trim();
      if (label && !labels.some((x) => x.toLowerCase() === label.toLowerCase())) labels.push(label);
    });
  } catch {
    /* */
  }
  return labels;
}

function GroupMarks({ selected, onToggle }: { selected: string[]; onToggle: (name: string) => void }) {
  const groups = useMemo(() => allergyGroups(), []);
  if (!groups.length) return null;
  return (
    <div className="mt-1">
      <div className="text-[10px] tracking-wide text-mute uppercase">группы</div>
      <div className="mt-1 flex flex-wrap gap-1">
        {groups.map((g) => {
          const on = selected.some((s) => s.toLowerCase() === g.toLowerCase());
          return (
            <button
              key={g}
              type="button"
              onClick={() => onToggle(g)}
              className={`rounded-full px-2 py-0.5 text-[11px] ${
                on ? "bg-teal-soft font-medium text-teal" : "border border-dashed border-line bg-paper text-ink-soft"
              }`}
            >
              {g}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function toggleNamed(items: string[], name: string) {
  const has = items.some((s) => s.toLowerCase() === name.toLowerCase());
  return has ? items.filter((s) => s.toLowerCase() !== name.toLowerCase()) : [...items, name];
}

function BlockLabel({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="mt-1.5">
      <div className="text-xs font-semibold text-ink">{label}</div>
      {hint ? <div className="text-[10px] text-ink-soft">{hint}</div> : null}
    </div>
  );
}

function VitaeField({
  label,
  children,
  omitted,
  onToggleOmit,
  dim,
  onLabel,
}: {
  label: string;
  children: ReactNode;
  omitted?: boolean;
  onToggleOmit?: () => void;
  dim?: boolean;
  onLabel?: () => void;
}) {
  return (
    <div className={`mt-1.5 rounded-md border border-line bg-paper px-2 py-1 ${omitted || dim ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={`text-left text-xs leading-none font-medium ${omitted ? "text-mute line-through" : "text-ink-soft"}`}
          onClick={onToggleOmit}
          title={omitted ? "Вернуть в протокол" : "Скрыть в протоколе"}
        >
          {label}
          {omitted ? " · нет в протоколе" : ""}
        </button>
        {onLabel ? (
          <button type="button" className="text-[10px] text-teal" onClick={onLabel}>
            {dim ? "в текст" : "в тексте"}
          </button>
        ) : null}
      </div>
      <div className="mt-1 text-sm leading-snug text-ink">{children}</div>
    </div>
  );
}

function MedNotes({
  items,
  notes,
  onNote,
}: {
  items: string[];
  notes?: Record<string, string>;
  onNote?: (name: string, value: string | null) => void;
}) {
  if (!onNote || !items.length) return null;
  const map = notes || {};
  return (
    <div className="mt-1 space-y-1">
      {items.map((name) => {
        const on = Object.prototype.hasOwnProperty.call(map, name);
        if (!on) {
          return (
            <button key={name} type="button" className="block text-[11px] text-teal" onClick={() => onNote(name, "")}>
              {name}: +примечание
            </button>
          );
        }
        return (
          <div key={name} className="flex items-center gap-1">
            <span className="max-w-28 shrink-0 truncate text-[11px] text-mute">{name}</span>
            <input
              value={map[name] || ""}
              onChange={(e) => onNote(name, e.target.value)}
              placeholder="примечание"
              className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-0.5 text-xs"
            />
            <button type="button" className="text-xs text-mute" title="Убрать примечание" onClick={() => onNote(name, null)}>
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}

function ChipList({
  label,
  items,
  onChange,
  allergy,
  placeholder,
  notes,
  onNote,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  allergy?: boolean;
  placeholder: string;
  notes?: Record<string, string>;
  onNote?: (name: string, value: string | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const open = items.length > 0 || adding;
  const hits = useMemo(() => {
    if (q.trim().length < 2) return [] as { id: string; label: string; hint?: string; name?: string }[];
    if (allergy) return searchAllergy(q);
    return searchDrugs(q)
      .slice(0, 10)
      .map((h) => {
        const label = h.via === "торговое" && h.writeAs ? h.writeAs : h.name;
        return { id: `${label}|${h.via}`, label, hint: h.via, name: label };
      });
  }, [allergy, q]);
  function commitNamed(name: string, kind?: "drug" | "group" | "text" | "brand") {
    const resolved = kind || kindOfHit(name);
    if (resolved === "drug") rememberDrug(name);
    else if (resolved === "group") storeGroup(name);
    else if (resolved === "ask") {
      if (groupKnown(name) || isBuiltinGroupLabel(name) || looksLikeDrugGroup(name)) storeGroup(name);
      else if (drugKnown(name)) rememberDrug(name);
    }
    setAdding(true);
    if (!items.includes(name)) onChange([...items, name]);
    setQ("");
    setPending(null);
  }
  const chip = (on: boolean) =>
    `rounded-full px-2 py-0.5 text-xs ${on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"}`;
  return (
    <div className="mt-1">
      {label ? <div className="text-xs font-semibold text-ink">{label}</div> : null}
      <div className={`flex flex-wrap gap-1 ${label ? "mt-1" : ""}`}>
        <button
          type="button"
          className={chip(!open)}
          onClick={() => {
            setAdding(false);
            if (items.length) onChange([]);
          }}
        >
          отрицает
        </button>
        <button type="button" className={chip(open)} onClick={() => setAdding(true)}>
          есть
        </button>
      </div>
      {open ? (
        <div className="mt-1">
          {items.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {items.map((t) => (
                <span key={t} className="inline-flex items-center gap-0.5 rounded-full bg-teal-soft px-2 py-0.5 text-xs font-medium text-teal">
                  <button type="button" title="Нажми, чтобы убрать" onClick={() => onChange(items.filter((x) => x !== t))}>
                    {t}
                  </button>
                  <InfoDot query={t} />
                </span>
              ))}
            </div>
          ) : null}
          <div className="mt-1">
            <Typeahead
              value={q}
              onChange={setQ}
              items={hits}
              onPick={(it) => commitNamed(it.label, kindOfHit(it.label, it.hint))}
              onSubmitCustom={(raw) => {
                const hit = hits.find((h) => h.label.toLowerCase() === raw.toLowerCase() || (h.name || "").toLowerCase() === raw.toLowerCase());
                if (hit) commitNamed(hit.label, kindOfHit(hit.label, hit.hint));
                else if (groupKnown(raw) || isBuiltinGroupLabel(raw) || looksLikeDrugGroup(raw)) commitNamed(raw, "group");
                else if (drugKnown(raw)) commitNamed(raw, "drug");
                else setPending(raw);
              }}
              placeholder={placeholder}
              emptyHint={q.trim().length >= 2 ? "Enter — выбрать, что это" : undefined}
              inputClassName="w-full rounded-md border border-line bg-paper px-2 py-1 text-xs"
            />
            {pending ? (
              <SaveKind
                name={pending}
                onPick={(kind) => commitNamed(pending, kind)}
              />
            ) : null}
          </div>
          <MedNotes items={items} notes={notes} onNote={onNote} />
        </div>
      ) : null}
      {allergy && open ? (
        <GroupMarks selected={items} onToggle={(name) => { setAdding(true); onChange(toggleNamed(items, name)); }} />
      ) : null}
    </div>
  );
}

function CardFill({
  label,
  items,
  onChange,
  allergy,
  placeholder,
  notes,
  onNote,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  allergy?: boolean;
  placeholder: string;
  notes?: Record<string, string>;
  onNote?: (name: string, value: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const open = !allergy || items.length > 0 || adding;
  const hits = useMemo(() => {
    if (q.trim().length < 2) return [] as { id: string; label: string; hint?: string; name?: string }[];
    if (allergy) return searchAllergy(q);
    return searchDrugs(q)
      .slice(0, 10)
      .map((h) => {
        const label = h.via === "торговое" && h.writeAs ? h.writeAs : h.name;
        return { id: `${label}|${h.via}`, label, hint: h.via, name: label };
      });
  }, [allergy, q]);
  function commitNamed(name: string, kind?: "drug" | "group" | "text" | "brand") {
    const resolved = kind || kindOfHit(name);
    if (resolved === "drug") rememberDrug(name);
    else if (resolved === "group") storeGroup(name);
    else if (resolved === "ask") {
      if (groupKnown(name) || isBuiltinGroupLabel(name) || looksLikeDrugGroup(name)) storeGroup(name);
      else if (drugKnown(name)) rememberDrug(name);
    }
    if (!items.includes(name)) onChange([...items, name]);
    setAdding(true);
    setQ("");
    setPending(null);
  }
  const chip = (on: boolean) =>
    `rounded-full px-2 py-0.5 text-xs ${on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"}`;
  return (
    <VitaeField label={label}>
      {allergy ? (
        <div className="mb-1 flex flex-wrap gap-1">
          <button
            type="button"
            className={chip(!open)}
            onClick={() => {
              setAdding(false);
              if (items.length) onChange([]);
            }}
          >
            отрицает
          </button>
          <button type="button" className={chip(open)} onClick={() => setAdding(true)}>
            есть
          </button>
        </div>
      ) : null}
      {open ? (
        <>
          <EditableChips items={items} onChange={onChange} />
          <MedNotes items={items} notes={notes} onNote={onNote} />
          <Typeahead
            value={q}
            onChange={setQ}
            items={hits}
            onPick={(it) => commitNamed(it.label, kindOfHit(it.label, it.hint))}
            onSubmitCustom={(raw) => {
              const hit = hits.find((h) => h.label.toLowerCase() === raw.toLowerCase() || (h.name || "").toLowerCase() === raw.toLowerCase());
              if (hit) commitNamed(hit.label, kindOfHit(hit.label, hit.hint));
              else if (groupKnown(raw) || isBuiltinGroupLabel(raw) || looksLikeDrugGroup(raw)) commitNamed(raw, "group");
              else if (drugKnown(raw)) commitNamed(raw, "drug");
              else setPending(raw);
            }}
            placeholder={placeholder}
            emptyHint={q.trim().length >= 2 ? "Enter — выбрать, что это" : undefined}
          />
          {pending ? <SaveKind name={pending} onPick={(kind) => commitNamed(pending, kind)} /> : null}
          {allergy ? <GroupMarks selected={items} onToggle={(name) => onChange(toggleNamed(items, name))} /> : null}
        </>
      ) : null}
    </VitaeField>
  );
}

export function AnamnesisDisease({
  draft,
  text,
  chipMode,
  onDraft,
  onText,
  onMode,
}: {
  draft: AnamnesisDraft;
  text: string;
  chipMode: boolean;
  onDraft: (d: AnamnesisDraft) => void;
  onText: (t: string) => void;
  onMode: (chips: boolean) => void;
}) {
  const [drugQ, setDrugQ] = useState("");
  const [specQ, setSpecQ] = useState("");
  const [editDrug, setEditDrug] = useState<number | null>(null);
  const [drugDraft, setDrugDraft] = useState("");
  const d = normalizeAnamnesis(draft);
  const patch = (p: Partial<AnamnesisDraft>) => onDraft({ ...d, ...p });
  const hits = searchDrugs(drugQ).slice(0, 8);
  const sex = useAppStore((s) => s.patients.find((p) => p.id === s.session.patientId)?.sex);

  if (!chipMode) {
    return (
      <div>
        <LiveTextarea
          value={text}
          onChange={onText}
          rows={3}
          className="w-full rounded-md border border-line bg-paper px-2 py-1 text-sm"
        />
        <button type="button" className="mt-1 text-[11px] font-medium text-teal" onClick={() => onMode(true)}>
          вернуть чипы
        </button>
      </div>
    );
  }

  return (
    <div>
      <BlockLabel label="болеет" />
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() =>
            patch({
              onset: d.onset === "chronic" ? "" : "chronic",
              amount: d.onset === "chronic" ? d.amount : "",
              unit: d.onset === "chronic" ? d.unit : "",
            })
          }
          className={`rounded-full px-2 py-0.5 text-xs ${
            d.onset === "chronic" ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
          }`}
        >
          давно
        </button>
        <input
          value={d.amount}
          onChange={(e) => patch({ amount: cleanSpanAmount(e.target.value), onset: "" })}
          placeholder="1-2"
          inputMode="text"
          className="w-20 rounded-md border border-line bg-paper px-1.5 py-0.5 text-sm tabular-nums"
        />
        {(
          [
            ["hours", "часов"],
            ["days", "дней"],
            ["weeks", "недель"],
            ["months", "месяцев"],
            ["years", "лет"],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            onClick={() => patch({ unit: d.unit === id ? "" : id, onset: "" })}
            className={`rounded-full px-2 py-0.5 text-xs ${
              d.unit === id ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() =>
            patch({
              acute: d.acute === "yes" ? "" : "yes",
              acuteAmount: d.acute === "yes" ? "" : d.acuteAmount,
              acuteUnit: d.acute === "yes" ? "" : d.acuteUnit,
            })
          }
          className={`rounded-full px-2 py-0.5 text-xs ${
            d.acute === "yes" ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
          }`}
        >
          заболел остро
        </button>
        {d.acute === "yes" && (
          <>
            <input
              value={d.acuteAmount}
              onChange={(e) => {
                const v = e.target.value.replace(".", ",");
                const clean = v.replace(/[^\d,]/g, "");
                const cut = clean.indexOf(",");
                const acuteAmount =
                  cut === -1
                    ? clean.slice(0, 4)
                    : `${clean.slice(0, cut).slice(0, 3)},${clean.slice(cut + 1).replace(/,/g, "").slice(0, 2)}`;
                patch({ acuteAmount, acute: "yes" });
              }}
              placeholder="2"
              inputMode="decimal"
              className="w-14 rounded-md border border-line bg-paper px-1.5 py-0.5 text-sm tabular-nums"
            />
            {(
              [
                ["hours", "часов"],
                ["days", "дней"],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                type="button"
                onClick={() => patch({ acuteUnit: d.acuteUnit === id ? "" : id, acute: "yes" })}
                className={`rounded-full px-2 py-0.5 text-xs ${
                  d.acuteUnit === id ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
                }`}
              >
                {text}
              </button>
            ))}
            <span className="text-xs text-ink-soft">назад</span>
          </>
        )}
      </div>
      <BlockLabel label="связывает с" />
      <div className="mt-1 flex flex-wrap gap-1">
        {RELATED_PRESETS.map((p) => {
          const on = d.related.includes(p.label);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                patch({
                  related: on ? d.related.filter((x) => x !== p.label) : [...d.related, p.label],
                })
              }
              className={`rounded-full px-2 py-0.5 text-xs ${
                on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
              }`}
            >
              {p.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => patch({ relatedOtherOn: !d.relatedOtherOn })}
          className={`rounded-full px-2 py-0.5 text-xs ${
            d.relatedOtherOn ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
          }`}
        >
          другое
        </button>
      </div>
      {d.relatedOtherOn && (
        <input
          value={d.relatedOther}
          onChange={(e) => patch({ relatedOther: e.target.value })}
          placeholder="с чем связывает"
          className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-sm"
        />
      )}
      <ChipRow
        label="лечение"
        value={d.treated}
        onChange={(id) => patch({ treated: id as AnamnesisDraft["treated"] })}
        options={[
          { id: "no", text: "не лечился" },
          { id: "yes", text: "лечился" },
        ]}
      />
      {d.treated === "yes" && (
        <div className="mt-1">
          <div className="text-[10px] text-ink-soft">у кого</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {SPECIALIST_PRESETS.map((p) => {
              const on = d.specialists.some((s) => s.toLowerCase() === p.label.toLowerCase());
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    patch({
                      specialists: on
                        ? d.specialists.filter((s) => s.toLowerCase() !== p.label.toLowerCase())
                        : [...d.specialists, p.label],
                    })
                  }
                  className={`rounded-full px-2 py-0.5 text-[10px] ${
                    on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <input
            value={specQ}
            onChange={(e) => setSpecQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const raw = specQ.trim().replace(/^у\s+/i, "");
              if (!raw) return;
              if (!d.specialists.some((s) => s.toLowerCase() === raw.toLowerCase())) {
                patch({ specialists: [...d.specialists, raw] });
              }
              setSpecQ("");
            }}
            placeholder="свой, в родительном: кардиолога + Enter"
            className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-[10px]"
          />
          <Typeahead
            value={drugQ}
            onChange={setDrugQ}
            items={hits.map((h) => {
              const label = h.via === "торговое" && h.writeAs ? h.writeAs : h.name;
              return { id: `${label}|${h.via}`, label, hint: h.via, name: label };
            })}
            onPick={(it) => {
              if (it.hint === "группа" || looksLikeDrugGroup(it.label)) storeGroup(it.label);
              if (!d.drugs.includes(it.label)) patch({ drugs: [...d.drugs, it.label] });
            }}
            onSubmitCustom={(raw) => {
              const hit = hits.find(
                (h) => h.name.toLowerCase() === raw.toLowerCase() || (h.writeAs || "").toLowerCase() === raw.toLowerCase(),
              );
              const label = hit?.via === "торговое" && hit.writeAs ? hit.writeAs : raw;
              if (looksLikeDrugGroup(label) || (hit?.via === "группа")) storeGroup(label);
              else if (!hit) rememberDrug(label);
              if (!d.drugs.includes(label)) patch({ drugs: [...d.drugs, label] });
            }}
            placeholder="препарат из базы…  ↑↓ Enter"
            emptyHint="Enter — вписать как есть. i — карточка, если в базе"
          />
          {d.drugs.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {d.drugs.map((name, i) =>
                editDrug === i ? (
                  <input
                    key={name}
                    autoFocus
                    value={drugDraft}
                    onChange={(e) => setDrugDraft(e.target.value)}
                    onBlur={() => {
                      const next = [...d.drugs];
                      if (!drugDraft.trim()) next.splice(i, 1);
                      else next[i] = drugDraft.trim();
                      patch({ drugs: next });
                      setEditDrug(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                    className="w-32 rounded-full border border-teal bg-paper px-2 py-0.5 text-xs"
                  />
                ) : (
                  <span
                    key={name}
                    className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs ${
                      drugMarked(name) ? "bg-teal-soft font-medium text-teal ring-1 ring-teal/70" : "bg-teal-soft text-teal"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditDrug(i);
                        setDrugDraft(name);
                      }}
                    >
                      {name}
                    </button>
                    <InfoDot query={name} />
                  </span>
                ),
              )}
            </div>
          )}
          <ChipRow
            label="эффект"
            value={d.effect}
            onChange={(id) => patch({ effect: id as AnamnesisDraft["effect"] })}
            options={[
              { id: "none", text: "эффекта нет" },
              { id: "temp", text: "эффект временный" },
              { id: "full", text: "эффект полный" },
              { id: "better", text: "стало лучше" },
              { id: "worse", text: "стало хуже" },
            ]}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => patch({ uroConsult: !d.uroConsult })}
        className={`mt-2 rounded-full px-2 py-0.5 text-xs ${
          d.uroConsult ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
        }`}
      >
        рекомендована консультация уролога
      </button>
      <DoneBar sentence={composeAnamnesis(d, sex)} onDone={() => onMode(false)} />
    </div>
  );
}

export function VitaeChipFields({
  draft,
  onDraft,
  allergies = [],
  medications = [],
  medicationNotes,
  onAllergies,
  onMedications,
  onMedNote,
  showCard = true,
  footer,
  removed,
  onRemove,
}: {
  draft: VitaeDraft;
  onDraft: (d: VitaeDraft) => void;
  allergies?: string[];
  medications?: string[];
  medicationNotes?: Record<string, string>;
  onAllergies?: (items: string[]) => void;
  onMedications?: (items: string[]) => void;
  onMedNote?: (name: string, value: string | null) => void;
  showCard?: boolean;
  footer?: ReactNode;
  removed?: string[];
  onRemove?: (id: string) => void;
}) {
  const d = useMemo(() => normalizeVitae(draft), [draft]);
  const patch = (p: Partial<VitaeDraft>) => onDraft({ ...d, ...p });
  function updateCustom(id: string, p: { label?: string; text?: string }) {
    patch({
      customFields: (d.customFields || []).map((f) => (f.id === id ? { ...f, ...p } : f)),
    });
  }
  function removeCustom(id: string) {
    const set = new Set(d.omit || []);
    set.delete(id);
    patch({
      customFields: (d.customFields || []).filter((f) => f.id !== id),
      omit: [...set],
    });
  }
  const templates = useTemplates();
  const chronicPresets = templates.chronic;
  const surgeryPresets = templates.surgeries;
  const openDev = d.development === "features" || d.developmentItems.length > 0;
  const openPast = d.pastIllness === "other" || d.pastItems.length > 0;
  const openChronic = d.chronic === "has" || d.chronicItems.length > 0;
  const openInf = d.infections === "has" || d.infectionItems.length > 0;
  const openHer = d.heritage === "burdened" || d.heritageItems.length > 0;
  const openTf = d.transfusion === "has" || d.transfusionItems.length > 0;
  const omitted = (id: string) => (d.omit || []).includes(id);
  const gone = (id: string) => (removed || []).includes(id) || ((id === "habits" || id === "occupation") && ((removed || []).includes("habits") || (removed || []).includes("occupation")));
  const setOmit = (id: string, hide: boolean) => {
    const set = new Set(d.omit || []);
    if (hide) set.add(id);
    else set.delete(id);
    patch({ omit: [...set] });
  };
  return (
    <div>
      {!gone("development") && (
      <VitaeSection id="development" title="развитие" omitted={omitted("development")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.development}
          fallback="normal"
          onChange={(id) =>
            patch({
              development: id as VitaeDraft["development"],
              developmentItems: id === "normal" ? [] : d.developmentItems,
            })
          }
          options={[
            { id: "normal", text: "без особенностей" },
            { id: "features", text: "есть" },
          ]}
        />
        {openDev && (
          <PresetPicker
            compact
            presets={DEV_PRESETS}
            selected={d.developmentItems}
            onChange={(developmentItems) =>
              patch({ developmentItems, development: developmentItems.length ? "features" : "normal" })
            }
          />
        )}
      </VitaeSection>
      )}
      {!gone("work") && (
      <VitaeSection id="work" title="работает" omitted={omitted("work")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.employment}
          fallback="works"
          onChange={(id) => patch({ employment: id as VitaeDraft["employment"] })}
          options={[
            { id: "works", text: "да" },
            { id: "off", text: "нет" },
          ]}
        />
        {(d.employment || "works") !== "off" && (
          <div className="text-[10px]">
            <div className={`mt-1 ${d.workplaceOn ? "" : "opacity-50"}`}>
              <button type="button" className="text-[10px] text-ink-soft" onClick={() => patch({ workplaceOn: !d.workplaceOn })}>
                место работы
              </button>
              {d.workplaceOn && (
                <input
                  value={d.workplace}
                  onChange={(e) => patch({ workplace: e.target.value })}
                  placeholder="где работает"
                  className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-[10px]"
                />
              )}
            </div>
            <div className={`mt-1 ${d.jobOn ? "" : "opacity-50"}`}>
              <button type="button" className="text-[10px] text-ink-soft" onClick={() => patch({ jobOn: !d.jobOn })}>
                должность
              </button>
              {d.jobOn && (
                <input
                  value={d.jobTitle}
                  onChange={(e) => patch({ jobTitle: e.target.value })}
                  placeholder="должность"
                  className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-[10px]"
                />
              )}
            </div>
          </div>
        )}
        {d.employment === "off" && (
          <div className="text-[10px]">
            <ChipRow
              compact
              label="причина"
              value={d.notWorkReason}
              onChange={(id) => patch({ notWorkReason: id })}
              options={[
                { id: "пенсионер", text: "пенсионер" },
                { id: "студент", text: "студент" },
                { id: "декрет", text: "декрет" },
                { id: "безработный", text: "безработный" },
                { id: "ухаживает за ребёнком", text: "ухаживает за ребёнком" },
              ]}
            />
            <input
              value={d.notWorkText}
              onChange={(e) => patch({ notWorkText: e.target.value })}
              placeholder="своя причина"
              className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-[10px]"
            />
          </div>
        )}
      </VitaeSection>
      )}
      {!gone("habits") && (
      <VitaeSection
        id="habits"
        title="вредные привычки / профвредности"
        omitted={omitted("habits") && omitted("occupation")}
        onOmit={(_id, hide) => {
          const set = new Set(d.omit || []);
          if (hide) {
            set.add("habits");
            set.add("occupation");
          } else {
            set.delete("habits");
            set.delete("occupation");
          }
          patch({ omit: [...set] });
        }}
        onRemove={onRemove}
      >
        <ChipRow
          label=""
          value={risksDenied(d) ? "no" : "yes"}
          onChange={(id) => {
            if (id === "yes") {
              patch({ risks: "yes" });
              return;
            }
            patch({
              risks: "no",
              smoke: "no",
              alcohol: "no",
              smokePacks: "",
              occupation: "denies",
              occupationItems: [],
              occupationText: "",
            });
          }}
          options={[
            { id: "no", text: "нет" },
            { id: "yes", text: "есть" },
          ]}
        />
        {!risksDenied(d) && (
          <>
            <ChipRow
              compact
              label="курение"
              value={d.smoke}
              fallback="no"
              onChange={(id) => patch({ smoke: id as VitaeDraft["smoke"], risks: "yes" })}
              options={[
                { id: "no", text: "не курит" },
                { id: "yes", text: "курит" },
              ]}
            />
            {d.smoke === "yes" && (
              <QuietInput
                value={d.smokePacks}
                onChange={(smokePacks) => patch({ smokePacks, risks: "yes" })}
                placeholder="пачек в сутки"
                className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-[10px]"
              />
            )}
            <ChipRow
              compact
              label="алкоголь"
              value={d.alcohol}
              fallback="no"
              onChange={(id) => patch({ alcohol: id as VitaeDraft["alcohol"], risks: "yes" })}
              options={[
                { id: "no", text: "отрицает" },
                { id: "yes", text: "употребляет" },
              ]}
            />
            <div className="mt-1 text-[10px] text-ink-soft">профвредности</div>
            <PresetPicker
              compact
              presets={OCC_PRESETS}
              selected={d.occupationItems}
              onChange={(occupationItems) =>
                patch({
                  occupationItems,
                  occupation: occupationItems.length ? "has" : d.occupationText.trim() ? "has" : "denies",
                  risks: "yes",
                })
              }
            />
          </>
        )}
      </VitaeSection>
      )}
      {!gone("disability") && (
      <VitaeSection id="disability" title="инвалидность" omitted={omitted("disability")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.disability}
          fallback="no"
          onChange={(id) => patch({ disability: id as VitaeDraft["disability"] })}
          options={[
            { id: "no", text: "нет" },
            { id: "yes", text: "да" },
          ]}
        />
        {d.disability === "yes" && (
          <>
            <ChipRow
              compact
              label="группа"
              value={d.disabilityGroup}
              onChange={(id) => patch({ disabilityGroup: id })}
              options={[
                { id: "I", text: "I" },
                { id: "II", text: "II" },
                { id: "III", text: "III" },
              ]}
            />
            <ChipRow
              compact
              label="причина"
              value={d.disabilityCause || "общее заболевание"}
              onChange={(id) => patch({ disabilityCause: id })}
              options={[
                { id: "общее заболевание", text: "общее заболевание" },
                { id: "трудовое увечье", text: "трудовое увечье" },
                { id: "профзаболевание", text: "профзаболевание" },
                { id: "с детства", text: "с детства" },
                { id: "военная травма", text: "военная травма" },
              ]}
            />
            <div className={`mt-1 ${d.disabilityNoteOn ? "" : "opacity-50"}`}>
              <button type="button" className="text-[10px] text-teal" onClick={() => patch({ disabilityNoteOn: !d.disabilityNoteOn })}>
                + примечание
              </button>
              {d.disabilityNoteOn && (
                <input
                  value={d.disabilityNote}
                  onChange={(e) => patch({ disabilityNote: e.target.value })}
                  placeholder="например заболевание"
                  className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-[10px]"
                />
              )}
            </div>
          </>
        )}
      </VitaeSection>
      )}
      {!gone("past") && (
      <VitaeSection id="past" title="перенесённые заболевания" omitted={omitted("past")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.pastIllness}
          fallback="typical"
          onChange={(id) =>
            patch({
              pastIllness: id as VitaeDraft["pastIllness"],
              pastItems: id === "typical" ? [] : d.pastItems,
            })
          }
          options={[
            { id: "typical", text: "типичные" },
            { id: "other", text: "есть" },
          ]}
        />
        {openPast && (
          <PresetPicker
            compact
            presets={chronicPresets}
            selected={d.pastItems}
            onChange={(pastItems) => {
              pastItems.forEach((it) => rememberDisease(it.label));
              patch({ pastItems, pastIllness: pastItems.length ? "other" : "typical" });
            }}
            disease
            suggest
          />
        )}
      </VitaeSection>
      )}
      {!gone("chronic") && (
      <VitaeSection id="chronic" title="хронические заболевания" omitted={omitted("chronic")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.chronic}
          fallback="denies"
          onChange={(id) =>
            patch({
              chronic: id as VitaeDraft["chronic"],
              chronicItems: id === "denies" ? [] : d.chronicItems,
            })
          }
          options={[
            { id: "denies", text: "отрицает" },
            { id: "has", text: "есть" },
          ]}
        />
        {openChronic && (
          <PresetPicker
            compact
            presets={chronicPresets}
            selected={d.chronicItems}
            onChange={(chronicItems) => {
              chronicItems.forEach((it) => rememberDisease(it.label));
              patch({ chronicItems, chronic: chronicItems.length ? "has" : "denies" });
            }}
            disease
            suggest
          />
        )}
      </VitaeSection>
      )}
      {!gone("infections") && (
      <VitaeSection id="infections" title="туберкулёз, гепатиты, вен. заб." omitted={omitted("infections")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.infections}
          fallback="denies"
          onChange={(id) =>
            patch({
              infections: id as VitaeDraft["infections"],
              infectionItems: id === "denies" ? [] : d.infectionItems,
            })
          }
          options={[
            { id: "denies", text: "отрицает" },
            { id: "has", text: "есть" },
          ]}
        />
        {openInf && (
          <PresetPicker
            compact
            presets={INFECTION_PRESETS}
            selected={d.infectionItems}
            onChange={(infectionItems) =>
              patch({ infectionItems, infections: infectionItems.length ? "has" : "denies" })
            }
          />
        )}
      </VitaeSection>
      )}
      {!gone("heritage") && (
      <VitaeSection id="heritage" title="наследственность" omitted={omitted("heritage")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.heritage}
          fallback="clear"
          onChange={(id) =>
            patch({
              heritage: id as VitaeDraft["heritage"],
              heritageItems: id === "clear" ? [] : d.heritageItems,
            })
          }
          options={[
            { id: "clear", text: "не отягощена" },
            { id: "burdened", text: "есть" },
          ]}
        />
        {openHer && (
          <PresetPicker
            compact
            presets={HERITAGE_PRESETS}
            selected={d.heritageItems}
            onChange={(heritageItems) =>
              patch({ heritageItems, heritage: heritageItems.length ? "burdened" : "clear" })
            }
          />
        )}
      </VitaeSection>
      )}
      {!gone("allergy") && (
        <VitaeSection id="allergy" title="аллергия" omitted={omitted("allergy")} onOmit={setOmit} onRemove={onRemove}>
          {showCard && onAllergies ? (
            <ChipList
              label=""
              items={allergies}
              allergy
              placeholder="аллерген + Enter"
              onChange={(next) => onAllergies(next)}
            />
          ) : (
            <p className="mt-1 text-[10px] text-ink-soft">на приёме из карточки пациента</p>
          )}
        </VitaeSection>
      )}
      {!gone("meds") && (
        <VitaeSection id="meds" title="принимает сейчас" omitted={omitted("meds")} onOmit={setOmit} onRemove={onRemove}>
          {showCard && onMedications ? (
            <ChipList
              label=""
              items={medications}
              placeholder="препарат + Enter"
              notes={medicationNotes}
              onNote={onMedNote || (() => {})}
              onChange={(next) => onMedications(next)}
            />
          ) : (
            <p className="mt-1 text-[10px] text-ink-soft">на приёме из карточки пациента</p>
          )}
        </VitaeSection>
      )}
      {!gone("surgery") && (
      <VitaeSection id="surgery" title="операции" omitted={omitted("surgery")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.surgery}
          fallback="none"
          onChange={(id) =>
            patch({
              surgery: id as VitaeDraft["surgery"],
              surgeryItems: id === "none" ? [] : d.surgeryItems,
            })
          }
          options={[
            { id: "none", text: "не было" },
            { id: "has", text: "были" },
          ]}
        />
        {d.surgery === "has" && (
          <PresetPicker
            compact
            presets={surgeryPresets}
            selected={d.surgeryItems}
            onChange={(surgeryItems) => patch({ surgeryItems })}
            yearAlways
            suggest
            onRemember={(label) => addSurgeryPreset(label)}
          />
        )}
      </VitaeSection>
      )}
      {!gone("transfusion") && (
      <VitaeSection id="transfusion" title="гемотрансфузии" omitted={omitted("transfusion")} onOmit={setOmit} onRemove={onRemove}>
        <ChipRow
          label=""
          value={d.transfusion}
          fallback="denies"
          onChange={(id) =>
            patch({
              transfusion: id as VitaeDraft["transfusion"],
              transfusionItems: id === "denies" ? [] : d.transfusionItems,
            })
          }
          options={[
            { id: "denies", text: "отрицает" },
            { id: "has", text: "есть" },
          ]}
        />
        {openTf && (
          <PresetPicker
            compact
            presets={TRANSFUSION_PRESETS}
            selected={d.transfusionItems}
            onChange={(transfusionItems) =>
              patch({ transfusionItems, transfusion: transfusionItems.length ? "has" : "denies" })
            }
          />
        )}
      </VitaeSection>
      )}
      {(d.customFields || []).map((field) => (
        <div key={field.id} className={omitted(field.id) ? "opacity-60" : ""}>
          <div className="mt-1.5 flex items-center gap-1">
            <HoldText
              value={field.label}
              onCommit={(label) => updateCustom(field.id, { label })}
              placeholder="название поля"
              className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-0.5 text-xs font-semibold"
            />
            <button
              type="button"
              className="shrink-0 text-[10px] text-mute"
              onClick={() => setOmit(field.id, !omitted(field.id))}
            >
              {omitted(field.id) ? "в протокол" : "скрыть"}
            </button>
            <button type="button" className="shrink-0 text-[11px] text-mute" title="Удалить поле" onClick={() => removeCustom(field.id)}>
              ×
            </button>
          </div>
          <HoldText
            multiline
            value={field.text}
            onCommit={(text) => updateCustom(field.id, { text })}
            placeholder="Текст. В протокол: «название: текст»."
            className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs"
          />
        </div>
      ))}
      <button
        type="button"
        className="mt-2 text-xs font-medium text-teal"
        onClick={() =>
          patch({
            customFields: [
              ...(d.customFields || []),
              { id: `cf_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, label: "", text: "" },
            ],
          })
        }
      >
        + своё поле
      </button>
      {footer}
    </div>
  );
}

function useVitaeTemplates() {
  const [list, setList] = useState<VitaeTemplate[]>(() => vitaeTemplates());
  useEffect(() => {
    const sync = () => setList(vitaeTemplates());
    window.addEventListener("medconsult-vitae-templates", sync);
    return () => window.removeEventListener("medconsult-vitae-templates", sync);
  }, []);
  return list;
}

export function AnamnesisVitae({
  draft,
  text,
  chipMode,
  onDraft,
  onText,
  onMode,
}: {
  draft: VitaeDraft;
  text: string;
  chipMode: boolean;
  onDraft: (d: VitaeDraft) => void;
  onText: (t: string) => void;
  onMode: (chips: boolean) => void;
}) {
  const d = useMemo(() => normalizeVitae(draft), [draft]);
  const templates = useTemplates();
  const chipTpls = templates.vitaeChips || [];
  const { session, setSession } = useAppStore();
  const vitaeTpls = useVitaeTemplates();
  const ctx = {
    medications: session.currentMedications,
    medicationNotes: session.medicationNotes,
    allergies: session.allergies,
  };
  const legacyHit =
    session.vitaeTemplateId && session.vitaeTemplateId !== "chips"
      ? vitaeTpls.find((t) => t.key === session.vitaeTemplateId)
      : undefined;
  const legacyOn =
    !!legacyHit &&
    (legacyHit.key !== "standard" || !!(session.vitaeFields && Object.keys(session.vitaeFields).length));
  const activeChip = legacyOn
    ? ""
    : chipTpls.some((t) => t.id === session.vitaeTemplateId)
      ? session.vitaeTemplateId
      : !vitaeDraftTouched(d) &&
          (!session.vitaeTemplateId || session.vitaeTemplateId === "chips" || session.vitaeTemplateId === "standard")
        ? chipTpls.find((t) => t.isDefault)?.id || chipTpls[0]?.id || ""
        : "";
  const tpl = legacyOn ? legacyHit : undefined;
  const fields = tpl ? session.vitaeFields || templateDefaults(tpl) : {};

  function chooseChip(id: string) {
    const next = chipTpls.find((t) => t.id === id);
    if (!next) return;
    const nextDraft = withRemoved(cloneVitae(next.draft), next.removed);
    setSession({
      vitaeTemplateId: id,
      vitaeDraft: nextDraft,
      vitaeFields: undefined,
      vitaeChipMode: true,
      anamnesisVitae: composeVitae(nextDraft, ctx),
    });
  }

  function choose(id: string) {
    const next = vitaeTpls.find((t) => t.key === id);
    if (!next || next.key === "standard") return;
    const nextFields = session.vitaeTemplateId === id ? session.vitaeFields || templateDefaults(next) : templateDefaults(next);
    setSession({
      vitaeTemplateId: id,
      vitaeFields: nextFields,
      vitaeChipMode: true,
      anamnesisVitae: fillVitaeTemplate(next, nextFields, ctx),
    });
  }

  function writeField(key: string, value: string) {
    if (!tpl) return;
    const nextFields = { ...(session.vitaeFields || templateDefaults(tpl)), [key]: value };
    setSession({
      vitaeTemplateId: tpl.key,
      vitaeFields: nextFields,
      vitaeChipMode: true,
      anamnesisVitae: fillVitaeTemplate(tpl, nextFields, ctx),
    });
  }

  function writeFields(patchFields: Record<string, string>) {
    if (!tpl) return;
    const nextFields = { ...(session.vitaeFields || templateDefaults(tpl)), ...patchFields };
    setSession({
      vitaeTemplateId: tpl.key,
      vitaeFields: nextFields,
      vitaeChipMode: true,
      anamnesisVitae: fillVitaeTemplate(tpl, nextFields, ctx),
    });
  }

  function setCard(patch: { allergies?: string[]; currentMedications?: string[]; medicationNotes?: Record<string, string> }) {
    const allergies = patch.allergies ?? session.allergies ?? [];
    const currentMedications = patch.currentMedications ?? session.currentMedications ?? [];
    const rawNotes = patch.medicationNotes ?? session.medicationNotes ?? {};
    const medicationNotes = Object.fromEntries(
      Object.entries(rawNotes).filter(([name]) => currentMedications.includes(name)),
    );
    const nextCtx = { allergies, medications: currentMedications, medicationNotes };
    const usingTpl = !!tpl;
    setSession({
      allergies,
      currentMedications,
      medicationNotes,
      anamnesisVitae: usingTpl ? fillVitaeTemplate(tpl, session.vitaeFields || fields, nextCtx) : composeVitae(d, nextCtx),
    });
  }

  function setMedNote(name: string, value: string | null) {
    const next = { ...(session.medicationNotes || {}) };
    if (value === null) delete next[name];
    else next[name] = value;
    setCard({ medicationNotes: next });
  }

  const cardFields = (
    <>
      <CardFill
        label="аллергия"
        items={session.allergies || []}
        allergy
        placeholder="аллерген или препарат"
        onChange={(allergies) => setCard({ allergies })}
      />
      <CardFill
        label="принимает сейчас"
        items={session.currentMedications || []}
        placeholder="препарат"
        notes={session.medicationNotes}
        onNote={setMedNote}
        onChange={(currentMedications) => setCard({ currentMedications })}
      />
    </>
  );

  const picker = (
    <div className="mb-2 flex flex-wrap gap-1">
      {chipTpls.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => chooseChip(t.id)}
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
            activeChip === t.id ? "bg-teal text-paper" : "border border-line bg-paper text-ink"
          }`}
        >
          {t.name || "без названия"}
          {t.isDefault ? " · умолч." : ""}
        </button>
      ))}
      {vitaeTpls
        .filter((t) => t.key !== "standard")
        .map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => choose(t.key)}
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              legacyOn && tpl?.key === t.key ? "bg-teal text-paper" : "border border-line bg-paper text-ink"
            }`}
          >
            {t.label}
            {vitaeDefaultKey() === t.key ? " · умолч." : ""}
          </button>
        ))}
    </div>
  );

  if (!chipMode) {
    return (
      <div>
        {picker}
        <LiveTextarea
          value={text}
          onChange={onText}
          rows={11}
          className="w-full rounded-md border border-line bg-paper px-2 py-1 text-sm leading-relaxed"
        />
        <button type="button" className="mt-1 text-[11px] font-medium text-teal" onClick={() => onMode(true)}>
          вернуть чипы
        </button>
      </div>
    );
  }

  if (tpl) {
    const shown = visibleVitaeFields(tpl, fields);
    const omittedField = (key: string) => fields[`__omit_${key}`] === "1";
    const riskKeys = ["occupation", "smoke", "alcohol"];
    const defs = templateDefaults(tpl);
    const risksOn =
      fields.__risks === "1" ||
      (fields.__risks !== "0" &&
        riskKeys.some((k) => {
          const v = (fields[k] || "").trim();
          const dflt = (defs[k] || "").trim();
          return !!v && v !== dflt;
        }));
    let riskGate = false;
    return (
      <div>
        {picker}
        {shown.map((f) => {
          if (f.kind === "heading") {
            return (
              <div key={f.key} className="mt-2 text-xs font-medium text-ink-soft">
                {f.label}
              </div>
            );
          }
          const risk = riskKeys.includes(f.key);
          const gate =
            risk && !riskGate ? (
              <VitaeField key="__risks" label="вредные привычки / профвредности">
                <ChipRow
                  label=""
                  value={risksOn ? "yes" : "no"}
                  onChange={(id) => {
                    if (id === "yes") {
                      writeFields({ __risks: "1" });
                      return;
                    }
                    writeFields({
                      __risks: "0",
                      occupation: defs.occupation || "отрицает",
                      smoke: defs.smoke || "не курит",
                      alcohol: defs.alcohol || "алкоголь отрицает",
                    });
                  }}
                  options={[
                    { id: "no", text: "нет" },
                    { id: "yes", text: "есть" },
                  ]}
                />
              </VitaeField>
            ) : null;
          if (risk) riskGate = true;
          if (risk && !risksOn) return gate;
          return (
            <div key={f.key}>
              {gate}
              <VitaeField
                label={f.label}
                omitted={omittedField(f.key)}
                onToggleOmit={() => writeField(`__omit_${f.key}`, omittedField(f.key) ? "" : "1")}
                dim={f.optional && fields[`__on_${f.key}`] !== "1"}
                onLabel={f.optional ? () => writeField(`__on_${f.key}`, fields[`__on_${f.key}`] === "1" ? "" : "1") : undefined}
              >
                {(!f.optional || fields[`__on_${f.key}`] === "1") && (
                  <FieldControl
                    boxed
                    f={f}
                    value={
                      f.key === "employment"
                        ? fields[f.key] === "не работает"
                          ? "нет"
                          : fields[f.key] === "работает"
                            ? "да"
                            : fields[f.key] || ""
                        : fields[f.key] || ""
                    }
                    onChange={(v) => (risk ? writeFields({ [f.key]: v, __risks: "1" }) : writeField(f.key, v))}
                  />
                )}
              </VitaeField>
            </div>
          );
        })}
        {cardFields}
        <DoneBar sentence={fillVitaeTemplate(tpl, fields, ctx)} onDone={() => onMode(false)} preview={false} />
      </div>
    );
  }

  const activeRemoved = (
    chipTpls.find((t) => t.id === session.vitaeTemplateId) || chipTpls.find((t) => t.id === activeChip)
  )?.removed;
  return (
    <div>
      {picker}
      <VitaeChipFields
        draft={d}
        onDraft={onDraft}
        removed={activeRemoved}
        allergies={session.allergies || []}
        medications={session.currentMedications || []}
        medicationNotes={session.medicationNotes}
        onAllergies={(allergies) => setCard({ allergies })}
        onMedications={(currentMedications) => setCard({ currentMedications })}
        onMedNote={setMedNote}
        footer={<DoneBar sentence={composeVitae(withRemoved(d, activeRemoved), ctx)} onDone={() => onMode(false)} preview={false} />}
      />
    </div>
  );
}


export { emptyAnamnesis, emptyVitae, composeAnamnesis, composeVitae };
