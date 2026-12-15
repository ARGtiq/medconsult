import { Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import {
  applyComputed,
  applyConditionalDefaults,
  collectDeviations,
  fieldAbnormal,
  fieldShown,
  studyProtocolText,
  seedDefaultValues,
  formatRefHint,
  groupDeviations,
  patientRefWho,
  mergeRefWho,
  referenceInsertValue,
  relativeShare,
  sideView,
  STUDY_GROUP_LABEL,
  STUDY_GROUP_ORDER,
  liveScales,
  studyMatchesQuery,
} from "./data/studies";
import type { StudyDef, StudyEntry, StudyExtra, StudyField } from "./types";
import { useTemplates } from "./data/templates";
import { allStudiesLive, getStudyLive, icdMatches, studyBaseKey } from "./live";
import { store as legacyStore } from "@/legacy/lib/store";
import { scaleFromStudyKey, studyKeyForScale } from "./data/questionnaires";
import { QuestionnaireForm } from "./QuestionnaireForm";
import { useAppStore } from "./store";

function splitMulti(value: string) {
  return (value || "")
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const liveFlushers = new Set<() => void>();

/** Сбросить отложенный текст в хранилище до копирования или печати. */
export function flushLiveText() {
  liveFlushers.forEach((fn) => fn());
}

function useLiveText(value: string, onChange: (v: string) => void) {
  const [text, setText] = useState(value ?? "");
  const textRef = useRef(text);
  const valueRef = useRef(value ?? "");
  const onChangeRef = useRef(onChange);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  onChangeRef.current = onChange;
  valueRef.current = value ?? "";
  textRef.current = text;

  function commit(next: string) {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (next !== valueRef.current) onChangeRef.current(next);
  }

  useEffect(() => {
    const flush = () => commit(textRef.current);
    liveFlushers.add(flush);
    return () => {
      liveFlushers.delete(flush);
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        const next = textRef.current;
        if (next !== valueRef.current) onChangeRef.current(next);
      }
    };
  }, []);

  useEffect(() => {
    if (!focused.current) setText(value ?? "");
  }, [value]);

  return {
    text,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      commit(textRef.current);
    },
    onChange: (v: string) => {
      textRef.current = v;
      setText(v);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => commit(v), 480);
    },
  };
}

