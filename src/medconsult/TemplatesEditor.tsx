import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  getTemplates,
  resetTemplates,
  saveTemplates,
  seedTemplates,
  STD_DOC_BLOCKS,
  complaintOptionSubs,
  complaintOptionText,
  defaultLocalValue,
  objectivePointsText,
  type ComplaintTemplate,
  type DocKind,
  type GlobalTemplate,
  type ObjectiveTemplate,
  type TemplatesState,
  type VitaeChipTemplate,
  type VitaePreset,
  type VisitPack,
} from "./data/templates";
import { emptyScale, itemKind, type ScaleDef, type ScaleItem, type ScaleItemKind, type ScaleVerdict } from "./data/questionnaires";
import { searchIcd } from "./live";
import { Typeahead } from "./Typeahead";
import type { LocalItem, LocalPack, WorkKind } from "./types";
import { deleteDisease, diseaseKey, findDisease, listDiseases, saveDisease, type Disease } from "./diseases";
import StudiesTab from "@/legacy/components/StudiesTab";
import { FitTextarea } from "./StudyCard";
import { useAppStore } from "./store";
import { VitaeChipFields } from "./AnamnesisBuilders";
import { composeVitae, emptyVitae, normalizeVitae, withRemoved, VITAE_LINES, type VitaeDraft } from "./anamnesisChips";

type BlockTab = "vitae" | "packs" | "docs" | "questionnaires" | "studies";

function blockTab(id: string | undefined): BlockTab {
  if (id === "packs" || id === "docs" || id === "questionnaires" || id === "studies") return id;
  return "vitae";
}