export function LiveTextarea({
  value,
  onChange,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const live = useLiveText(value, onChange);
  return (
    <textarea
      {...rest}
      value={live.text}
      onFocus={live.onFocus}
      onBlur={live.onBlur}
      onChange={(e) => live.onChange(e.target.value)}
    />
  );
}

export function FitTextarea({
  value,
  onChange,
  inputMode,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  inputMode?: "decimal" | "text" | "none";
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const live = useLiveText(value, onChange);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [live.text]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={live.text}
      placeholder={placeholder}
      inputMode={inputMode === "none" ? undefined : inputMode}
      onFocus={live.onFocus}
      onBlur={live.onBlur}
      onChange={(e) => live.onChange(e.target.value)}
      className={`block w-full resize-none overflow-hidden break-words ${className || ""}`}
    />
  );
}

export function FieldControl({
  f,
  value,
  onChange,
  boxed = false,
}: {
  f: StudyField;
  value: string;
  onChange: (v: string) => void;
  boxed?: boolean;
}) {
  if (f.computed) {
    return (
      <span className="block text-sm font-semibold tabular-nums">
        {value || "—"} {f.unit}
      </span>
    );
  }
  if ((f.kind === "groups" && f.optionGroups?.length) || ((f.kind === "select" || f.kind === "multi") && f.options?.length)) {
    if (f.kind === "groups" && f.optionGroups?.length) {
      const picked = splitMulti(value);
      return (
        <div className="mt-0.5 space-y-1">
          {f.optionGroups.map((group, gi) => (
            <div key={gi} className="flex flex-wrap gap-1">
              {group.map((opt) => {
                const on = picked.some((p) => p.toLowerCase() === opt.toLowerCase());
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      on ? "bg-teal text-paper" : "border border-line bg-surface text-ink"
                    }`}
                    onClick={(e) => {
                      e.preventDefault();
                      const rest = picked.filter((p) => !group.some((g) => g.toLowerCase() === p.toLowerCase()));
                      const next = on ? rest : [...rest, opt];
                      const ordered = (f.optionGroups || []).flatMap((g) =>
                        g.filter((o) => next.some((n) => n.toLowerCase() === o.toLowerCase())),
                      );
                      onChange(ordered.join(", "));
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      );
    }
    const picked = f.kind === "multi" ? splitMulti(value) : value ? [value] : [];
    return (
      <div className="mt-0.5 flex flex-wrap gap-1">
        {(f.options || []).map((opt) => {
          const on = picked.some((p) => p.toLowerCase() === opt.toLowerCase());
          return (
            <button
              key={opt}
              type="button"
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                on ? "bg-teal text-paper" : "border border-line bg-surface text-ink"
              }`}
              onClick={(e) => {
                e.preventDefault();
                if (f.kind === "multi") {
                  const next = on ? picked.filter((p) => p.toLowerCase() !== opt.toLowerCase()) : [...picked, opt];
                  onChange(next.join(", "));
                } else {
                  onChange(on ? "" : opt);
                }
              }}
            >
              {opt}
            </button>
          );
        })}
      </div>
    );
  }
  if (f.long) {
    return (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        placeholder="текст результата"
        className="mt-0.5 w-full resize-y rounded-md border border-line bg-paper px-2 py-1 text-sm leading-snug"
      />
    );
  }
  return (
    <FitTextarea
      value={value}
      onChange={onChange}
      placeholder={boxed ? "вписать" : undefined}
      inputMode={f.kind === "number" || f.unit ? "decimal" : "text"}
      className={
        boxed
          ? "bg-transparent text-sm leading-snug font-normal text-ink outline-none placeholder:font-normal placeholder:text-mute"
          : "bg-transparent text-sm leading-snug font-semibold outline-none"
      }
    />
  );
}

function shortDate(iso?: string) {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}.${m[2]}`;
}

function QuestionnaireControls({
  studyKey,
  def,
  entry,
}: {
  studyKey: string;
  def: StudyDef;
  entry: StudyEntry;
}) {
  const { session, updateInstance, addStudyInstance, removeInstance, addStudy } = useAppStore();
  const [pick, setPick] = useState<string | null>(null);
  const [showPrev, setShowPrev] = useState(false);
  const count = entry.instances.length;
  const prevCount = useRef(count);
  useEffect(() => {
    if (count > prevCount.current) {
      setPick(entry.instances[count - 1]?.id || null);
      setShowPrev(false);
    }
    prevCount.current = count;
  }, [count, entry.instances]);
  const active = entry.instances.find((i) => i.id === pick) || entry.instances[count - 1];
  if (!active) return null;
  const idx = entry.instances.findIndex((i) => i.id === active.id);
  const prior = idx > 0 ? entry.instances[idx - 1] : entry.previous;
  const prevFields = prior ? applyComputed(def, prior.fields) : null;
  const hasPrev = !!prevFields && Object.values(prevFields).some((v) => String(v || "").trim());

  return (
    <div className="rounded-lg border border-dashed border-line p-2">
      <div className="mb-1.5 flex flex-wrap items-center gap-1 text-[11px]">
        {entry.instances.map((inst, i) => (
          <button
            key={inst.id}
            type="button"
            onClick={() => {
              setPick(inst.id);
              setShowPrev(false);
            }}
            className={`rounded-full px-2 py-0.5 ${
              inst.id === active.id ? "bg-teal font-medium text-paper" : "border border-line text-ink-soft"
            }`}
          >
            {count === 1 ? "заполнение" : i === count - 1 ? "сейчас" : `контроль ${i + 1}`}
            {inst.date ? ` · ${shortDate(inst.date)}` : ""}
          </button>
        ))}
        <input
          type="date"
          value={active.date}
          onChange={(e) => updateInstance(studyKey, active.id, active.fields, e.target.value)}
          className="rounded border border-line bg-paper px-1 py-0.5 text-xs"
        />
        {count > 1 && (
          <button type="button" className="text-danger" onClick={() => removeInstance(studyKey, active.id)}>
            убрать
          </button>
        )}
      </div>
      <QuestionnaireForm
        scale={scaleFromStudyKey(studyKey, liveScales()) || null}
        fields={active.fields}
        previous={hasPrev ? prevFields : null}
        prevDate={prior?.date ? shortDate(prior.date) : undefined}
        showPrevious={showPrev}
        onTogglePrevious={hasPrev ? () => setShowPrev((v) => !v) : undefined}
        takenKeys={session.studies.map((s) => s.key)}
        onAddScale={(scale) => addStudy(studyKeyForScale(scale.totalKey))}
        onChange={(next) => updateInstance(studyKey, active.id, next, active.date)}
      />
      <button type="button" className="mt-1.5 text-xs font-medium text-teal" onClick={() => addStudyInstance(studyKey)}>
        + контроль
      </button>
    </div>
  );
}

export function StudyCard({ studyKey }: { studyKey: string }) {
  const entry = useAppStore((s) => s.session.studies.find((x) => x.key === studyKey));
  const openSection = useAppStore((s) => s.session.openSection);
  const patient = useAppStore((s) => s.patients.find((p) => p.id === s.session.patientId));
  const blocksAsSpoiler = useAppStore((s) => s.settings.blocksAsSpoiler);
  const updatePatient = useAppStore((s) => s.updatePatient);
  const updateInstance = useAppStore((s) => s.updateInstance);
  const addStudyInstance = useAppStore((s) => s.addStudyInstance);
  const removeInstance = useAppStore((s) => s.removeInstance);
  const removeStudy = useAppStore((s) => s.removeStudy);
  const setSession = useAppStore((s) => s.setSession);
  const toggleStudyOmit = useAppStore((s) => s.toggleStudyOmit);
  const addStudy = useAppStore((s) => s.addStudy);
  const def = getStudyLive(studyKey);
  const needsSex = !!def?.fields.some((f) => f.refBy?.includes("sex"));
  const needsAge = !!def?.fields.some((f) => f.refBy?.includes("age"));
  const lateral = !!def?.lateral;
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [presetPick, setPresetPick] = useState("");
  const [presetName, setPresetName] = useState<string | null>(null);
  const presetCommit = useRef(false);
  if (!def || !entry) return null;
  const who = mergeRefWho(patientRefWho(patient), entry);
  const side = entry.side === "l" ? "l" : "r";
  const selected = openSection === studyKey;
  const open = !blocksAsSpoiler || selected;
  const customTitle =
    studyBaseKey(studyKey) === "custom_lab" ? (entry.instances[0]?.fields.title || "").trim() : "";
  const previous = entry.previous;
  const prevRaw0 = previous ? (lateral ? sideView(previous, side).fields : previous.fields) : null;
  const prevRaw = prevRaw0 && lateral ? seedDefaultValues(def, prevRaw0) : prevRaw0;
  const prevFields = prevRaw ? applyComputed(def, applyConditionalDefaults(def, prevRaw)) : null;
  const patchStudy = (patch: Partial<StudyEntry>) => {
    const studies = useAppStore.getState().session.studies;
    setSession({
      studies: studies.map((s) => (s.key === studyKey ? { ...s, ...patch } : s)),
    });
  };
  const setExtras = (instId: string, extras: StudyExtra[]) => {
    const studies = useAppStore.getState().session.studies;
    setSession({
      studies: studies.map((s) =>
        s.key !== studyKey ? s : { ...s, instances: s.instances.map((i) => (i.id === instId ? { ...i, extras } : i)) },
      ),
    });
  };
  const asText = () => {
    const text = studyProtocolText(def, entry, who, "\n");
    patchStudy({ textMode: true, text: text || entry.text || "" });
  };
  const savePreset = () => {
    const name = (presetName || "").trim();
    setPresetName(null);
    if (!name) return;
    const inst = entry.instances[0];
    if (!inst) return;
    const shown = lateral ? sideView(inst, side).fields : inst.fields;
    const hidden = lateral ? sideView(inst, side).omit : inst.omit || [];
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(shown || {})) {
      if (String(v || "").trim()) values[k] = String(v);
    }
    const raw = ((legacyStore.getAllStudies() as StudyDef[]) || []).find((s) => s.key === studyKey) || def;
    const preset = { id: `sp_${Date.now().toString(36)}`, name, values, omit: [...hidden] };
    legacyStore.saveCustomStudy({ ...raw, presets: [...(raw.presets || []), preset] });
    setPresetPick(preset.id);
  };

  return (
    <section
      className={`relative rounded-[10px] border bg-surface py-2 pr-8 pl-2.5 ${
        selected ? "border-teal/40 shadow-[0_0_0_3px_var(--color-teal-soft)]" : "border-line"
      }`}
    >
      <button
        type="button"
        className="absolute top-1.5 right-1.5 flex size-[18px] items-center justify-center rounded bg-danger-soft text-xs font-bold text-danger"
        onClick={() => removeStudy(studyKey)}
        aria-label="Убрать обследование"
      >
        ×
      </button>
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left"
        onClick={() => setSession({ openSection: selected ? null : studyKey })}
      >
        <h4 className="text-sm font-medium">{customTitle || def.label}</h4>
        {entry.bundleLabel ? (
          <span className="rounded bg-paper px-1.5 text-[10px] text-mute">группа {entry.bundleLabel}</span>
        ) : null}
        {previous?.date && (
          <span className="rounded bg-teal-soft px-1.5 text-[10px] font-semibold text-teal">было {previous.date}</span>
        )}
      </button>
      {open && entry.textMode ? (
        <div className="mt-2">
          <textarea
            value={entry.text || ""}
            onChange={(e) => patchStudy({ text: e.target.value })}
            rows={4}
            className="w-full rounded-md border border-line bg-paper px-2 py-1 text-sm"
          />
          <button type="button" className="mt-1 text-[11px] font-medium text-teal" onClick={() => patchStudy({ textMode: false })}>
            вернуть пункты
          </button>
        </div>
      ) : null}
      {open && !entry.textMode && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-soft">
            <select
              aria-label="Подшаблон значений"
              value={presetPick}
              onChange={(e) => {
                const id = e.target.value;
                setPresetPick(id);
                const preset = (def.presets || []).find((p) => p.id === id);
                const inst = entry.instances[0];
                if (!preset || !inst) return;
                const shown = lateral ? seedDefaultValues(def, sideView(inst, side).fields) : inst.fields;
                updateInstance(studyKey, inst.id, { ...shown, ...(preset.values || {}) }, inst.date, preset.omit || []);
              }}
              className="rounded border border-line bg-paper px-1.5 py-0.5 text-xs text-ink"
            >
              <option value="">подшаблон</option>
              {(def.presets || [])
                .filter((p) => p.name || Object.keys(p.values || {}).length)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || "без названия"}
                  </option>
                ))}
            </select>
            {presetName === null ? (
              <button type="button" className="font-medium text-teal" onClick={() => setPresetName("")}>
                сохранить подшаблон
              </button>
            ) : (
              <input
                autoFocus
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    presetCommit.current = true;
                    savePreset();
                  }
                  if (e.key === "Escape") setPresetName(null);
                }}
                onBlur={() => {
                  if (presetCommit.current) {
                    presetCommit.current = false;
                    return;
                  }
                  if ((presetName || "").trim()) savePreset();
                  else setPresetName(null);
                }}
                placeholder="название + Enter"
                className="w-36 rounded border border-line bg-paper px-1.5 py-0.5 text-xs text-ink"
              />
            )}
          </div>
          {lateral && (
            <div className="flex gap-1" role="tablist" aria-label="Сторона">
              {(
                [
                  ["r", "справа"],
                  ["l", "слева"],
                ] as const
              ).map(([id, label]) => {
                const hidden = (entry.hiddenSides || []).includes(id);
                const active = side === id;
                return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={hidden ? "Вернуть сторону в протокол" : active ? "Скрыть сторону в протоколе" : "Открыть сторону. Повторный клик скроет её в протоколе"}
                  className={`rounded-md px-3 py-1 text-xs font-medium ${
                    hidden
                      ? "border border-line bg-paper text-mute line-through opacity-60"
                      : active
                        ? "bg-teal text-paper"
                        : "border border-line bg-paper text-ink-soft"
                  }`}
                  onClick={() => {
                    if (!active && !hidden) {
                      patchStudy({ side: id });
                      return;
                    }
                    const next = hidden
                      ? (entry.hiddenSides || []).filter((s) => s !== id)
                      : [...(entry.hiddenSides || []), id];
                    patchStudy({ side: id, hiddenSides: next });
                  }}
                >
                  {label}
                </button>
                );
              })}
            </div>
          )}
          {(needsSex || needsAge) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-soft">
              <span>референс</span>
              {(needsSex || (needsAge && !(patient?.sex || entry.refSex))) &&
                ([
                  ["m", "муж"],
                  ["f", "жен"],
                ] as const).map(([id, label]) => {
                  const on = (patient?.sex || entry.refSex) === id;
                  return (
                  <button
                    key={id}
                    type="button"
                    title="Пол для норм этого исследования"
                    className={`rounded-full px-2 py-0.5 ${
                      on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-paper"
                    }`}
                    onClick={() => {
                      if (patient) updatePatient(patient.id, { sex: patient.sex === id ? undefined : id });
                      else patchStudy({ refSex: entry.refSex === id ? undefined : id });
                    }}
                  >
                    {label}
                  </button>
                  );
                })}
              {needsAge && String(patient?.age || "").trim() ? (
                <span>возраст {patient?.age}</span>
              ) : needsAge ? (
                <label className="flex items-center gap-1">
                  возраст
                  <input
                    value={patient ? patient.age || "" : entry.refAge || ""}
                    onChange={(e) => {
                      const age = e.target.value;
                      if (patient) updatePatient(patient.id, { age });
                      else patchStudy({ refAge: age });
                    }}
                    inputMode="decimal"
                    placeholder="лет"
                    className="w-14 rounded border border-line bg-paper px-1 py-0.5 text-xs text-ink"
                  />
                </label>
              ) : null}
            </div>
          )}
          {def.category === "questionnaire" ? (
            <>
              <QuestionnaireControls studyKey={studyKey} def={def} entry={entry} />
              <button type="button" className="text-[11px] font-medium text-teal" onClick={asText}>
                как текст
              </button>
            </>
          ) : (
          <>
          {entry.instances.map((inst, idx) => {
            const rawShown = lateral ? sideView(inst, side) : { fields: inst.fields, omit: inst.omit || [] };
            const shown = lateral ? { ...rawShown, fields: seedDefaultValues(def, rawShown.fields) } : rawShown;
            const baseFields = applyConditionalDefaults(def, shown.fields);
            const fields = applyComputed(def, baseFields);
            const visible = def.fields.filter((f) => fieldShown(f, baseFields));
            return (
            <div key={inst.id} className="rounded-lg border border-dashed border-line p-2">
              <div className="mb-1.5 flex items-center justify-between text-xs text-ink-soft">
                <label className="flex items-center gap-2">
                  {idx === 0 ? "сегодня" : "предыдущее"}
                  <input
                    type="date"
                    value={inst.date}
                    onChange={(e) => updateInstance(studyKey, inst.id, shown.fields, e.target.value)}
                    className="rounded border border-line bg-paper px-1 py-0.5 text-xs"
                  />
                </label>
                {entry.instances.length > 1 && (
                  <button type="button" className="text-danger" onClick={() => removeInstance(studyKey, inst.id)}>
                    убрать
                  </button>
                )}
              </div>
              {def.category === "questionnaire" ? (
                <QuestionnaireForm
                  scale={scaleFromStudyKey(studyKey, liveScales()) || null}
                  fields={shown.fields}
                  previous={idx === 0 ? prevFields : null}
                  prevDate={previous?.date}
                  takenKeys={useAppStore.getState().session.studies.map((s) => s.key)}
                  onAddScale={(scale) => addStudy(studyKeyForScale(scale.totalKey))}
                  onChange={(next) => updateInstance(studyKey, inst.id, next, inst.date)}
                />
              ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {visible.map((f) => {
                  if (f.kind === "heading") {
                    return (
                      <div key={f.key || f.label} className="col-span-2 mt-1.5 border-b border-teal/40 pb-0.5 sm:col-span-3">
                        <div className="text-[13px] font-semibold tracking-wide text-ink">{f.label}</div>
                      </div>
                    );
                  }
                  const value = fields[f.key] || "";
                  const was = idx === 0 && prevFields ? (prevFields[f.key] || "").trim() : "";
                  const bad = fieldAbnormal(value, f.normal, f, fields, who);
                  const omitted = shown.omit.includes(f.key);
                  const pickable = true;
                  const wide = f.long || f.kind === "select" || f.kind === "multi" || f.kind === "groups" || !!f.showIf;
                  const share =
                    f.refOf && f.refOfMode !== "value" && !f.computed
                      ? relativeShare(shown.fields[f.key] || value, fields[f.refOf] || "")
                      : null;
                  const hint = formatRefHint(f, who);
                  const insert = f.computed ? "" : referenceInsertValue(f);
                  const foldId = `${inst.id}:${f.key}`;
                  const isFolded = !!folded[foldId];
                  return (
                    <div
                      key={f.key}
                      className={`min-w-0 rounded-md px-1.5 py-1 ${wide ? "col-span-2 sm:col-span-3" : ""} ${
                        f.showIf ? "ml-3 border-l-2 border-line" : ""
                      } ${f.computed ? "bg-teal-soft" : omitted ? "bg-paper opacity-50" : bad ? "bg-danger-soft" : "bg-paper"}`}
                    >
                      <span className="flex items-start justify-between gap-1">
                        <button
                          type="button"
                          className={`block min-w-0 flex-1 text-left text-[10px] ${pickable ? "text-teal" : "text-mute"}`}
                          title={pickable ? (omitted ? "не пойдёт в протокол — нажми, чтобы вставить" : "в протоколе · нажми, чтобы убрать") : undefined}
                          onClick={(e) => {
                            if (!pickable) return;
                            e.preventDefault();
                            toggleStudyOmit(studyKey, inst.id, f.key);
                          }}
                        >
                          {f.label}
                          {omitted ? " · нет" : " · в текст"}
                          {f.computed ? " · формула" : ""}
                        </button>
                        <button
                          type="button"
                          className="shrink-0 text-[10px] text-mute"
                          aria-expanded={!isFolded}
                          onClick={(e) => {
                            e.preventDefault();
                            setFolded((prev) => ({ ...prev, [foldId]: !prev[foldId] }));
                          }}
                        >
                          {isFolded ? "развернуть" : "свернуть"}
                        </button>
                      </span>
                      {isFolded ? (
                        <p className="truncate text-xs font-semibold">{value || "—"}</p>
                      ) : (
                        <>
                      <FieldControl
                        f={f}
                        value={fields[f.key] || ""}
                        onChange={(v) => updateInstance(studyKey, inst.id, { ...shown.fields, [f.key]: v }, inst.date)}
                      />
                      {hint ? (
                        <button
                          type="button"
                          disabled={!insert}
                          title={insert ? `подставить «${insert}»` : "значение по умолчанию задаётся в шаблоне исследования"}
                          className={`block text-left text-[10px] underline decoration-dotted underline-offset-2 ${
                            bad ? "text-danger" : "text-teal"
                          } ${insert ? "" : "cursor-default no-underline"}`}
                          onClick={(e) => {
                            e.preventDefault();
                            if (!insert) return;
                            updateInstance(studyKey, inst.id, { ...shown.fields, [f.key]: insert }, inst.date);
                          }}
                        >
                          {hint}
                          {share != null ? ` · ${Math.round(share * 10) / 10}% объёма` : ""}
                        </button>
                      ) : null}
                      {was && (
                        <span className="mt-0.5 block text-[10px] text-mute">
                          было: {was}
                          {previous?.date ? ` · ${previous.date}` : ""}
                        </span>
                      )}
                        </>
                      )}
                      {f.note ? <p className="mt-0.5 text-[10px] leading-snug text-ink-soft">{f.note}</p> : null}
                    </div>
                  );
                })}
              </div>
              )}
              <div className="mt-2 space-y-1">
                {(inst.extras || []).map((ex) => (
                  <div key={ex.id} className="flex items-center gap-1">
                    <input
                      value={ex.name}
                      placeholder="название"
                      aria-label="Название пункта"
                      onChange={(e) =>
                        setExtras(
                          inst.id,
                          (inst.extras || []).map((x) => (x.id === ex.id ? { ...x, name: e.target.value } : x)),
                        )
                      }
                      className="min-w-0 flex-1 rounded border border-line bg-paper px-1.5 py-0.5 text-xs"
                    />
                    <input
                      value={ex.value}
                      placeholder="значение"
                      aria-label="Значение пункта"
                      onChange={(e) =>
                        setExtras(
                          inst.id,
                          (inst.extras || []).map((x) => (x.id === ex.id ? { ...x, value: e.target.value } : x)),
                        )
                      }
                      className="min-w-0 flex-1 rounded border border-line bg-paper px-1.5 py-0.5 text-xs"
                    />
                    <button
                      type="button"
                      className="px-1 text-xs text-danger"
                      aria-label="Убрать пункт"
                      onClick={() => setExtras(inst.id, (inst.extras || []).filter((x) => x.id !== ex.id))}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="text-[11px] font-medium text-teal"
                  onClick={() =>
                    setExtras(inst.id, [
                      ...(inst.extras || []),
                      { id: `ex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: "", value: "" },
                    ])
                  }
                >
                  + свой пункт
                </button>
              </div>
              <p className="mt-1 text-[10px] text-mute">Клик по названию пункта скрывает его из протокола. Ещё раз — вернуть.</p>
              {def.referenceNotes && (
                <p className="mt-1.5 text-[11px] leading-snug text-ink-soft">{def.referenceNotes}</p>
              )}
            </div>
            );
          })}
          <button
            type="button"
            className="text-xs font-medium text-teal"
            title="Новая строка результата. Если есть прошлые значения — они копируются"
            onClick={() => addStudyInstance(studyKey)}
          >
            + предыдущее / ещё результат
          </button>
          <button type="button" className="ml-3 text-[11px] font-medium text-teal" onClick={asText}>
            как текст
          </button>
          </>
          )}
        </div>
      )}
      {!open && (
        <p className="mt-1 text-xs text-ink-soft">
          {entry.instances.length} {entry.instances.length === 1 ? "результат" : "результата"}
          {previous?.date ? ` · прошлый ${previous.date}` : ""}
        </p>
      )}
    </section>
  );
}