function IcdCodesField({
  codes,
  onChange,
  placeholder = "МКБ: N40, гиперплаз… неполный код тоже",
}: {
  codes: string[];
  onChange: (c: string[]) => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => searchIcd(q, 12), [q]);
  function add(code: string) {
    const c = code.trim();
    if (!c) return;
    if (codes.some((x) => x.toUpperCase() === c.toUpperCase())) return;
    onChange([...codes, c]);
  }
  return (
    <div>
      {codes.length > 0 && (
        <div className="mb-1 flex flex-wrap gap-1">
          {codes.map((c) => (
            <span
              key={c}
              className="inline-flex items-center gap-0.5 rounded-full bg-teal-soft px-2 py-0.5 text-xs font-medium text-teal"
            >
              {c}
              <button type="button" className="text-mute" onClick={() => onChange(codes.filter((x) => x !== c))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <Typeahead
        value={q}
        onChange={setQ}
        items={hits.map((h) => ({ id: h.code, label: h.code, hint: h.title }))}
        onPick={(it) => add(it.id)}
        onSubmitCustom={add}
        placeholder={placeholder}
        emptyHint={q.trim() ? "Enter — как есть" : undefined}
      />
    </div>
  );
}

const ITEM_KINDS: { id: ScaleItemKind; label: string }[] = [
  { id: "score", label: "балл" },
  { id: "yesno", label: "да/нет" },
  { id: "choice", label: "варианты" },
  { id: "text", label: "текст" },
  { id: "heading", label: "заголовок" },
];

function formatOptions(it: ScaleItem) {
  return (it.options || []).map((o) => `${o.label}=${o.score ?? o.value}`).join("; ");
}

function parseOptions(raw: string): ScaleItem["options"] {
  return raw
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => {
      const m = s.match(/^(.*?)\s*=\s*(-?\d+(?:[.,]\d+)?)$/);
      if (m) return { value: String(i), label: m[1].trim(), score: Number(m[2].replace(",", ".")) };
      return { value: String(i), label: s, score: i };
    });
}

export function TemplatesEditor({
  layer = "blocks",
  initialSection,
}: {
  layer?: "blocks" | "packs" | "global" | "questionnaires" | "studies";
  initialSection?: BlockTab;
}) {
  const [tab, setTab] = useState<BlockTab>(blockTab(initialSection));
  const [data, setData] = useState<TemplatesState>(() => getTemplates());

  const echo = useRef(false);

  useEffect(() => {
    function reload() {
      if (echo.current) return;
      setData(getTemplates());
    }
    window.addEventListener("medconsult-templates", reload);
    return () => window.removeEventListener("medconsult-templates", reload);
  }, []);

  function persist(patch: Partial<TemplatesState>) {
    const next = { ...data, ...patch };
    setData(next);
    echo.current = true;
    saveTemplates(patch);
    echo.current = false;
  }

  const title =
    layer === "packs"
      ? "Наборы"
      : layer === "global"
        ? "Глобальные шаблоны"
        : layer === "questionnaires"
          ? "Анкеты"
          : layer === "studies"
            ? "Исследования"
            : "Блоки";

  return (
    <section className="mb-4 rounded-[10px] border border-line bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="font-display text-lg">{title}</h2>
        <button
          type="button"
          className="ml-auto text-xs text-mute"
          onClick={() => {
            resetTemplates();
            setData(seedTemplates());
          }}
          hidden={
            layer === "global" ||
            layer === "questionnaires" ||
            layer === "studies" ||
            (layer === "blocks" && (tab === "vitae" || tab === "packs"))
          }
        >
          сбросить к заводским
        </button>
      </div>
      {layer === "blocks" && (
        <>
          <p className="mb-2 text-xs text-ink-soft">
            Жалобы, анамнез жизни и статусы — в спойлерах. Наборы и виды блоков — вкладки здесь. Анкеты и исследования —
            отдельные пункты слева.
          </p>
          <div className="mb-3 flex flex-wrap gap-1">
            {(
              [
                ["vitae", "блоки"],
                ["packs", "наборы"],
                ["docs", "виды блоков"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  tab === id ? "bg-teal-soft font-semibold text-teal" : "border border-line bg-paper"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "vitae" && (
            <div className="space-y-2">
              <Fold title="Жалобы" hint="Словарь жалоб для приёма. Опции и подпункты выпадают списком в протоколе.">
                <ComplaintDictEditor items={data.complaints} onChange={(complaints) => persist({ complaints })} />
              </Fold>
              <Fold title="Анамнез жизни" hint="Те же чипы, что на приёме. У шаблона свои значения, на приёме выбирается один.">
                <VitaeChipsEditor items={data.vitaeChips || []} onChange={(vitaeChips) => persist({ vitaeChips })} />
              </Fold>
              <Fold title="Перенесённые заболевания" hint="Один список с карточками болезней. Чипы на приёме берутся отсюда. «i» есть, если кроме названия что-то заполнено.">
                <PastDiseaseEditor items={data.chronic} onChange={(chronic) => persist({ chronic })} />
              </Fold>
              <Fold title="Операции" hint="Свои операции с приёма тоже попадают сюда.">
                <PresetEditor
                  items={data.surgeries}
                  onChange={(surgeries) => persist({ surgeries })}
                  describe
                />
              </Fold>
              <Fold title="Объективный статус" hint="Список названий. Клик открывает окно.">
                <ObjectiveEditor items={data.objective || []} onChange={(objective) => persist({ objective })} />
              </Fold>
              <Fold title="Локальный статус" hint="Список названий. Клик открывает окно.">
                <PacksEditor packs={data.localPacks} onChange={(localPacks) => persist({ localPacks })} />
              </Fold>
            </div>
          )}
          {tab === "packs" && (
            <VisitPacksEditor
              packs={data.visitPacks}
              localPacks={data.localPacks}
              docKinds={data.docKinds}
              onChange={(visitPacks) => persist({ visitPacks })}
            />
          )}
          {tab === "docs" && <DocKindsEditor items={data.docKinds} onChange={(docKinds) => persist({ docKinds })} />}
        </>
      )}
      {layer === "questionnaires" && (
        <QuestionnaireEditor items={data.questionnaires} onChange={(questionnaires) => persist({ questionnaires })} />
      )}
      {layer === "studies" && <StudiesTab />}
      {layer === "packs" && (
        <VisitPacksEditor
          packs={data.visitPacks}
          localPacks={data.localPacks}
          docKinds={data.docKinds}
          onChange={(visitPacks) => persist({ visitPacks })}
        />
      )}
      {layer === "global" && (
        <GlobalTemplatesEditor
          items={data.globalTemplates || []}
          docKinds={data.docKinds}
          onChange={(globalTemplates) => persist({ globalTemplates })}
        />
      )}
    </section>
  );
}

function reorderList<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  return next;
}

function Fold({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border border-line bg-paper">
      <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs font-semibold" onClick={() => setOpen((v) => !v)}>
        <span className="text-mute">{open ? "▾" : "▸"}</span>
        {title}
      </button>
      {open && (
        <div className="mc-rise border-t border-line/70 px-2 py-2">
          {hint ? <p className="mb-2 text-xs text-ink-soft">{hint}</p> : null}
          {children}
        </div>
      )}
    </div>
  );
}

function ItemFold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border border-line/70 bg-surface">
      <button type="button" className="flex w-full items-center gap-1 px-2 py-1 text-left text-sm" onClick={() => setOpen((v) => !v)}>
        <span className="w-3 text-[10px] text-mute">{open ? "▾" : "▸"}</span>
        <span className="min-w-0 flex-1 truncate">{title.trim() || "без названия"}</span>
      </button>
      {open && <div className="mc-rise px-2 pb-2">{children}</div>}
    </div>
  );
}

const EMPTY_DISEASE = { classification: "", diagnosis: "", treatment: "", prevention: "", extra: "" };

function diseaseBody(name: string): Disease {
  return findDisease(name) || { name, ...EMPTY_DISEASE };
}

function writeDisease(name: string, patch: Partial<Disease>) {
  const n = name.trim();
  if (!n) return;
  const prev = diseaseBody(n);
  saveDisease({ ...prev, ...patch, name: n });
}

function PastDiseaseEditor({ items, onChange }: { items: VitaePreset[]; onChange: (p: VitaePreset[]) => void }) {
  const [diseases, setDiseases] = useState<Disease[]>(() => listDiseases());
  useEffect(() => {
    const sync = () => setDiseases(listDiseases());
    window.addEventListener("medconsult-diseases", sync);
    return () => window.removeEventListener("medconsult-diseases", sync);
  }, []);
  const sig = items.map((p) => p.label.trim().toLowerCase()).join("\n");
  const diseaseSig = diseases.map((d) => d.name.trim().toLowerCase()).join("\n");
  useEffect(() => {
    const have = new Set(sig.split("\n").filter(Boolean));
    const extra = diseases.filter((d) => d.name.trim() && !have.has(d.name.trim().toLowerCase()));
    if (!extra.length) return;
    onChange([
      ...items,
      ...extra.map((d, i) => ({ id: `dis_${Date.now().toString(36)}_${i}`, label: d.name })),
    ]);
    // merge orphan disease cards into the chip list once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, diseaseSig]);

  function patch(i: number, p: Partial<VitaePreset>) {
    onChange(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }

  function rename(i: number, label: string) {
    const prevLabel = items[i]?.label || "";
    patch(i, { label });
    const body = diseaseBody(prevLabel);
    if (prevLabel.trim() && diseaseKey(prevLabel) !== diseaseKey(label)) deleteDisease(prevLabel);
    if (label.trim()) saveDisease({ ...body, name: label.trim() });
  }

  return (
    <div className="space-y-1">
      {items.map((it, i) => {
        const body = diseaseBody(it.label);
        return (
          <ItemFold key={it.id} title={it.label}>
            <div className="flex flex-wrap items-center gap-1">
              <input
                value={it.label}
                onChange={(e) => rename(i, e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
              />
              <label className="flex items-center gap-1 text-[11px] text-mute">
                <input type="checkbox" checked={!!it.needsDate} onChange={(e) => patch(i, { needsDate: e.target.checked })} />
                дата
              </label>
              {it.needsDate && (
                <input
                  value={it.emptyDateText || ""}
                  onChange={(e) => patch(i, { emptyDateText: e.target.value })}
                  placeholder="если пусто"
                  className="w-24 rounded-md border border-line bg-paper px-1 py-1 text-xs"
                />
              )}
              <button
                type="button"
                className="text-xs font-medium text-teal"
                onClick={() => {
                  const label = `${it.label} (копия)`;
                  onChange([...items, { ...it, id: `p_${Date.now()}`, label }]);
                  if (it.label.trim()) saveDisease({ ...body, name: label });
                }}
              >
                копия
              </button>
              <button
                type="button"
                className="text-xs text-danger"
                onClick={() => {
                  onChange(items.filter((_, j) => j !== i));
                  if (it.label.trim()) deleteDisease(it.label);
                }}
              >
                ×
              </button>
            </div>
            <textarea value={body.classification} onChange={(e) => writeDisease(it.label, { classification: e.target.value })} rows={2} placeholder="классификация" className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs" />
            <textarea value={body.diagnosis} onChange={(e) => writeDisease(it.label, { diagnosis: e.target.value })} rows={2} placeholder="диагностика" className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs" />
            <textarea value={body.treatment} onChange={(e) => writeDisease(it.label, { treatment: e.target.value })} rows={2} placeholder="лечение" className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs" />
            <textarea value={body.prevention} onChange={(e) => writeDisease(it.label, { prevention: e.target.value })} rows={2} placeholder="профилактика" className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs" />
            <textarea value={body.extra} onChange={(e) => writeDisease(it.label, { extra: e.target.value })} rows={2} placeholder="дополнительная информация" className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs" />
          </ItemFold>
        );
      })}
      <button
        type="button"
        className="mt-1 text-xs font-medium text-teal"
        onClick={() => onChange([...items, { id: `p_${Date.now()}`, label: "новое" }])}
      >
        + пункт
      </button>
    </div>
  );
}

function linesText(value: string[]) {
  return value.join("\n");
}

function textLines(raw: string) {
  return raw.split("\n");
}

function blankGlobal(): GlobalTemplate {
  return {
    id: `gtpl_${Date.now().toString(36)}`,
    name: "новый шаблон",
    codes: [],
    kind: "primary",
    stdBlocks: STD_DOC_BLOCKS.map((b) => b.id),
    extraKinds: [],
    complaints: [],
    anamnesis: "",
    anamnesisVitae: "",
    objective: "",
    localStatus: [],
    diagnosisCode: "",
    diagnosisTitle: "",
    recommendations: [],
    notes: "",
  };
}

function GlobalTemplatesEditor({
  items,
  docKinds,
  onChange,
}: {
  items: GlobalTemplate[];
  docKinds: DocKind[];
  onChange: (items: GlobalTemplate[]) => void;
}) {
  const [sel, setSel] = useState(items[0]?.id || "");
  const current = items.find((p) => p.id === sel) || items[0];

  function patch(p: Partial<GlobalTemplate>) {
    if (!current) return;
    onChange(items.map((x) => (x.id === current.id ? { ...x, ...p } : x)));
  }

  function toggleBlock(id: string) {
    if (!current) return;
    const set = new Set(current.stdBlocks);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    patch({ stdBlocks: [...set] });
  }

  function toggleExtra(id: string) {
    if (!current) return;
    const set = new Set(current.extraKinds);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    patch({ extraKinds: [...set] });
  }

  function takeFromProtocol() {
    if (!current) return;
    const s = useAppStore.getState().session;
    const all = STD_DOC_BLOCKS.map((b) => b.id);
    const stdBlocks = s.mode === "document" ? s.docStd || [] : all.filter((id) => !s.hiddenBlocks.includes(id));
    const kind = s.mode === "document" ? "document" : s.mode === "study" ? "study" : s.visitKind;
    patch({
      kind,
      stdBlocks,
      extraKinds: (s.extraBlocks || []).map((b) => b.kindId),
      complaints: [...(s.complaints || [])],
      anamnesis: s.anamnesis || "",
      anamnesisVitae: s.anamnesisVitae || "",
      objective: s.objective || "",
      localStatus: [...(s.localStatus || [])],
      diagnosisCode: s.diagnosisCode || "",
      diagnosisTitle: s.diagnosisTitle || "",
      recommendations: [...(s.recommendations || [])],
      notes: s.notes || "",
    });
  }

  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">
        Глобальный шаблон — какие блоки открыть и что в них уже написано. На протоколе кнопка «шаблон». Пустые поля при
        вставке не затирают то, что уже введено.
      </p>
      <div className="mb-2 flex flex-wrap gap-1">
        {items.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSel(p.id)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              current?.id === p.id ? "bg-teal text-paper" : "border border-line bg-paper"
            }`}
          >
            {p.name || "без названия"}
          </button>
        ))}
        <button
          type="button"
          className="rounded-full border border-dashed border-teal/50 px-2.5 py-1 text-xs font-medium text-teal"
          onClick={() => {
            const next = blankGlobal();
            onChange([...items, next]);
            setSel(next.id);
          }}
        >
          + шаблон
        </button>
      </div>
      {current ? (
        <div className="space-y-2 rounded-lg border border-line bg-paper p-2">
          <div className="flex flex-wrap gap-1">
            <input
              value={current.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="название, напр. цистит первичный"
              className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
            <button type="button" className="text-xs text-teal" onClick={takeFromProtocol}>
              взять с протокола
            </button>
            <button
              type="button"
              className="text-xs text-danger"
              onClick={() => {
                const next = items.filter((p) => p.id !== current.id);
                onChange(next);
                setSel(next[0]?.id || "");
              }}
            >
              ×
            </button>
          </div>
          <div>
            <div className="text-[10px] tracking-wide text-mute uppercase">МКБ</div>
            <IcdCodesField codes={current.codes} onChange={(codes) => patch({ codes })} />
          </div>
          <div>
            <div className="text-[10px] tracking-wide text-mute uppercase">вид</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {(
                [
                  ["primary", "первичный"],
                  ["followup", "повторный"],
                  ["study", "обследование"],
                  ["document", "другой документ"],
                ] as [WorkKind, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => patch({ kind: id })}
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    current.kind === id ? "bg-teal-soft font-medium text-teal" : "border border-line bg-surface"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-wide text-mute uppercase">блоки</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {STD_DOC_BLOCKS.map((b) => {
                const on = current.stdBlocks.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBlock(b.id)}
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-surface"
                    }`}
                  >
                    {b.title}
                  </button>
                );
              })}
            </div>
          </div>
          {docKinds.length > 0 && (
            <div>
              <div className="text-[10px] tracking-wide text-mute uppercase">доп. блоки</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {docKinds.map((b) => {
                  const on = current.extraKinds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleExtra(b.id)}
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-surface"
                      }`}
                    >
                      {b.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">жалобы, каждая с новой строки</span>
            <textarea
              value={linesText(current.complaints)}
              onChange={(e) => patch({ complaints: textLines(e.target.value) })}
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">анамнез заболевания</span>
            <textarea
              value={current.anamnesis}
              onChange={(e) => patch({ anamnesis: e.target.value })}
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">анамнез жизни</span>
            <textarea
              value={current.anamnesisVitae}
              onChange={(e) => patch({ anamnesisVitae: e.target.value })}
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">объективный статус</span>
            <textarea
              value={current.objective}
              onChange={(e) => patch({ objective: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">локальный статус, каждая строка — чип</span>
            <textarea
              value={linesText(current.localStatus)}
              onChange={(e) => patch({ localStatus: textLines(e.target.value) })}
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
          <div className="flex flex-wrap gap-1">
            <input
              value={current.diagnosisCode}
              onChange={(e) => patch({ diagnosisCode: e.target.value })}
              placeholder="код МКБ"
              className="w-28 rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
            <input
              value={current.diagnosisTitle}
              onChange={(e) => patch({ diagnosisTitle: e.target.value })}
              placeholder="формулировка диагноза"
              className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </div>
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">назначения, каждое с новой строки</span>
            <textarea
              value={linesText(current.recommendations)}
              onChange={(e) => patch({ recommendations: textLines(e.target.value) })}
              rows={3}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="text-[10px] tracking-wide text-mute uppercase">заметки</span>
            <textarea
              value={current.notes}
              onChange={(e) => patch({ notes: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
          </label>
        </div>
      ) : (
        <p className="text-xs text-mute">Пока нет шаблонов — нажми «+ шаблон».</p>
      )}
    </div>
  );
}

function VisitPacksEditor({
  packs,
  localPacks,
  docKinds,
  onChange,
}: {
  packs: VisitPack[];
  localPacks: LocalPack[];
  docKinds: DocKind[];
  onChange: (p: VisitPack[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const current = packs.find((p) => p.id === openId);

  function patch(p: Partial<VisitPack>) {
    if (!current) return;
    onChange(packs.map((x) => (x.id === current.id ? { ...x, ...p } : x)));
  }

  function toggleArr(key: "stdBlocks" | "extraKinds" | "localPackIds", id: string) {
    if (!current) return;
    const set = new Set(current[key]);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    patch({ [key]: [...set] } as Partial<VisitPack>);
  }

  return (
    <div className="space-y-1">
      <p className="text-xs text-ink-soft">
        Набор — какие блоки открыть, без готового текста. Список названий, правка в окне. На протоколе кнопка «набор».
        Готовый текст — во вкладке «Глобальные».
      </p>
      {packs.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => setOpenId(p.id)}
          className="flex w-full items-center rounded-md border border-line bg-paper px-2 py-1.5 text-left text-sm"
        >
          <span className="min-w-0 flex-1 truncate">{p.name.trim() || "без названия"}</span>
        </button>
      ))}
      <button
        type="button"
        className="text-xs font-medium text-teal"
        onClick={() => {
          const id = `pack_${Date.now()}`;
          const next: VisitPack = {
            id,
            name: "новый набор",
            kind: "primary",
            codes: [],
            stdBlocks: STD_DOC_BLOCKS.map((b) => b.id),
            extraKinds: [],
            localPackIds: [],
          };
          onChange([...packs, next]);
          setOpenId(id);
        }}
      >
        + набор
      </button>
      {current && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-3 sm:items-center">
              <div
                className="max-h-[88vh] w-full max-w-lg overflow-auto rounded-xl border border-line bg-surface p-3 shadow-lg"
                role="dialog"
                aria-modal="true"
              >
                <div className="mb-2 flex items-center gap-2">
                  <div className="text-sm font-semibold">Набор</div>
                  <button type="button" className="ml-auto text-xs text-mute" onClick={() => setOpenId(null)}>
                    закрыть
                  </button>
                </div>
                <div className="space-y-2 rounded-lg border border-line bg-paper p-2">
                  <div className="flex flex-wrap gap-1">
                    <input
                      value={current.name}
                      onChange={(e) => patch({ name: e.target.value })}
                      placeholder="название, напр. ДГПЖ первичный"
                      className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
                    />
                    <button
                      type="button"
                      className="text-[11px] font-medium text-teal"
                      onClick={() => {
                        const id = `pack_${Date.now().toString(36)}`;
                        const copy: VisitPack = {
                          ...current,
                          id,
                          name: `${current.name || "набор"} (копия)`,
                          codes: [...current.codes],
                          stdBlocks: [...current.stdBlocks],
                          extraKinds: [...current.extraKinds],
                          localPackIds: [...current.localPackIds],
                        };
                        const at = packs.findIndex((x) => x.id === current.id);
                        const next = packs.slice();
                        next.splice(at + 1, 0, copy);
                        onChange(next);
                        setOpenId(id);
                      }}
                    >
                      копия
                    </button>
                    <button
                      type="button"
                      className="text-xs text-danger"
                      onClick={() => {
                        onChange(packs.filter((x) => x.id !== current.id));
                        setOpenId(null);
                      }}
                    >
                      ×
                    </button>
                  </div>
          <div>
            <div className="text-[10px] tracking-wide text-mute uppercase">блоки протокола</div>
            <p className="mt-0.5 text-[10px] text-ink-soft">Порядок здесь — порядок на протоколе, когда выбран этот набор.</p>
            <div className="mt-1 space-y-1">
              {current.stdBlocks.map((id, i) => {
                const b = STD_DOC_BLOCKS.find((x) => x.id === id);
                if (!b) return null;
                return (
                  <div key={id} className="flex items-center gap-1">
                    <button
                      type="button"
                      className="rounded border border-line px-1.5 text-xs text-ink-soft disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => {
                        const stdBlocks = [...current.stdBlocks];
                        [stdBlocks[i - 1], stdBlocks[i]] = [stdBlocks[i], stdBlocks[i - 1]];
                        patch({ stdBlocks });
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="rounded border border-line px-1.5 text-xs text-ink-soft disabled:opacity-30"
                      disabled={i === current.stdBlocks.length - 1}
                      onClick={() => {
                        const stdBlocks = [...current.stdBlocks];
                        [stdBlocks[i + 1], stdBlocks[i]] = [stdBlocks[i], stdBlocks[i + 1]];
                        patch({ stdBlocks });
                      }}
                    >
                      ↓
                    </button>
                    <span className="min-w-0 flex-1 text-xs">{b.title}</span>
                    <button type="button" className="text-xs text-danger" onClick={() => toggleArr("stdBlocks", id)}>
                      убрать
                    </button>
                  </div>
                );
              })}
            </div>
            {STD_DOC_BLOCKS.some((b) => !current.stdBlocks.includes(b.id)) && (
              <div className="mt-1 flex flex-wrap gap-1">
                {STD_DOC_BLOCKS.filter((b) => !current.stdBlocks.includes(b.id)).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleArr("stdBlocks", b.id)}
                    className="rounded-full border border-dashed border-teal/50 px-2 py-0.5 text-xs text-teal"
                  >
                    + {b.title}
                  </button>
                ))}
              </div>
            )}
          </div>
          {docKinds.length > 0 && (
            <div>
              <div className="text-[10px] tracking-wide text-mute uppercase">доп. блоки</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {docKinds.map((b) => {
                  const on = current.extraKinds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleArr("extraKinds", b.id)}
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-surface"
                      }`}
                    >
                      {b.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {localPacks.length > 0 && (
            <div>
              <div className="text-[10px] tracking-wide text-mute uppercase">пакеты локального статуса</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {localPacks.map((b) => {
                  const on = current.localPackIds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleArr("localPackIds", b.id)}
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        on ? "bg-teal-soft font-medium text-teal" : "border border-line bg-surface"
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {packs.length === 0 && <p className="text-xs text-mute">Пока нет наборов — нажми «+ набор».</p>}
    </div>
  );
}

function QuestionnaireEditor({
  items,
  onChange,
}: {
  items: ScaleDef[];
  onChange: (p: ScaleDef[]) => void;
}) {
  const [sel, setSel] = useState(items[0]?.totalKey || "");
  const current = items.find((s) => s.totalKey === sel) || items[0];

  function patch(p: Partial<ScaleDef>) {
    if (!current) return;
    onChange(items.map((x) => (x.totalKey === current.totalKey ? { ...x, ...p } : x)));
  }

  function patchItem(i: number, p: Partial<ScaleItem>) {
    if (!current) return;
    patch({ items: current.items.map((it, idx) => (idx === i ? { ...it, ...p } : it)) });
  }

  function patchVerdict(i: number, p: Partial<ScaleVerdict>) {
    if (!current) return;
    const list = [...(current.verdicts || [])];
    list[i] = { ...list[i], ...p };
    patch({ verdicts: list });
  }

  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">
        Каждая анкета вставляется отдельно. МКБ — чтобы предлагать её при диагнозе. Типы вопросов: балл, да/нет, варианты,
        текст, заголовок блока. Сумма и вердикт — если нужно.
      </p>
      <div className="mb-2 flex flex-wrap gap-1">
        {items.map((s) => (
          <button
            key={s.totalKey}
            type="button"
            onClick={() => setSel(s.totalKey)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              current?.totalKey === s.totalKey ? "bg-teal text-paper" : "border border-line bg-paper"
            }`}
          >
            {s.title || "без названия"}
          </button>
        ))}
        <button
          type="button"
          className="rounded-full border border-dashed border-teal/50 px-2.5 py-1 text-xs font-medium text-teal"
          onClick={() => {
            const next = emptyScale();
            onChange([...items, next]);
            setSel(next.totalKey);
          }}
        >
          + анкета
        </button>
      </div>
      {current ? (
        <div className="space-y-2 rounded-lg border border-line bg-paper p-2">
          <div className="flex flex-wrap gap-1">
            <input
              value={current.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="название, напр. IPSS"
              className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
            <button
              type="button"
              className="text-xs text-danger"
              onClick={() => {
                const next = items.filter((s) => s.totalKey !== current.totalKey);
                onChange(next);
                setSel(next[0]?.totalKey || "");
              }}
            >
              ×
            </button>
          </div>
          <input
            value={current.hint}
            onChange={(e) => patch({ hint: e.target.value })}
            placeholder="подсказка под названием"
            className="w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
          />
          <div>
            <div className="text-[10px] tracking-wide text-mute uppercase">МКБ</div>
            <IcdCodesField codes={current.codes || []} onChange={(codes) => patch({ codes })} />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={current.sum !== false}
              onChange={(e) => patch({ sum: e.target.checked })}
            />
            считать сумму баллов
          </label>
          <div>
            <div className="text-[10px] tracking-wide text-mute uppercase">вердикт по сумме</div>
            {(current.verdicts || []).map((v, i) => (
              <div key={i} className="mt-1 flex flex-wrap items-center gap-1">
                <input
                  value={v.min}
                  onChange={(e) => patchVerdict(i, { min: Number(e.target.value) })}
                  className="w-12 rounded-md border border-line bg-surface px-1 py-1 text-center text-xs tabular-nums"
                  title="от"
                />
                <span className="text-[10px] text-mute">–</span>
                <input
                  value={v.max}
                  onChange={(e) => patchVerdict(i, { max: Number(e.target.value) })}
                  className="w-12 rounded-md border border-line bg-surface px-1 py-1 text-center text-xs tabular-nums"
                  title="до"
                />
                <input
                  value={v.text}
                  onChange={(e) => patchVerdict(i, { text: e.target.value })}
                  placeholder="лёгкие"
                  className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
                />
                <label className="flex items-center gap-1 text-[10px] text-ink-soft">
                  <input
                    type="checkbox"
                    checked={!!v.flag}
                    onChange={(e) => patchVerdict(i, { flag: e.target.checked })}
                  />
                  откл.
                </label>
                <button
                  type="button"
                  className="text-xs text-danger"
                  onClick={() => patch({ verdicts: (current.verdicts || []).filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="mt-1 text-xs font-medium text-teal"
              onClick={() =>
                patch({
                  verdicts: [...(current.verdicts || []), { min: 0, max: 0, text: "норма" }],
                })
              }
            >
              + вердикт
            </button>
          </div>
          <div className="text-[10px] tracking-wide text-mute uppercase">вопросы</div>
          {current.items.map((it, i) => {
            const kind = itemKind(it);
            return (
              <div key={it.key} className="rounded-md border border-line bg-surface p-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <input
                    value={it.label}
                    onChange={(e) => patchItem(i, { label: e.target.value })}
                    placeholder={kind === "heading" ? "заголовок блока" : "вопрос"}
                    className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
                  />
                  <select
                    value={kind}
                    onChange={(e) => {
                      const next = e.target.value as ScaleItemKind;
                      const extra: Partial<ScaleItem> = { kind: next };
                      if (next === "yesno") {
                        extra.min = 0;
                        extra.max = 1;
                        extra.binary = true;
                      } else if (next === "heading" || next === "text") {
                        extra.skipSum = true;
                      } else {
                        extra.binary = false;
                        extra.skipSum = false;
                      }
                      patchItem(i, extra);
                    }}
                    className="rounded-md border border-line bg-paper px-1 py-1 text-[11px]"
                  >
                    {ITEM_KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="text-[11px] text-mute disabled:opacity-30"
                    disabled={i === 0}
                    title="Выше"
                    onClick={() => {
                      if (i === 0) return;
                      const next = [...current.items];
                      const [row] = next.splice(i, 1);
                      next.splice(i - 1, 0, row);
                      patch({ items: next });
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="text-[11px] text-mute disabled:opacity-30"
                    disabled={i === current.items.length - 1}
                    title="Ниже"
                    onClick={() => {
                      if (i === current.items.length - 1) return;
                      const next = [...current.items];
                      const [row] = next.splice(i, 1);
                      next.splice(i + 1, 0, row);
                      patch({ items: next });
                    }}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="text-[11px] font-medium text-teal"
                    title="Копия пункта"
                    onClick={() => {
                      const copy: ScaleItem = {
                        ...it,
                        key: `${it.key}_c_${Date.now().toString(36)}`,
                        options: it.options?.map((o) => ({ ...o })),
                      };
                      const next = [...current.items];
                      next.splice(i + 1, 0, copy);
                      patch({ items: next });
                    }}
                  >
                    копия
                  </button>
                  <button
                    type="button"
                    className="text-xs text-danger"
                    onClick={() => patch({ items: current.items.filter((_, j) => j !== i) })}
                  >
                    ×
                  </button>
                </div>
                {kind === "score" && (
                  <div className="mt-1 flex items-center gap-1">
                    <input
                      value={it.min}
                      onChange={(e) => patchItem(i, { min: Number(e.target.value) || 0 })}
                      className="w-12 rounded-md border border-line bg-paper px-1 py-1 text-center text-xs tabular-nums"
                      title="мин"
                    />
                    <span className="text-[10px] text-mute">–</span>
                    <input
                      value={it.max}
                      onChange={(e) => patchItem(i, { max: Number(e.target.value) || 0 })}
                      className="w-12 rounded-md border border-line bg-paper px-1 py-1 text-center text-xs tabular-nums"
                      title="макс"
                    />
                  </div>
                )}
                {kind === "choice" && (
                  <input
                    value={formatOptions(it)}
                    onChange={(e) => patchItem(i, { options: parseOptions(e.target.value) })}
                    placeholder="нет=0; редко=1; часто=2"
                    className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs"
                  />
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="text-xs font-medium text-teal"
              onClick={() =>
                patch({
                  items: [
                    ...current.items,
                    {
                      key: `${current.totalKey}_${current.items.length + 1}_${Date.now().toString(36)}`,
                      label: `вопрос ${current.items.length + 1}`,
                      min: 0,
                      max: 5,
                      kind: "score",
                    },
                  ],
                })
              }
            >
              + вопрос
            </button>
            <button
              type="button"
              className="text-xs font-medium text-teal"
              onClick={() =>
                patch({
                  items: [
                    ...current.items,
                    {
                      key: `${current.totalKey}_h_${Date.now().toString(36)}`,
                      label: "блок",
                      min: 0,
                      max: 0,
                      kind: "heading",
                      skipSum: true,
                    },
                  ],
                })
              }
            >
              + заголовок
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-mute">Пока нет анкет — нажми «+ анкета».</p>
      )}
    </div>
  );
}

type StatusPoint = { id: string; label: string; options: { text: string; options?: string[] }[]; defaultOption?: string };

function pointsText(points: StatusPoint[]) {
  return objectivePointsText(points);
}

function ChipLabel({ text, onCommit }: { text: string; onCommit: (next: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(text);
  const cancel = useRef(false);
  if (!edit) {
    return (
      <button
        type="button"
        title="Править текст"
        className="text-left"
        onClick={() => {
          cancel.current = false;
          setDraft(text);
          setEdit(true);
        }}
      >
        {text}
      </button>
    );
  }
  return (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.preventDefault();
          cancel.current = true;
          setEdit(false);
        }
      }}
      onBlur={() => {
        if (!cancel.current) onCommit(draft);
        cancel.current = false;
        setEdit(false);
      }}
      className="bg-transparent text-[11px] text-inherit outline-none"
      style={{ width: `${Math.max(3, draft.length + 1)}ch` }}
    />
  );
}

function NormField({ value, onCommit }: { value: string; onCommit: (raw: string) => void }) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  return (
    <input
      value={text}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => {
        focused.current = false;
        const next = e.currentTarget.value.replace(/[ \t]+/g, " ").trim();
        setText(next);
        if (next !== value) onCommit(next);
      }}
      placeholder="формулировка нормы"
      className="mt-0.5 w-full rounded-md border border-line bg-paper px-2 py-1 text-sm normal-case"
    />
  );
}

function PointTree({
  points,
  onChange,
  addLabel = "+ пункт",
  normMode = false,
}: {
  points: StatusPoint[];
  onChange: (next: StatusPoint[]) => void;
  addLabel?: string;
  normMode?: boolean;
}) {
  const [openOpt, setOpenOpt] = useState<string | null>(null);
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [optDraft, setOptDraft] = useState<Record<string, string>>({});
  const [subDraft, setSubDraft] = useState<Record<string, string>>({});

  function patch(i: number, p: Partial<StatusPoint>) {
    onChange(points.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= points.length) return;
    const next = points.slice();
    const [row] = next.splice(i, 1);
    next.splice(j, 0, row);
    onChange(next);
  }

  function addOption(i: number, raw: string) {
    const t = raw.trim();
    if (!t) return;
    const cur = points[i];
    if (!cur || cur.options.some((o) => o.text.toLowerCase() === t.toLowerCase())) return;
    patch(i, { options: [...cur.options, { text: t }] });
    setOptDraft((d) => ({ ...d, [cur.id]: "" }));
  }

  function addSub(i: number, option: string, raw: string, draftKey: string) {
    const t = raw.trim();
    if (!t) return;
    const cur = points[i];
    if (!cur) return;
    patch(i, {
      options: cur.options.map((o) => {
        if (o.text.toLowerCase() !== option.toLowerCase()) return o;
        const kids = o.options || [];
        if (kids.some((s) => s.toLowerCase() === t.toLowerCase())) return o;
        return { ...o, options: [...kids, t] };
      }),
    });
    setSubDraft((d) => ({ ...d, [draftKey]: "" }));
  }

  function dropOption(i: number, text: string) {
    const cur = points[i];
    if (!cur) return;
    const options = cur.options.filter((x) => x.text.toLowerCase() !== text.toLowerCase());
    const still = (cur.defaultOption || "").trim();
    const defaultOption = still && options.some((o) => o.text.toLowerCase() === still.toLowerCase()) ? still : "";
    patch(i, { options, defaultOption });
  }

  function renameOption(i: number, oi: number, nextRaw: string) {
    const next = nextRaw.trim();
    const cur = points[i];
    const from = cur?.options[oi]?.text ?? "";
    if (!cur || !next || next === from) return;
    if (cur.options.some((o, j) => j !== oi && o.text.toLowerCase() === next.toLowerCase())) return;
    const options = cur.options.map((o, j) => (j === oi ? { ...o, text: next } : o));
    const wasDefault = (cur.defaultOption || "").trim().toLowerCase() === from.toLowerCase();
    patch(i, wasDefault ? { options, defaultOption: next } : { options });
  }

  function renameSub(i: number, oi: number, si: number, nextRaw: string) {
    const next = nextRaw.trim();
    const cur = points[i];
    const kids = cur?.options[oi]?.options || [];
    const from = kids[si] ?? "";
    if (!cur || !next || next === from) return;
    if (kids.some((s, j) => j !== si && s.toLowerCase() === next.toLowerCase())) return;
    patch(i, {
      options: cur.options.map((o, j) =>
        j === oi ? { ...o, options: kids.map((s, k) => (k === si ? next : s)) } : o,
      ),
    });
  }

  function setNorm(i: number, raw: string) {
    const cur = points[i];
    if (!cur) return;
    const prev = (cur.defaultOption || "").trim().toLowerCase();
    const normOpt = prev ? cur.options.find((o) => o.text.trim().toLowerCase() === prev) : undefined;
    const rest = prev ? cur.options.filter((o) => o.text.trim().toLowerCase() !== prev) : cur.options.slice();
    const trimmed = raw.replace(/\s+/g, " ").trim();
    const options = trimmed
      ? [{ text: trimmed, options: normOpt?.options || [] }, ...rest.filter((o) => o.text.trim().toLowerCase() !== trimmed.toLowerCase())]
      : rest;
    patch(i, { options, defaultOption: trimmed });
  }

  return (
    <div className="space-y-1.5">
      <p className="text-[10px] text-ink-soft">
        {normMode
          ? "Норма встаёт в протокол сама. Патология — если на приёме выбрана вместо нормы."
          : "↑↓ меняют порядок. Клик по чипу правит текст. «умолч.» — значение по умолчанию."}
      </p>
      {points.map((it, i) => (
        <div key={it.id} className="rounded-md border border-line/70 bg-surface px-2 py-1.5">
          <div className="flex items-start gap-1">
            <div className="flex shrink-0 flex-col">
              <button
                type="button"
                className="px-1 text-[11px] leading-none text-mute disabled:opacity-30"
                disabled={i === 0}
                title="Выше"
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="px-1 text-[11px] leading-none text-mute disabled:opacity-30"
                disabled={i === points.length - 1}
                title="Ниже"
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
            </div>
            <FitTextarea
              value={it.label}
              onChange={(v) => patch(i, { label: v })}
              placeholder="пункт"
              className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
            />
            {!normMode && (
            <button
              type="button"
              className="shrink-0 rounded-full border border-dashed border-teal/50 px-2 py-0.5 text-[11px] font-medium text-teal"
              onClick={() => setOpenOpt((v) => (v === it.id ? null : it.id))}
            >
              +опция
            </button>
            )}
            <button type="button" className="text-xs text-danger" onClick={() => onChange(points.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
          {normMode ? (
            <div className="mt-1 ml-4 space-y-1">
              <label className="block text-[10px] tracking-wide text-mute uppercase">
                норма
                <NormField value={it.defaultOption ?? ""} onCommit={(next) => setNorm(i, next)} />
              </label>
              <div className="text-[10px] tracking-wide text-mute uppercase">патология</div>
              <div className="flex flex-col gap-1">
                {it.options
                  .map((raw, oi) => ({ raw, oi }))
                  .filter(({ raw }) => {
                    const n = (it.defaultOption || "").trim().toLowerCase();
                    return !n || raw.text.trim().toLowerCase() !== n;
                  })
                  .map(({ raw, oi }) => {
                    const kids = raw.options || [];
                    const subKey = `${it.id}:${oi}`;
                    return (
                      <div key={`${raw.text}:${oi}`}>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-danger-soft px-2 py-0.5 text-[11px] text-danger">
                          <ChipLabel text={raw.text} onCommit={(next) => renameOption(i, oi, next)} />
                          <button type="button" className="text-danger/70" title="Подпункт" onClick={() => setOpenSub((v) => (v === subKey ? null : subKey))}>
                            +
                          </button>
                          <button type="button" className="text-danger/70" onClick={() => dropOption(i, raw.text)}>
                            ×
                          </button>
                        </span>
                        {(kids.length > 0 || openSub === subKey) && (
                          <div className="mt-0.5 ml-4 flex flex-wrap items-center gap-1 border-l border-line pl-2">
                            {kids.map((s, si) => (
                              <span key={`${s}:${si}`} className="inline-flex items-center gap-0.5 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px]">
                                <ChipLabel text={s} onCommit={(next) => renameSub(i, oi, si, next)} />
                                <button
                                  type="button"
                                  className="text-mute"
                                  onClick={() =>
                                    patch(i, {
                                      options: it.options.map((x, j) =>
                                        j === oi ? { ...x, options: (x.options || []).filter((_, k) => k !== si) } : x,
                                      ),
                                    })
                                  }
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                            {openSub === subKey ? (
                              <input
                                autoFocus
                                value={subDraft[subKey] || ""}
                                onChange={(e) => setSubDraft((d) => ({ ...d, [subKey]: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    addSub(i, raw.text, subDraft[subKey] || "", subKey);
                                  }
                                  if (e.key === "Escape") setOpenSub(null);
                                }}
                                onBlur={() => {
                                  if ((subDraft[subKey] || "").trim()) addSub(i, raw.text, subDraft[subKey] || "", subKey);
                                }}
                                placeholder="подпункт + Enter"
                                className="w-36 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px]"
                              />
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                {openOpt === it.id ? (
                  <input
                    autoFocus
                    value={optDraft[it.id] || ""}
                    onChange={(e) => setOptDraft((d) => ({ ...d, [it.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addOption(i, optDraft[it.id] || "");
                      }
                      if (e.key === "Escape") setOpenOpt(null);
                    }}
                    onBlur={() => {
                      if ((optDraft[it.id] || "").trim()) addOption(i, optDraft[it.id] || "");
                    }}
                    placeholder="патология + Enter"
                    className="w-40 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px]"
                  />
                ) : (
                  <button
                    type="button"
                    className="w-fit rounded-full border border-dashed border-danger/40 px-2 py-0.5 text-[11px] font-medium text-danger"
                    onClick={() => setOpenOpt(it.id)}
                  >
                    + патология
                  </button>
                )}
              </div>
            </div>
          ) : null}
          {!normMode && (it.options.length > 0 || openOpt === it.id) && (
            <div className="mt-1 ml-4 flex flex-col gap-1 border-l border-line pl-2">
              {it.options.map((raw, oi) => {
                const kids = raw.options || [];
                const subKey = `${it.id}:${oi}`;
                const isDef = (it.defaultOption || "").trim().toLowerCase() === raw.text.toLowerCase();
                return (
                  <div key={`${raw.text}:${oi}`}>
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] ${
                        isDef ? "bg-teal font-medium text-paper" : "bg-teal-soft text-teal"
                      }`}
                    >
                      <ChipLabel text={raw.text} onCommit={(next) => renameOption(i, oi, next)} />
                      <button
                        type="button"
                        className={isDef ? "text-paper/80" : "text-mute"}
                        title={isDef ? "Убрать значение по умолчанию" : "Значение по умолчанию"}
                        onClick={() => patch(i, { defaultOption: isDef ? "" : raw.text })}
                      >
                        {isDef ? "по умолч." : "умолч."}
                      </button>
                      <button
                        type="button"
                        className={isDef ? "text-paper/80" : "text-mute"}
                        title="Подпункт"
                        onClick={() => setOpenSub((v) => (v === subKey ? null : subKey))}
                      >
                        +
                      </button>
                      <button type="button" className={isDef ? "text-paper/80" : "text-mute"} onClick={() => dropOption(i, raw.text)}>
                        ×
                      </button>
                    </span>
                    {(kids.length > 0 || openSub === subKey) && (
                      <div className="mt-0.5 ml-4 flex flex-wrap items-center gap-1 border-l border-line pl-2">
                        {kids.map((s, si) => (
                          <span key={`${s}:${si}`} className="inline-flex items-center gap-0.5 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px]">
                            <ChipLabel text={s} onCommit={(next) => renameSub(i, oi, si, next)} />
                            <button
                              type="button"
                              className="text-mute"
                              onClick={() =>
                                patch(i, {
                                  options: it.options.map((x, j) =>
                                    j === oi ? { ...x, options: (x.options || []).filter((_, k) => k !== si) } : x,
                                  ),
                                })
                              }
                            >
                              ×
                            </button>
                          </span>
                        ))}
                        {openSub === subKey ? (
                          <input
                            autoFocus
                            value={subDraft[subKey] || ""}
                            onChange={(e) => setSubDraft((d) => ({ ...d, [subKey]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addSub(i, raw.text, subDraft[subKey] || "", subKey);
                              }
                              if (e.key === "Escape") setOpenSub(null);
                            }}
                            onBlur={() => {
                              if ((subDraft[subKey] || "").trim()) addSub(i, raw.text, subDraft[subKey] || "", subKey);
                            }}
                            placeholder="подпункт + Enter"
                            className="w-36 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px]"
                          />
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
              {openOpt === it.id ? (
                <input
                  autoFocus
                  value={optDraft[it.id] || ""}
                  onChange={(e) => setOptDraft((d) => ({ ...d, [it.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addOption(i, optDraft[it.id] || "");
                    }
                    if (e.key === "Escape") setOpenOpt(null);
                  }}
                  onBlur={() => {
                    if ((optDraft[it.id] || "").trim()) addOption(i, optDraft[it.id] || "");
                  }}
                  placeholder="опция + Enter"
                  className="w-32 rounded-full border border-line bg-paper px-2 py-0.5 text-[11px]"
                />
              ) : null}
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        className="text-xs font-medium text-teal"
        onClick={() =>
          onChange([
            ...points,
            {
              id: `pt_${Date.now().toString(36)}`,
              label: "пункт",
              options: [],
              ...(normMode ? { defaultOption: "" } : {}),
            },
          ])
        }
      >
        {addLabel}
      </button>
    </div>
  );
}

function itemPoints(items: LocalItem[]): StatusPoint[] {
  return items.map((it) => {
    const options = it.options.map((text, n) => ({ text, options: [...(it.optionSubs?.[n] || [])] }));
    const hasNew = (it.optionSubs || []).some((g) => g.length);
    if (!hasNew && it.subs?.some((g) => g.length)) {
      const flat = it.subs.flat().map((s) => s.trim()).filter(Boolean);
      if (options.length) options[0] = { text: options[0].text, options: [...options[0].options, ...flat] };
      else flat.forEach((text) => options.push({ text, options: [] }));
    }
    const explicit = it.defaultOption;
    const seeded = explicit != null ? explicit : it.options[0] || "";
    return { id: it.id, label: it.label, options, defaultOption: seeded };
  });
}

function pointsToItems(points: StatusPoint[]): LocalItem[] {
  return points.map((p) => ({
    id: p.id,
    label: p.label,
    options: p.options.map((o) => o.text).filter(Boolean),
    optionSubs: p.options.map((o) => (o.options || []).filter(Boolean)),
    defaultOption: p.defaultOption ?? "",
  }));
}

function ObjectiveEditor({
  items,
  onChange,
}: {
  items: ObjectiveTemplate[];
  onChange: (p: ObjectiveTemplate[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  function patch(i: number, p: Partial<ObjectiveTemplate>) {
    onChange(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }
  function pointsOf(item: ObjectiveTemplate): StatusPoint[] {
    if (item.points?.length) {
      return item.points.map((p) => ({
        id: p.id,
        label: p.label,
        defaultOption: p.defaultOption || "",
        options: (p.options || []).map((o) => ({ text: o.text, options: o.options ? [...o.options] : [] })),
      }));
    }
    return [{ id: `${item.id}_line`, label: item.text || "", options: [] }];
  }
  return (
    <div className="space-y-1">
      <p className="text-xs text-ink-soft">
        Список названий. Окно не закрывается по клику мимо. Поле пункта растёт по тексту.
      </p>
      {items.map((item, i) => (
        <div
          key={item.id}
          className={`flex items-stretch overflow-hidden rounded-md border border-line bg-paper ${over === i ? "ring-1 ring-teal" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(i);
          }}
          onDrop={(e) => {
            e.preventDefault();
            const from = Number(e.dataTransfer.getData("text/plain"));
            onChange(reorderList(items, from, i));
            setOver(null);
          }}
        >
          <span
            draggable
            title="Перетащи"
            className="flex cursor-grab items-center px-1.5 text-mute select-none"
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(i));
            }}
            onDragEnd={() => setOver(null)}
          >
            ⋮⋮
          </span>
          <button
            type="button"
            onClick={() => setOpenId(item.id)}
            className="min-w-0 flex-1 truncate py-1.5 pr-2 text-left text-sm"
          >
            <span className="min-w-0 flex-1 truncate">{item.label.trim() || "без названия"}</span>
          </button>
        </div>
      ))}
      <button
        type="button"
        className="text-xs font-medium text-teal"
        onClick={() => {
          const id = `obj_${Date.now().toString(36)}`;
          onChange([...items, { id, label: "новый", text: "Состояние удовлетворительное.", codes: [], points: [{ id: `${id}_line`, label: "Состояние удовлетворительное.", options: [] }] }]);
          setOpenId(id);
        }}
      >
        + шаблон
      </button>
      {items.map((item, i) => {
        if (openId !== item.id || typeof document === "undefined") return null;
        return createPortal(
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-3 sm:items-center">
            <div
              className="max-h-[88vh] w-full max-w-lg overflow-auto rounded-xl border border-line bg-surface p-3 shadow-lg"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <div className="mb-2 flex items-center gap-2">
                <div className="text-sm font-semibold">Шаблон объективного статуса</div>
                <button type="button" className="ml-auto text-xs text-mute" onClick={() => setOpenId(null)}>
                  закрыть
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={item.label}
                  onChange={(e) => patch(i, { label: e.target.value })}
                  placeholder="название"
                  className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
                />
                <button
                  type="button"
                  className="text-[11px] font-medium text-teal"
                  onClick={() => {
                    const copy: ObjectiveTemplate = {
                      ...item,
                      id: `obj_${Date.now().toString(36)}`,
                      label: `${item.label || "статус"} (копия)`,
                      codes: [...(item.codes || [])],
                      points: pointsOf(item).map((p) => ({ ...p, id: `${p.id}_c`, options: p.options.map((o) => ({ ...o, options: o.options ? [...o.options] : [] })) })),
                    };
                    copy.text = pointsText(pointsOf(item)) || item.text;
                    onChange([...items.slice(0, i + 1), copy, ...items.slice(i + 1)]);
                    setOpenId(copy.id);
                  }}
                >
                  копия
                </button>
                <button
                  type="button"
                  className="text-xs text-danger"
                  onClick={() => {
                    setOpenId(null);
                    onChange(items.filter((_, j) => j !== i));
                  }}
                >
                  ×
                </button>
              </div>
              <div className="mt-1">
                <div className="text-[10px] tracking-wide text-mute uppercase">МКБ</div>
                <IcdCodesField
                  codes={item.codes || []}
                  onChange={(codes) => patch(i, { codes })}
                  placeholder="МКБ, если шаблон только для этого кода"
                />
              </div>
              <div className="mt-2">
                <PointTree
                  points={pointsOf(item)}
                  onChange={(points) => patch(i, { points, text: pointsText(points) })}
                />
              </div>
            </div>
          </div>,
          document.body,
        );
      })}
    </div>
  );
}

function VitaeChipsEditor({
  items,
  onChange,
}: {
  items: VitaeChipTemplate[];
  onChange: (next: VitaeChipTemplate[]) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  function patch(i: number, p: Partial<VitaeChipTemplate>) {
    onChange(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }
  function setDefault(i: number, on: boolean) {
    onChange(
      items.map((x, idx) => ({
        ...x,
        isDefault: on ? idx === i : idx === i ? false : x.isDefault,
      })),
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-soft">
        Те же чипы, что на приёме. «×» у названия пункта убирает его из шаблона, «+» внизу возвращает. «умолч.»
        открывается на новом приёме. «+ своё поле» — свой пункт, в протокол идёт «название: текст». Аллергия и лекарства на приёме берутся из карточки.
      </p>
      <div className="space-y-1">
        {items.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOpenId(p.id)}
            className="flex w-full items-center gap-2 rounded-md border border-line bg-paper px-2 py-1.5 text-left text-sm"
          >
            <span className="min-w-0 flex-1 truncate">{p.name.trim() || "без названия"}</span>
            {p.isDefault ? <span className="shrink-0 text-[10px] text-teal">умолч.</span> : null}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="text-xs font-medium text-teal"
        onClick={() => {
          const id = `vitae_${Date.now().toString(36)}`;
          onChange([...items, { id, name: "новый шаблон", draft: emptyVitae() }]);
          setOpenId(id);
        }}
      >
        + шаблон
      </button>
      {items.map((p, i) => {
        if (openId !== p.id) return null;
        const editor = (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={p.name}
                onChange={(e) => patch(i, { name: e.target.value })}
                className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
              />
              <label className="flex items-center gap-1 text-xs text-ink-soft">
                <input type="checkbox" checked={!!p.isDefault} onChange={(e) => setDefault(i, e.target.checked)} />
                по умолчанию
              </label>
              <button
                type="button"
                className="text-[11px] font-medium text-teal"
                onClick={() => {
                  const copy: VitaeChipTemplate = {
                    ...p,
                    id: `vitae_${Date.now().toString(36)}`,
                    name: `${p.name || "шаблон"} (копия)`,
                    isDefault: false,
                    draft: { ...emptyVitae(), ...JSON.parse(JSON.stringify(p.draft || {})) },
                    removed: p.removed ? [...p.removed] : undefined,
                  };
                  onChange([...items.slice(0, i + 1), copy, ...items.slice(i + 1)]);
                  setOpenId(copy.id);
                }}
              >
                копия
              </button>
              <button
                type="button"
                className="text-xs text-danger"
                onClick={() => {
                  let rest = items.filter((_, j) => j !== i);
                  if (p.isDefault && rest.length && !rest.some((x) => x.isDefault)) {
                    rest = rest.map((x, idx) => (idx === 0 ? { ...x, isDefault: true } : x));
                  }
                  setOpenId(null);
                  onChange(rest);
                }}
              >
                ×
              </button>
            </div>
            <VitaeChipFields
              draft={(p.draft || {}) as VitaeDraft}
              onDraft={(draft) => patch(i, { draft })}
              removed={p.removed}
              onRemove={(id) => {
                const extra = id === "habits" || id === "occupation" ? ["habits", "occupation"] : [id];
                patch(i, { removed: [...new Set([...(p.removed || []), ...extra])] });
              }}
              showCard={false}
              footer={
                <>
                  {(p.removed || []).filter((id) => id !== "occupation").length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {(p.removed || [])
                        .filter((id) => id !== "occupation")
                        .map((id) => (
                          <button
                            key={id}
                            type="button"
                            className="rounded-full border border-line bg-paper px-2 py-0.5 text-[10px]"
                            onClick={() =>
                              patch(i, {
                                removed: (p.removed || []).filter(
                                  (x) => x !== id && !(id === "habits" && x === "occupation"),
                                ),
                              })
                            }
                          >
                            + {VITAE_LINES.find((l) => l.id === id)?.label || id}
                          </button>
                        ))}
                    </div>
                  )}
                  <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-ink-soft">
                    {composeVitae(withRemoved(normalizeVitae(p.draft), p.removed))}
                  </p>
                </>
              }
            />
          </div>
        );
        if (typeof document === "undefined") return editor;
        return createPortal(
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-3 sm:items-center">
            <div
              className="max-h-[88vh] w-full max-w-lg overflow-auto rounded-xl border border-line bg-surface p-3 shadow-lg"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <div className="mb-2 flex items-center gap-2">
                <div className="text-sm font-semibold">Шаблон анамнеза жизни</div>
                <button type="button" className="ml-auto text-xs text-mute" onClick={() => setOpenId(null)}>
                  закрыть
                </button>
              </div>
              {editor}
            </div>
          </div>,
          document.body,
        );
      })}
    </div>
  );
}

function PacksEditor({ packs, onChange }: { packs: LocalPack[]; onChange: (p: LocalPack[]) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  function patch(i: number, p: Partial<LocalPack>) {
    onChange(packs.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }
  function itemsOf(p: LocalPack): LocalItem[] {
    if (p.items?.length) return p.items;
    return (p.chips || []).filter(Boolean).map((c, n) => ({ id: `${p.id}_c${n}`, label: c, options: [] }));
  }
  function setItems(i: number, items: LocalItem[]) {
    const chips = items
      .map((it) => {
        const label = it.label.trim();
        if (!label) return "";
        if (!it.options.length) return label;
        const v = defaultLocalValue(it);
        if (!v || v.toLowerCase() === label.toLowerCase()) return label;
        return `${label} ${v}`;
      })
      .map((s) => s.trim())
      .filter(Boolean);
    patch(i, { items, chips });
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-soft">
        Список названий. Окно не закрывается по клику мимо. У пункта есть норма и несколько патологий. Шаблон можно сделать обычным текстом.
      </p>
      <div className="space-y-1">
        {packs.map((p, i) => (
          <div
            key={p.id}
            className={`flex items-stretch overflow-hidden rounded-md border border-line bg-paper ${over === i ? "ring-1 ring-teal" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const from = Number(e.dataTransfer.getData("text/plain"));
              onChange(reorderList(packs, from, i));
              setOver(null);
            }}
          >
            <span
              draggable
              title="Перетащи"
              className="flex cursor-grab items-center px-1.5 text-mute select-none"
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(i));
              }}
              onDragEnd={() => setOver(null)}
            >
              ⋮⋮
            </span>
            <button
              type="button"
              onClick={() => setOpenId(p.id)}
              className="min-w-0 flex-1 truncate py-1.5 pr-2 text-left text-sm"
            >
              <span className="min-w-0 flex-1 truncate">{p.label.trim() || "без названия"}</span>
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="text-xs font-medium text-teal"
        onClick={() => {
          const id = `pack_${Date.now()}`;
          onChange([
            ...packs,
            {
              id,
              label: "новый пакет",
              codes: [],
              chips: [],
              items: [{ id: `it_${Date.now().toString(36)}`, label: "пункт", options: ["без особенностей"], defaultOption: "без особенностей" }],
            },
          ]);
          setOpenId(id);
        }}
      >
        + пакет статуса
      </button>
      {packs.map((p, i) => {
        if (openId !== p.id) return null;
        const items = itemsOf(p);
        const editor = (
          <div className="rounded-lg border border-line bg-paper p-2">
            <div className="flex gap-2">
              <input
                value={p.label}
                onChange={(e) => patch(i, { label: e.target.value })}
                className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
              />
              <button
                type="button"
                className="text-[11px] font-medium text-teal"
                onClick={() => {
                  const copyItems = items.map((it) => ({
                    ...it,
                    id: `${it.id}_c`,
                    options: [...it.options],
                    optionSubs: it.optionSubs?.map((g) => [...g]),
                    subs: it.subs?.map((g) => [...g]),
                  }));
                  const copy: LocalPack = {
                    ...p,
                    id: `pack_${Date.now().toString(36)}`,
                    label: `${p.label || "пакет"} (копия)`,
                    codes: [...p.codes],
                    chips: [...p.chips],
                    items: copyItems,
                  };
                  onChange([...packs.slice(0, i + 1), copy, ...packs.slice(i + 1)]);
                  setOpenId(copy.id);
                }}
              >
                копия
              </button>
              <button
                type="button"
                className="text-xs text-danger"
                onClick={() => {
                  setOpenId(null);
                  onChange(packs.filter((_, j) => j !== i));
                }}
              >
                ×
              </button>
            </div>
            <div className="mt-1">
              <div className="text-[10px] tracking-wide text-mute uppercase">МКБ</div>
              <IcdCodesField codes={p.codes} onChange={(codes) => patch(i, { codes })} />
            </div>
            <div className="mt-2 flex gap-1">
              <button
                type="button"
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${p.asText ? "border border-line bg-surface" : "bg-teal text-paper"}`}
                onClick={() => patch(i, { asText: false })}
              >
                пункты
              </button>
              <button
                type="button"
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${p.asText ? "bg-teal text-paper" : "border border-line bg-surface"}`}
                onClick={() => patch(i, { asText: true })}
              >
                текст
              </button>
            </div>
            {p.asText ? (
              <textarea
                value={p.text || ""}
                onChange={(e) => patch(i, { text: e.target.value, asText: true })}
                rows={6}
                placeholder="Обычный текст. В протокол встаёт как есть, без пунктов."
                className="mt-2 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
              />
            ) : (
              <div className="mt-2">
                <PointTree
                  normMode
                  points={itemPoints(items)}
                  onChange={(points) => setItems(i, pointsToItems(points))}
                />
              </div>
            )}
          </div>
        );
        if (typeof document === "undefined") return editor;
        return createPortal(
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-3 sm:items-center">
            <div
              className="max-h-[88vh] w-full max-w-lg overflow-auto rounded-xl border border-line bg-surface p-3 shadow-lg"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <div className="mb-2 flex items-center gap-2">
                <div className="text-sm font-semibold">Шаблон локального статуса</div>
                <button type="button" className="ml-auto text-xs text-mute" onClick={() => setOpenId(null)}>
                  закрыть
                </button>
              </div>
              {editor}
            </div>
          </div>,
          document.body,
        );
      })}
    </div>
  );
}


function ComplaintNameInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  return (
    <input
      value={text}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        focused.current = false;
        if (text !== value) onCommit(text);
      }}
      className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
    />
  );
}

function ComplaintDictEditor({
  items,
  onChange,
}: {
  items: ComplaintTemplate[];
  onChange: (p: ComplaintTemplate[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [optDraft, setOptDraft] = useState<Record<number, string>>({});
  const [subDraft, setSubDraft] = useState<Record<string, string>>({});
  const [openOpt, setOpenOpt] = useState<number | null>(null);
  const [openSub, setOpenSub] = useState<string | null>(null);
  const shown = items.map((it, i) => ({ it, i }));

  function patch(i: number, next: ComplaintTemplate) {
    onChange(items.map((x, idx) => (idx === i ? next : x)));
  }

  function addOption(i: number, raw: string) {
    const t = raw.trim();
    if (!t) return;
    const cur = items[i];
    if (!cur) return;
    const options = (cur.options || []).map((o) => ({ text: complaintOptionText(o), options: complaintOptionSubs(o) }));
    if (options.some((o) => o.text.toLowerCase() === t.toLowerCase())) return;
    patch(i, { ...cur, options: [...options, { text: t }] });
    setOptDraft((d) => ({ ...d, [i]: "" }));
  }

  function addSub(i: number, option: string, raw: string) {
    const t = raw.trim();
    if (!t) return;
    const cur = items[i];
    if (!cur) return;
    const options = (cur.options || []).map((o) => ({ text: complaintOptionText(o), options: complaintOptionSubs(o) }));
    patch(i, {
      ...cur,
      options: options.map((o) => {
        if (o.text.toLowerCase() !== option.toLowerCase()) return o;
        if ((o.options || []).some((s) => s.toLowerCase() === t.toLowerCase())) return o;
        return { ...o, options: [...(o.options || []), t] };
      }),
    });
    setSubDraft((d) => ({ ...d, [`${i}:${option}`]: "" }));
  }

  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">
        Словарь жалоб. «+опция» — уточнение (справа / слева). «+» на опции — подпункт этой опции. В протоколе они
        выпадают списком.
      </p>
      <div className="space-y-1.5">
        {shown.map(({ it, i }) => (
          <div key={`c-${i}`} className="rounded-md border border-line/70 bg-paper px-2 py-1.5">
            <div className="flex items-center gap-1">
              <ComplaintNameInput value={it.text} onCommit={(text) => patch(i, { ...it, text })} />
              <button
                type="button"
                className="shrink-0 text-[11px] font-medium text-teal"
                onClick={() => {
                  const base = it.text.trim() || "жалоба";
                  let text = `${base} (копия)`;
                  let n = 2;
                  while (items.some((x) => x.text.toLowerCase() === text.toLowerCase())) text = `${base} (копия ${n++})`;
                  onChange([...items, { text, options: it.options?.map((o) => ({ text: complaintOptionText(o), options: complaintOptionSubs(o).slice() })) }]);
                }}
              >
                копия
              </button>
              <button
                type="button"
                className="shrink-0 rounded-full border border-dashed border-teal/50 px-2 py-0.5 text-[11px] font-medium text-teal"
                onClick={() => setOpenOpt((v) => (v === i ? null : i))}
              >
                +опция
              </button>
              <button type="button" className="text-xs text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
            {(it.options && it.options.length > 0) || openOpt === i ? (
              <div className="mt-1 ml-4 flex flex-col gap-1 border-l border-line pl-2">
                {(it.options || []).map((raw) => {
                  const label = complaintOptionText(raw);
                  const kids = complaintOptionSubs(raw);
                  const subKey = `${i}:${label}`;
                  return (
                    <div key={label}>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-teal-soft px-2 py-0.5 text-[11px] text-teal">
                        {label}
                        <button
                          type="button"
                          className="text-mute"
                          title="Подпункт"
                          onClick={() => setOpenSub((v) => (v === subKey ? null : subKey))}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="text-mute"
                          onClick={() =>
                            patch(i, {
                              ...it,
                              options: (it.options || []).filter((x) => complaintOptionText(x).toLowerCase() !== label.toLowerCase()),
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                      {(kids.length > 0 || openSub === subKey) && (
                        <div className="mt-0.5 ml-4 flex flex-wrap items-center gap-1 border-l border-line pl-2">
                          {kids.map((s) => (
                            <span key={s} className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px]">
                              {s}
                              <button
                                type="button"
                                className="text-mute"
                                onClick={() =>
                                  patch(i, {
                                    ...it,
                                    options: (it.options || []).map((x) => {
                                      if (complaintOptionText(x).toLowerCase() !== label.toLowerCase()) return x;
                                      return { text: label, options: complaintOptionSubs(x).filter((k) => k !== s) };
                                    }),
                                  })
                                }
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          {openSub === subKey ? (
                            <input
                              autoFocus
                              value={subDraft[subKey] || ""}
                              onChange={(e) => setSubDraft((d) => ({ ...d, [subKey]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addSub(i, label, subDraft[subKey] || "");
                                }
                                if (e.key === "Escape") setOpenSub(null);
                              }}
                              onBlur={() => {
                                if ((subDraft[subKey] || "").trim()) addSub(i, label, subDraft[subKey] || "");
                              }}
                              placeholder="подпункт + Enter"
                              className="w-36 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px]"
                            />
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
                {openOpt === i ? (
                  <input
                    autoFocus
                    value={optDraft[i] || ""}
                    onChange={(e) => setOptDraft((d) => ({ ...d, [i]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addOption(i, optDraft[i] || "");
                      }
                      if (e.key === "Escape") setOpenOpt(null);
                    }}
                    onBlur={() => {
                      if ((optDraft[i] || "").trim()) addOption(i, optDraft[i] || "");
                    }}
                    placeholder="опция + Enter"
                    className="w-32 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px]"
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              e.preventDefault();
              const t = draft.trim();
              if (!items.some((x) => x.text.toLowerCase() === t.toLowerCase())) onChange([...items, { text: t }]);
              setDraft("");
            }
          }}
          placeholder="новая жалоба + Enter"
          className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
        />
        <button
          type="button"
          className="text-xs font-medium text-teal"
          onClick={() => {
            const t = draft.trim();
            if (!t) return;
            if (!items.some((x) => x.text.toLowerCase() === t.toLowerCase())) onChange([...items, { text: t }]);
            setDraft("");
          }}
        >
          + жалоба
        </button>
      </div>
    </div>
  );
}

function StringListEditor({
  items,
  onChange,
  hint,
  addLabel,
}: {
  items: string[];
  onChange: (p: string[]) => void;
  hint: string;
  addLabel: string;
}) {
  const [draft, setDraft] = useState("");
  const shown = [...items].sort((a, b) => a.localeCompare(b, "ru", { sensitivity: "base" }));
  function patchShown(i: number, next: string) {
    const old = shown[i];
    onChange(items.map((x) => (x === old ? next : x)));
  }
  function removeShown(i: number) {
    const old = shown[i];
    onChange(items.filter((x) => x !== old));
  }
  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">{hint}</p>
      <div className="space-y-1">
        {shown.map((it, i) => (
          <div key={`${it}-${i}`} className="flex items-center gap-1">
            <input
              value={it}
              onChange={(e) => patchShown(i, e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
            />
            <button type="button" className="text-xs text-danger" onClick={() => removeShown(i)}>
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              e.preventDefault();
              const t = draft.trim();
              if (!items.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...items, t]);
              setDraft("");
            }
          }}
          placeholder="новая формулировка + Enter"
          className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
        />
        <button
          type="button"
          className="text-xs font-medium text-teal"
          onClick={() => {
            const t = draft.trim();
            if (!t) return;
            if (!items.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...items, t]);
            setDraft("");
          }}
        >
          {addLabel}
        </button>
      </div>
    </div>
  );
}

function PresetEditor({
  items,
  onChange,
  hint,
  describe,
}: {
  items: VitaePreset[];
  onChange: (p: VitaePreset[]) => void;
  hint?: string;
  describe?: boolean;
}) {
  function patch(i: number, p: Partial<VitaePreset>) {
    onChange(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }
  return (
    <div>
      {hint ? <p className="mb-2 text-xs text-ink-soft">{hint}</p> : null}
      <div className="space-y-1">
        {items.map((it, i) => (
          <ItemFold key={it.id} title={it.label}>
            <div className="flex flex-wrap items-center gap-1">
              <input
                value={it.label}
                onChange={(e) => patch(i, { label: e.target.value })}
                className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
              />
              <label className="flex items-center gap-1 text-[11px] text-mute">
                <input type="checkbox" checked={!!it.needsDate} onChange={(e) => patch(i, { needsDate: e.target.checked })} />
                дата
              </label>
              {it.needsDate && (
                <input
                  value={it.emptyDateText || ""}
                  onChange={(e) => patch(i, { emptyDateText: e.target.value })}
                  placeholder="если пусто"
                  className="w-24 rounded-md border border-line bg-paper px-1 py-1 text-xs"
                />
              )}
              <button
                type="button"
                className="text-xs font-medium text-teal"
                onClick={() => onChange([...items, { ...it, id: `p_${Date.now()}`, label: `${it.label} (копия)` }])}
              >
                копия
              </button>
              <button type="button" className="text-xs text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
            {describe && (
              <textarea
                value={it.about || ""}
                onChange={(e) => patch(i, { about: e.target.value })}
                rows={2}
                placeholder="описание. Если заполнено, на приёме у операции появится i"
                className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-xs"
              />
            )}
          </ItemFold>
        ))}
      </div>
      <button
        type="button"
        className="mt-2 text-xs font-medium text-teal"
        onClick={() => onChange([...items, { id: `p_${Date.now()}`, label: "новое" }])}
      >
        + пункт
      </button>
    </div>
  );
}

function DocKindsEditor({ items, onChange }: { items: DocKind[]; onChange: (p: DocKind[]) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  function patch(i: number, p: Partial<DocKind>) {
    onChange(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  }
  function addPreset(i: number) {
    const it = items[i];
    if (!it) return;
    const preset = { id: `dp_${Date.now().toString(36)}`, name: "новый", text: it.template || "" };
    patch(i, { presets: [...(it.presets || []), preset] });
  }
  function copyPreset(i: number, pi: number) {
    const list = items[i]?.presets || [];
    const src = list[pi];
    if (!src) return;
    const copy = { ...src, id: `dp_${Date.now().toString(36)}`, name: `${src.name || "подшаблон"} (копия)` };
    patch(i, { presets: [...list.slice(0, pi + 1), copy, ...list.slice(pi + 1)] });
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-soft">
        Свой вид блока. Шаблон — образец. Подшаблон начинается с этого текста, его можно поправить. На приёме подшаблон
        вставляется в блок.
      </p>
      {items.map((it, i) => (
        <div key={it.id} className="rounded-md border border-line bg-paper px-2 py-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <input
              value={it.title}
              onChange={(e) => patch(i, { title: e.target.value })}
              className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm"
            />
            <label className="flex items-center gap-1 text-[11px] text-mute">
              <input
                type="checkbox"
                checked={!!it.copyPrevious}
                onChange={(e) => patch(i, { copyPrevious: e.target.checked })}
              />
              копировать прошлый
            </label>
            <button type="button" className="text-[11px] font-medium text-teal" onClick={() => setOpenId(openId === it.id ? null : it.id)}>
              {openId === it.id ? "свернуть" : `шаблоны${it.presets?.length ? ` ${it.presets.length}` : ""}`}
            </button>
            <button type="button" className="text-xs text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
          {openId === it.id && (
            <div className="mt-2 space-y-2">
              <label className="block text-xs">
                <span className="text-[10px] tracking-wide text-mute uppercase">шаблон</span>
                <textarea
                  value={it.template || ""}
                  onChange={(e) => patch(i, { template: e.target.value })}
                  rows={4}
                  placeholder="Образец. Новый подшаблон копирует этот текст."
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
                />
              </label>
              {(it.presets || []).map((p, pi) => (
                <div key={p.id} className="rounded-md border border-line/70 bg-surface p-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <input
                      value={p.name}
                      onChange={(e) => {
                        const presets = (it.presets || []).map((x, idx) => (idx === pi ? { ...x, name: e.target.value } : x));
                        patch(i, { presets });
                      }}
                      placeholder="название подшаблона"
                      className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-sm"
                    />
                    <button type="button" className="text-[11px] font-medium text-teal" onClick={() => copyPreset(i, pi)}>
                      по подобию
                    </button>
                    <button
                      type="button"
                      className="text-xs text-danger"
                      onClick={() => patch(i, { presets: (it.presets || []).filter((_, idx) => idx !== pi) })}
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    value={p.text}
                    onChange={(e) => {
                      const presets = (it.presets || []).map((x, idx) => (idx === pi ? { ...x, text: e.target.value } : x));
                      patch(i, { presets });
                    }}
                    rows={3}
                    placeholder="текст подшаблона"
                    className="mt-1 w-full rounded-md border border-line bg-paper px-2 py-1 text-sm"
                  />
                </div>
              ))}
              <button type="button" className="text-xs font-medium text-teal" onClick={() => addPreset(i)}>
                + подшаблон
              </button>
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        className="text-xs font-medium text-teal"
        onClick={() => onChange([...items, { id: `d_${Date.now()}`, title: "Новый блок" }])}
      >
        + вид блока
      </button>
    </div>
  );
}