export function PlusStudyButton() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const [tab, setTab] = useState<(typeof STUDY_GROUP_ORDER)[number]>("lab");
  const [groupOpen, setGroupOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0, maxH: 280, width: 280 });
  const { session, addStudy, addStudyInstance, addStudyBundle, setSettings } = useAppStore();
  const fieldsOn = useAppStore((s) => s.settings.studyFieldsDefault !== "off");
  const templates = useTemplates();
  const studies = useMemo(() => allStudiesLive(), [templates.questionnaires]);
  const dx = session.diagnosisCode;
  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const cat of STUDY_GROUP_ORDER) out[cat] = studies.filter((s) => s.category === cat).length;
    return out;
  }, [studies]);
  const filtered = useMemo(() => {
    let list = studies.filter((s) => s.category === tab && studyMatchesQuery(s, q));
    if (tab === "questionnaire" && dx) {
      const scales = liveScales();
      list = [...list].sort((a, b) => {
        const am = icdMatches(scaleFromStudyKey(a.key, scales)?.codes, dx) ? 0 : 1;
        const bm = icdMatches(scaleFromStudyKey(b.key, scales)?.codes, dx) ? 0 : 1;
        return am - bm;
      });
    }
    return list;
  }, [studies, tab, q, dx]);
  const groups = useMemo(() => {
    const map = new Map<string, typeof studies>();
    const qn = q.trim().toLowerCase();
    for (const s of studies) {
      const name = (s.group || "").trim();
      if (!name) continue;
      const groupHit = !!qn && name.toLowerCase().includes(qn);
      if (qn && !groupHit && !studyMatchesQuery(s, q)) continue;
      const bucket = map.get(name) || [];
      bucket.push(s);
      map.set(name, bucket);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
  }, [studies, q]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      if (!btnRef.current) return;
      const r = btnRef.current.getBoundingClientRect();
      const width = 340;
      const spaceBelow = window.innerHeight - r.bottom - 12;
      const spaceAbove = r.top - 12;
      const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
      const maxH = Math.max(180, Math.min(440, openUp ? spaceAbove : spaceBelow));
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const top = openUp ? Math.max(8, r.top - maxH - 4) : Math.min(r.bottom + 4, window.innerHeight - maxH - 8);
      setPos({ top, left, maxH, width });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => setIdx(0), [q, open, tab]);

  useEffect(() => {
    if (!open) return;
    const el = panelRef.current?.querySelector<HTMLElement>(`[data-idx="${idx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [idx, open]);

  function choose(i: number) {
    const s = filtered[i];
    if (!s) return;
    if (s.key === "custom_lab") {
      addStudy(s.key);
      return;
    }
    const exists = session.studies.some((e) => e.key === s.key);
    if (exists) {
      addStudyInstance(s.key);
      return;
    }
    addStudy(s.key);
  }

  function insertGroup(name: string, members: (typeof studies)[number][]) {
    const keys = members.filter((s) => picked[s.key]).map((s) => s.key);
    if (!keys.length) return;
    addStudyBundle(keys, name);
    setOpen(false);
    setGroupOpen(null);
    setPicked({});
  }

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        className="rounded-lg bg-teal px-2.5 py-1.5 text-sm font-bold text-paper"
        onClick={() => setOpen((v) => !v)}
        title="Добавить обследование"
        aria-label="Добавить обследование"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-1">
          <Plus className="size-3.5" /> обследование
        </span>
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: pos.top, left: pos.left, width: pos.width, height: pos.maxH }}
            className="fixed z-[80] flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
          >
            <div className="flex shrink-0 gap-0.5 border-b border-line bg-paper px-1 pt-1">
              {STUDY_GROUP_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTab(cat)}
                  className={`flex-1 rounded-t-md px-1 py-1.5 text-[10px] font-semibold tracking-wide uppercase ${
                    tab === cat ? "bg-surface text-teal" : "text-mute"
                  }`}
                >
                  {STUDY_GROUP_LABEL[cat]}
                  <span className="ml-0.5 font-normal opacity-70">{counts[cat] || 0}</span>
                </button>
              ))}
            </div>
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIdx((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIdx((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && !groupOpen) {
                  e.preventDefault();
                  choose(idx);
                }
              }}
              placeholder={`Найти · ${STUDY_GROUP_LABEL[tab]}  ↑↓ Enter`}
              className="shrink-0 border-b border-line bg-paper px-2.5 py-2 text-sm outline-none"
            />
            <button
              type="button"
              title={fieldsOn ? "Сейчас все показатели сразу в протоколе. Лишние скрываешь кликом." : "Сейчас показатели выключены. Включаешь только нужные."}
              className="shrink-0 border-b border-line px-2.5 py-1.5 text-left text-[11px] text-ink-soft"
              onClick={() => setSettings({ studyFieldsDefault: fieldsOn ? "off" : "on" })}
            >
              показатели по умолчанию: <b className="text-teal">{fieldsOn ? "включены" : "выключены"}</b>
            </button>
            <div className="min-h-0 flex-1 overflow-auto p-1.5">
              {groups.length > 0 && (
                <div className="mb-1.5">
                  <p className="px-1 pb-1 text-[10px] font-semibold tracking-wide text-mute uppercase">Группы</p>
                  {groups.map(([name, members]) => {
                    const openGroup = groupOpen === name;
                    const chosen = members.filter((s) => picked[s.key]).length;
                    return (
                      <div key={name} className="mb-1 rounded-lg border border-line bg-paper">
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-xs font-medium text-ink"
                          onClick={() => {
                            setGroupOpen(openGroup ? null : name);
                            setPicked({});
                          }}
                        >
                          <span className="min-w-0 flex-1">{name}</span>
                          <span className="text-[10px] font-normal text-mute">{members.length}</span>
                        </button>
                        {openGroup && (
                          <div className="border-t border-line px-2 py-1.5">
                            {members.map((s) => (
                              <label key={s.key} className="flex items-start gap-2 py-1 text-xs text-ink">
                                <input
                                  type="checkbox"
                                  className="mt-0.5"
                                  checked={!!picked[s.key]}
                                  onChange={() => setPicked((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                                />
                                <span>{s.label}</span>
                              </label>
                            ))}
                            <button
                              type="button"
                              disabled={!chosen}
                              className="mt-1 w-full rounded-md bg-teal px-2 py-1.5 text-xs font-semibold text-paper disabled:opacity-40"
                              onClick={() => insertGroup(name, members)}
                            >
                              Вставить выбранные{chosen ? ` (${chosen})` : ""}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {filtered.length === 0 && <p className="px-2 py-3 text-xs text-mute">Ничего не нашлось</p>}
              {filtered.map((s, i) => {
                const custom = s.key === "custom_lab";
                const on = custom
                  ? session.studies.some((e) => e.key === "custom_lab" || e.key.startsWith("custom_lab__"))
                  : session.studies.some((e) => e.key === s.key);
                const byIcd =
                  tab === "questionnaire" && dx
                    ? icdMatches(scaleFromStudyKey(s.key, liveScales())?.codes, dx)
                    : false;
                return (
                  <button
                    key={s.key}
                    type="button"
                    data-idx={i}
                    disabled={on && s.category !== "questionnaire" && !custom}
                    onMouseEnter={() => setIdx(i)}
                    onClick={() => choose(i)}
                    className={`mb-1 w-full rounded-lg border px-2.5 py-2 text-left text-xs font-medium last:mb-0 ${
                      on && !custom
                        ? "border-teal/30 bg-teal-soft text-teal"
                        : i === idx
                          ? "border-teal bg-teal-soft text-teal"
                          : "border-line bg-paper text-ink"
                    }`}
                  >
                    {s.label}
                    {byIcd ? (
                      <span className="ml-1 rounded bg-teal-soft px-1 text-[10px] font-semibold text-teal">по МКБ</span>
                    ) : null}
                    {s.hint ? (
                      <span className="mt-0.5 block text-[10px] font-normal opacity-80">{s.hint}</span>
                    ) : null}
                    {on ? (
                      <span className="font-normal opacity-80">
                        {custom ? " · ещё один" : s.category === "questionnaire" ? " · контроль" : " · добавлен"}
                      </span>
                    ) : (
                      ""
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function DeviationsSpoiler() {
  const { session, settings, patients } = useAppStore();
  const templates = useTemplates();
  const list = useMemo(
    () => collectDeviations(session.studies, getStudyLive, patientRefWho(patients.find((p) => p.id === session.patientId))),
    [session.studies, session.patientId, patients, templates.questionnaires],
  );
  const groups = useMemo(() => groupDeviations(list), [list]);
  const [open, setOpen] = useState(false);
  if (settings.studyDeviations === false || !list.length || typeof document === "undefined") return null;
  return createPortal(
    <section
      className="fixed inset-x-0 bottom-16 z-40 border-t border-warn-line bg-warn shadow-[0_-6px_20px_rgba(0,0,0,0.08)] md:bottom-0"
      aria-label="Отклонения"
    >
      <button type="button" className="mx-auto flex w-full max-w-3xl items-center gap-2 px-3 py-2 text-left" onClick={() => setOpen((v) => !v)}>
        <h4 className="text-sm font-medium">Отклонения</h4>
        <span className="rounded bg-danger-soft px-1.5 text-[10px] font-semibold text-danger">{list.length}</span>
        {!open && groups[0] ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-ink-soft">
            {groups[0].study}
            {groups[0].date ? ` · ${groups[0].date}` : ""}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <span className="text-[10px] text-mute">{open ? "свернуть" : "показать"}</span>
      </button>
      {open && (
        <div className="mx-auto max-h-[min(50vh,22rem)] w-full max-w-3xl space-y-2 overflow-auto border-t border-warn-line px-3 py-2">
          {groups.map((g) => (
            <div key={`${g.studyKey}-${g.date || ""}`}>
              <div className="text-[11px] font-semibold">
                {g.study}
                {g.date ? <span className="font-normal text-ink-soft"> · {g.date}</span> : null}
              </div>
              <ul className="mt-0.5 space-y-0.5 text-xs leading-snug">
                {g.items.map((d, i) => (
                  <li
                    key={`${d.label}-${i}`}
                    className={d.depth ? "ml-3 border-l border-warn-line pl-2" : undefined}
                  >
                    {d.label}: {d.value}
                    {d.normal ? <span className="text-ink-soft"> · норма {d.normal}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>,
    document.body,
  );
}
