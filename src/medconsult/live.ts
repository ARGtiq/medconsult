import { rxText } from "@/legacy/lib/rx";
import { store } from "@/legacy/lib/store";
import { DRUG_GROUPS } from "@/legacy/data/drugSafety";
import { explicitChips } from "@/legacy/lib/guidelineChips";
import { getAllMkb10 } from "@/legacy/data/mkb10";
import { COMPLAINTS, ICD, complaintsForCode } from "./data/catalog";
import { getComplaintPresets, getComplaintTemplates, complaintOptionSubs, complaintOptionText, type ComplaintTemplate } from "./data/templates";
import { STUDIES, getStudy as seedStudy, studiesFromScales, fieldAbnormal, orderFieldsLikeTemplate, type RefWho } from "./data/studies";
import type { StudyDef, StudyEntry, StudyField } from "./types";

export const DRUG_FORMS = ["таб.", "капс.", "супп.", "р-р", "амп.", "мазь", "крем", "гель", "капли", "спрей", "порошок", "сироп", "сусп."];
export const DEFAULT_DRUG_FORM = "таб.";

export type GeneralRec = {
  id: string;
  title: string;
  text: string;
  note: string;
  category: string;
  mkb10Codes: string[];
};

export function liveGeneralRecs(): GeneralRec[] {
  try {
    return (store.getGeneralRecommendations() || [])
      .map((r) => ({
        id: String(r.id || ""),
        title: String(r.title || "").trim(),
        text: String(r.text || "").trim(),
        note: String(r.note || "").trim(),
        category: String(r.category || "").trim(),
        mkb10Codes: (r.mkb10Codes || []).map((c) => String(c).trim().toUpperCase()).filter(Boolean),
      }))
      .filter((r) => r.text);
  } catch {
    return [];
  }
}

export function liveIcd(): { code: string; title: string }[] {
  try {
    return getAllMkb10().map((x: { code: string; label: string }) => ({ code: x.code, title: x.label }));
  } catch {
    return [];
  }
}

export function liveIcdMerged(): { code: string; title: string }[] {
  const live = liveIcd();
  if (!live.length) return ICD;
  const codes = new Set(live.map((i) => i.code));
  return [...live, ...ICD.filter((i) => !codes.has(i.code))];
}

function compactIcd(s: string) {
  return s.toLowerCase().replace(/[.\s]/g, "");
}

export function searchIcd(query: string, limit = 12): { code: string; title: string }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const compact = compactIcd(q);
  const scored: { code: string; title: string; score: number }[] = [];
  for (const i of liveIcdMerged()) {
    const code = i.code.toLowerCase();
    const cc = compactIcd(i.code);
    const title = i.title.toLowerCase();
    let score = 0;
    if (code === q || cc === compact) score = 100;
    else if (code.startsWith(q) || cc.startsWith(compact)) score = 90;
    else if (cc.includes(compact) || code.includes(q)) score = 70;
    else if (title.startsWith(q)) score = 55;
    else if (title.split(/[\s,;:()]+/).some((w) => w.startsWith(q))) score = 45;
    else if (title.includes(q)) score = 30;
    if (score) scored.push({ code: i.code, title: i.title, score });
  }
  scored.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code, "ru"));
  return scored.slice(0, limit).map(({ code, title }) => ({ code, title }));
}

export function icdMatches(codes: string[] | undefined, diagnosis: string) {
  if (!codes?.length || !diagnosis) return false;
  const d = compactIcd(diagnosis);
  if (!d) return false;
  return codes.some((c) => {
    const u = compactIcd(c);
    if (!u) return false;
    return d === u || d.startsWith(u) || u.startsWith(d);
  });
}

export function liveDrugs(): { name: string; dose: string }[] {
  try {
    return Object.values(store.getDrugInfoAll() || {})
      .map((d) => ({
        name: d.name || "",
        dose: [d.dosage, d.frequency].filter(Boolean).join(" "),
      }))
      .filter((d) => d.name);
  } catch {
    return [];
  }
}

export function liveDrugsMerged(): { name: string; dose: string }[] {
  return liveDrugs();
}

export function liveGuidelines(): Record<string, unknown>[] {
  try {
    const g = store.getGuidelines();
    if (Array.isArray(g)) return g as Record<string, unknown>[];
    return Object.values(g || {}) as Record<string, unknown>[];
  } catch {
    return [];
  }
}

export function liveGuidelinesForCode(code: string) {
  if (!code) return [] as Record<string, unknown>[];
  try {
    const stem = code.split(".")[0];
    return store.getGuidelinesForCodes([stem, code].map((c) => c.toUpperCase())) as Record<string, unknown>[];
  } catch {
    return [];
  }
}

export type CompactGuideline = {
  id: string;
  title: string;
  scenarios: string[];
  recs: string[];
  complaints: string[];
};

export function compactGuideline(code: string): CompactGuideline | null {
  const live = liveGuidelinesForCode(code);
  if (live[0]) {
    const g = live[0];
    const scenarios = Array.isArray(g.scenarios) ? (g.scenarios as { name?: string; drugs?: { name?: string; dosage?: string; dose?: string; frequency?: string; duration?: string }[] }[]) : [];
    const recs = scenarios.flatMap((s) =>
      (s.drugs || []).map((d) => [d.name, d.dosage || d.dose, d.frequency, d.duration].filter(Boolean).join(" ")),
    );
    const pictureNote =
      (typeof g.clinicalPictureNotes === "string" && g.clinicalPictureNotes.trim()) ||
      (typeof g.clinicalPicture === "string" ? g.clinicalPicture : "");
    const stored = (g.clinicalPictureChips || g.clinicalPicture) as unknown;
    const joined = Array.isArray(stored)
      ? stored
          .map((x) => (typeof x === "string" ? x : x && typeof x === "object" && "text" in x ? String((x as { text?: string }).text || "") : ""))
          .filter(Boolean)
          .join("\n")
      : "";
    const picture = (explicitChips(stored, pictureNote || joined) as { text?: string }[])
      .map((c) => (c?.text || "").trim())
      .filter(Boolean);
    return {
      id: String(g.id || "live"),
      title: String(g.title || "клинрек"),
      scenarios: scenarios.map((s) => s.name || "").filter(Boolean),
      recs,
      complaints: picture,
    };
  }
  return null;
}

export function liveComplaints(): string[] {
  const fromTemplates = (() => {
    try {
      return getComplaintPresets();
    } catch {
      return [] as string[];
    }
  })();
  const learned = (() => {
    try {
      return store.getComplaintSuggestions("").map((s) => s.text);
    } catch {
      return [] as string[];
    }
  })();
  return Array.from(new Set([...fromTemplates, ...learned, ...COMPLAINTS.map((c) => c.text)]));
}

export function liveComplaintTemplates(): ComplaintTemplate[] {
  try {
    return getComplaintTemplates();
  } catch {
    return [];
  }
}

export function composeComplaint(base: string, option?: string) {
  const b = base.trim();
  const o = (option || "").trim();
  return o ? `${b} ${o}` : b;
}

/** Several qualifiers on one complaint: «боль в пояснице справа (в пах), слева». */
export type ComplaintPick = { text: string; children: string[] };

function splitTopLevel(rest: string): string[] {
  const out: string[] = [];
  let buf = "";
  let depth = 0;
  for (const ch of rest) {
    if (ch === "(") depth++;
    else if (ch === ")" && depth) depth--;
    else if (ch === "," && depth === 0) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

function pickFromPart(part: string): ComplaintPick {
  const m = part.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (!m) return { text: part.trim(), children: [] };
  const children = m[2]
    .split(/\s*·\s*|,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  return { text: m[1].trim(), children };
}

export function complaintPicks(variant: string | undefined, base: string): ComplaintPick[] {
  if (!variant) return [];
  const b = base.trim();
  if (variant === b) return [];
  if (!variant.startsWith(b + " ")) return [];
  return splitTopLevel(variant.slice(b.length + 1)).map(pickFromPart).filter((p) => p.text);
}

export function composeComplaintPicks(base: string, picks: ComplaintPick[]) {
  const b = base.trim();
  const bits = picks
    .map((p) => {
      const text = p.text.trim();
      if (!text) return "";
      const kids = p.children.map((s) => s.trim()).filter(Boolean);
      return kids.length ? `${text} (${kids.join(" · ")})` : text;
    })
    .filter(Boolean);
  return bits.length ? `${b} ${bits.join(", ")}` : b;
}

export function composeComplaintOptions(base: string, options: string[]) {
  return composeComplaintPicks(
    base,
    options.map((text) => ({ text, children: [] })),
  );
}

export function complaintOptionsSelected(variant: string | undefined, base: string, options: string[]): string[] {
  return complaintPicks(variant, base).map((p) => options.find((o) => o.toLowerCase() === p.text.toLowerCase()) || p.text);
}

export function complaintChildrenSelected(variant: string | undefined, base: string, option: string): string[] {
  const row = complaintPicks(variant, base).find((p) => p.text.toLowerCase() === option.trim().toLowerCase());
  return row?.children || [];
}

/** Longest dictionary item that `text` equals or extends with a space + qualifier. */
export function complaintBaseOf(text: string, templates?: ComplaintTemplate[]): string {
  const t = text.trim();
  const list = (templates || liveComplaintTemplates())
    .slice()
    .sort((a, b) => b.text.length - a.text.length);
  const hit = list.find((c) => t === c.text || t.startsWith(c.text + " "));
  return hit?.text || t;
}

export function optionsForComplaint(text: string, templates?: ComplaintTemplate[]): string[] {
  const list = templates || liveComplaintTemplates();
  const key = text.trim().toLowerCase();
  const hit = list.find((c) => c.text.toLowerCase() === key);
  return (hit?.options || []).map((o) => complaintOptionText(o)).filter(Boolean);
}

export function subsForComplaint(base: string, option: string, templates?: ComplaintTemplate[]): string[] {
  const list = templates || liveComplaintTemplates();
  const hit = list.find((c) => c.text.toLowerCase() === base.trim().toLowerCase());
  const row = (hit?.options || []).find((o) => complaintOptionText(o).toLowerCase() === option.trim().toLowerCase());
  return row ? complaintOptionSubs(row) : [];
}

export function findComplaintVariant(selected: string[], base: string, templates?: ComplaintTemplate[]): string | undefined {
  const list = templates || liveComplaintTemplates();
  const b = base.trim();
  const longer = list.filter((c) => c.text !== b && c.text.startsWith(b + " "));
  return selected.find((s) => {
    if (s === b) return true;
    if (!s.startsWith(b + " ")) return false;
    if (longer.some((c) => s === c.text || s.startsWith(c.text + " "))) return false;
    return true;
  });
}

const WORD_SPLIT = /[^a-zа-яё0-9+]+/i;

export function tokensOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(WORD_SPLIT)
    .filter((w) => w.length >= 2);
}

export function lastQueryToken(query: string): string {
  const parts = query.trim().toLowerCase().split(/\s+/);
  return parts[parts.length - 1] || "";
}

/** Whole phrase contains the query, or any token starts with the last typed word. */
export function matchPhraseOrWord(text: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return false;
  const hay = text.toLowerCase();
  if (hay.includes(q)) return true;
  const last = lastQueryToken(query);
  if (last.length < 2) return false;
  return tokensOf(text).some((w) => w.startsWith(last));
}

export type SuggestHit = { id: string; label: string; hint?: string };

/** Words from the dictionary plus matching phrases (словосочетания). */
export function suggestFromPhrases(query: string, phrases: string[], limit = 12): SuggestHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const last = lastQueryToken(query);
  const templates = liveComplaintTemplates();
  const withOptions = new Set(
    templates.filter((c) => (c.options || []).length).map((c) => c.text.toLowerCase()),
  );
  const seen = new Set<string>();
  const words: SuggestHit[] = [];
  const combo: SuggestHit[] = [];

  if (last.length >= 2) {
    for (const t of phrases) {
      for (const w of tokensOf(t)) {
        if (!w.startsWith(last) || seen.has(w)) continue;
        seen.add(w);
        words.push({
          id: "w-" + w,
          label: w,
          hint: withOptions.has(w) ? "опции" : "слово",
        });
      }
    }
  }

  for (const t of phrases) {
    const low = t.toLowerCase();
    if (seen.has(low)) continue;
    if (!matchPhraseOrWord(t, query)) continue;
    seen.add(low);
    const multi = tokensOf(t).length > 1;
    combo.push({
      id: "p-" + t,
      label: t,
      hint: withOptions.has(low) ? "опции" : multi ? "фраза" : undefined,
    });
  }

  words.sort((a, b) => a.label.length - b.label.length || a.label.localeCompare(b.label, "ru"));
  combo.sort((a, b) => {
    const as = a.label.toLowerCase().startsWith(q) ? 0 : 1;
    const bs = b.label.toLowerCase().startsWith(q) ? 0 : 1;
    if (as !== bs) return as - bs;
    return a.label.localeCompare(b.label, "ru");
  });

  return [...words, ...combo].slice(0, limit);
}

type ComplaintCatalog = {
  stamp: string;
  rows: { text: string; low: string; tokens: string[]; hint?: string }[];
  counts: Map<string, number>;
  withOptions: Set<string>;
};

let complaintCatalogCache: ComplaintCatalog | null = null;

function storageRaw(key: string) {
  try {
    if (typeof localStorage === "undefined") return "";
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function storageStamp(raw: string) {
  let h = raw.length;
  const step = Math.max(1, Math.floor(raw.length / 48));
  for (let i = 0; i < raw.length; i += step) h = (Math.imul(h, 33) + raw.charCodeAt(i)) >>> 0;
  return `${raw.length}:${h}`;
}

/** Словарь жалоб разбирается один раз, пока справочник в localStorage не изменился. */
function complaintCatalog(): ComplaintCatalog {
  const stamp = `${storageStamp(storageRaw("medconsult_v2_templates"))}|${storageStamp(storageRaw("medconsult_ns_reference"))}`;
  if (complaintCatalogCache && complaintCatalogCache.stamp === stamp) return complaintCatalogCache;
  const templates = liveComplaintTemplates();
  const withOptions = new Set(
    templates.filter((c) => (c.options || []).length).map((c) => c.text.toLowerCase()),
  );
  const counts = new Map<string, number>();
  let learned: string[] = [];
  try {
    for (const s of store.getComplaintSuggestions("") as { text: string; count: number }[]) {
      learned.push(s.text);
      counts.set(s.text.toLowerCase(), s.count || 0);
    }
  } catch {
    learned = [];
  }
  const phrases = Array.from(
    new Set(
      [...templates.map((c) => c.text), ...learned, ...COMPLAINTS.map((c) => c.text)]
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  );
  const rows = phrases.map((text) => {
    const low = text.toLowerCase();
    const tokens = tokensOf(text);
    const hint = withOptions.has(low) ? "опции" : tokens.length > 1 ? "фраза" : undefined;
    return { text, low, tokens, hint };
  });
  complaintCatalogCache = { stamp, rows, counts, withOptions };
  return complaintCatalogCache;
}

export function suggestComplaints(query: string, limit = 12): SuggestHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const last = lastQueryToken(query);
  const { rows, counts, withOptions } = complaintCatalog();
  const seen = new Set<string>();
  const words: SuggestHit[] = [];
  const combo: SuggestHit[] = [];
  if (last.length >= 2) {
    for (const row of rows) {
      for (const w of row.tokens) {
        if (!w.startsWith(last) || seen.has(w)) continue;
        seen.add(w);
        words.push({ id: "w-" + w, label: w, hint: withOptions.has(w) ? "опции" : "слово" });
      }
    }
  }
  for (const row of rows) {
    if (seen.has(row.low)) continue;
    const hit = row.low.includes(q) || (last.length >= 2 && row.tokens.some((w) => w.startsWith(last)));
    if (!hit) continue;
    seen.add(row.low);
    combo.push({ id: "p-" + row.text, label: row.text, hint: row.hint });
  }
  words.sort((a, b) => a.label.length - b.label.length || a.label.localeCompare(b.label, "ru"));
  combo.sort((a, b) => {
    const as = a.label.toLowerCase().startsWith(q) ? 0 : 1;
    const bs = b.label.toLowerCase().startsWith(q) ? 0 : 1;
    if (as !== bs) return as - bs;
    return a.label.localeCompare(b.label, "ru");
  });
  const hits = [...words, ...combo].slice(0, limit);
  hits.sort((a, b) => (counts.get(b.label.toLowerCase()) || 0) - (counts.get(a.label.toLowerCase()) || 0));
  return hits;
}

export function complaintsForSession(code: string) {
  const fromCode = [
    ...complaintsForCode(code).map((c) => c.text),
    ...(compactGuideline(code)?.complaints || []),
  ];
  const uniqueCode = Array.from(new Set(fromCode));
  const { rows, counts } = complaintCatalog();
  const rest = rows
    .map((row) => row.text)
    .filter((t) => !uniqueCode.includes(t))
    .sort((a, b) => (counts.get(b.toLowerCase()) || 0) - (counts.get(a.toLowerCase()) || 0));
  return { fromCode: uniqueCode, rest };
}

export function allStudiesLive(): StudyDef[] {
  const qStudies = studiesFromScales();
  const qKeys = new Set(qStudies.map((s) => s.key));
  let hidden = new Set<string>();
  try {
    hidden = new Set([
      ...((store.getHiddenStudies?.() as string[]) || []),
      ...((store.getPurgedStudies?.() as string[]) || []),
    ]);
  } catch {
    hidden = new Set();
  }
  let base: StudyDef[] = [];
  try {
    const live = store.getAllStudies() as StudyDef[];
    if (live?.length) {
      const keys = new Set(live.map((s) => s.key));
      base = [...live.map((s) => presentStudy(s)), ...STUDIES.filter((s) => !keys.has(s.key)).map((s) => presentStudy(s))];
    }
  } catch {
    /* seed */
  }
  if (!base.length) base = STUDIES.map((s) => presentStudy(s));
  const rest = base.filter((s) => s.category !== "questionnaire" && s.key !== "questionnaires" && !qKeys.has(s.key));
  return [...rest, ...qStudies].filter((s) => !hidden.has(s.key));
}

export function studyBaseKey(key: string) {
  return key === "custom_lab" || key.startsWith("custom_lab__") ? "custom_lab" : key;
}

export function getStudyLive(key: string): StudyDef | null {
  const base = studyBaseKey(key);
  const fromLive = allStudiesLive().find((s) => s.key === base);
  return fromLive || seedStudy(base);
}

export function findStudyByChip(text: string): StudyDef | null {
  const q = (text || "").trim().toLowerCase();
  if (!q) return null;
  const studies = allStudiesLive();
  const exact = studies.find((s) => s.label.toLowerCase() === q || s.key.toLowerCase() === q);
  if (exact) return exact;
  const starts = studies.filter((s) => {
    const lab = s.label.toLowerCase();
    return lab.startsWith(q) || (q.length >= 3 && q.startsWith(lab));
  });
  if (starts.length === 1) return starts[0];
  if (q.length < 3) return null;
  const includes = studies.filter((s) => s.label.toLowerCase().includes(q));
  return includes.length === 1 ? includes[0] : null;
}

/** Qualitative result that means "found", when the field has no reference of its own. */
function valueLooksFound(value: string): boolean {
  const v = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (!v) return false;
  if (/^(не(\s|$)|отриц|отсут|нет(\s|$)|норма\b|негат|neg(ative)?(\s|$)|[-—–.]+|0+)$/.test(v)) return false;
  return true;
}

function indicatorHit(value: string, field: StudyField, all: Record<string, string>, who?: RefWho | null): boolean {
  const v = value.trim();
  if (!v) return false;
  const hasRef = !!(field.normal?.trim() || field.refOp || field.refBands?.length);
  if (hasRef) return fieldAbnormal(v, field.normal, field, all, who);
  return valueLooksFound(v);
}

export type StudyDrugHint = {
  id: string;
  name: string;
  line: string;
  why: string;
};

function triggerWhy(
  triggers: { studyKeys?: string[]; fieldKeys?: string[] }[] | undefined,
  entries: StudyEntry[],
  who?: RefWho | null,
): string[] {
  const hits: string[] = [];
  for (const trigger of triggers || []) {
    const studyKeys = new Set((trigger.studyKeys || []).map(String));
    const fieldKeys = new Set((trigger.fieldKeys || []).map(String));
    if (!studyKeys.size || !fieldKeys.size) continue;
    for (const entry of entries || []) {
      if (!studyKeys.has(entry.key)) continue;
      const def = getStudyLive(entry.key);
      const inst = entry.instances?.[entry.instances.length - 1];
      if (!def || !inst) continue;
      for (const field of def.fields || []) {
        if (!fieldKeys.has(field.key)) continue;
        const val = inst.fields?.[field.key] || "";
        if (!indicatorHit(val, field, inst.fields || {}, who)) continue;
        hits.push(`${def.label}: ${field.label} ${val.trim()}`);
      }
    }
  }
  return hits;
}

/** Drug cards whose selected indicators came back positive on this visit. */
export function studyDrugHints(entries: StudyEntry[], who?: RefWho | null): StudyDrugHint[] {
  let drugs: {
    name?: string;
    dosage?: string;
    frequency?: string;
    duration?: string;
    studyTriggers?: {
      studyKeys?: string[];
      fieldKeys?: string[];
      timesPerDay?: string;
      days?: string;
      note?: string;
    }[];
  }[] = [];
  try {
    drugs = Object.values(store.getDrugInfoAll() || {});
  } catch {
    return [];
  }
  const out: StudyDrugHint[] = [];
  for (const drug of drugs) {
    if (!drug?.name) continue;
    for (const trigger of drug.studyTriggers || []) {
      const studyKeys = new Set((trigger.studyKeys || []).map(String));
      const fieldKeys = new Set((trigger.fieldKeys || []).map(String));
      if (!studyKeys.size || !fieldKeys.size) continue;
      const hits: string[] = [];
      for (const entry of entries || []) {
        if (!studyKeys.has(entry.key)) continue;
        const def = getStudyLive(entry.key);
        const inst = entry.instances?.[entry.instances.length - 1];
        if (!def || !inst) continue;
        for (const field of def.fields || []) {
          if (!fieldKeys.has(field.key)) continue;
          const val = inst.fields?.[field.key] || "";
          if (!indicatorHit(val, field, inst.fields || {}, who)) continue;
          hits.push(`${def.label}: ${field.label} ${val.trim()}`);
        }
      }
      if (!hits.length) continue;
      const scheme = [
        trigger.timesPerDay ? `${trigger.timesPerDay} р/сут` : "",
        trigger.days ? `${trigger.days} дн` : "",
        trigger.note || "",
      ]
        .filter(Boolean)
        .join(", ");
      const extra = drug as { form?: string; brandNames?: string; composition?: string };
      const line = formatDrugMention({
        name: drug.name,
        form: extra.form,
        brandNames: extra.brandNames,
        composition: extra.composition,
        dosage: drug.dosage,
        frequency: scheme || drug.frequency,
        duration: scheme ? "" : drug.duration,
      }).text;
      out.push({ id: `${drug.name}|${hits.join("|")}`, name: drug.name, line, why: hits.join("; ") });
    }
  }
  return out;
}

export type StudyPackLine = { id: string; text: string; subs: { id: string; text: string }[] };

export type StudyPackTree = {
  id: string;
  name: string;
  note: string;
  why: string;
  lines: StudyPackLine[];
};

type PackTrigger = { studyKeys?: string[]; fieldKeys?: string[] };

function presenceLabels(studyKeys: string[], entries: StudyEntry[]): string[] {
  const keys = new Set(studyKeys);
  const labels: string[] = [];
  for (const entry of entries || []) {
    if (!keys.has(entry.key)) continue;
    labels.push(getStudyLive(entry.key)?.label || entry.key);
  }
  return labels;
}

/** Исследование в приёме достаточно. Показатели — только если их явно выбрали. */
function triggerMatch(triggers: PackTrigger[] | undefined, entries: StudyEntry[], who?: RefWho | null): string[] | null {
  const why: string[] = [];
  let hit = false;
  for (const trigger of triggers || []) {
    const studyKeys = (trigger.studyKeys || []).map(String).filter(Boolean);
    if (!studyKeys.length) continue;
    const fieldKeys = (trigger.fieldKeys || []).map(String).filter(Boolean);
    const labels = fieldKeys.length ? triggerWhy([trigger], entries, who) : presenceLabels(studyKeys, entries);
    if (!labels.length) continue;
    hit = true;
    why.push(...labels);
  }
  return hit ? why : null;
}

function packLineText(raw: { text?: string; name?: string; dosage?: string; frequency?: string; duration?: string; dose?: string } | string) {
  return rxText(raw).trim();
}

/** Пакеты, чьё исследование есть в протоколе: дерево пунктов и подпунктов плюс примечание. */
export function studyPackTrees(entries: StudyEntry[], who?: RefWho | null): StudyPackTree[] {
  let packs: {
    id?: string;
    name?: string;
    note?: string;
    activeSubtype?: number;
    studyTriggers?: PackTrigger[];
    items?: PackNode[];
    phases?: { items?: PackNode[] }[];
    subtypes?: { note?: string; phases?: { items?: PackNode[] }[] }[];
  }[] = [];
  try {
    packs = store.getRecommendationPacks() || [];
  } catch {
    return [];
  }
  const out: StudyPackTree[] = [];
  for (const pack of packs) {
    const subtypes = pack.subtypes || [];
    let items: PackNode[] = [];
    let note = "";
    if (subtypes.length) {
      const i = Math.min(Math.max(pack.activeSubtype || 0, 0), subtypes.length - 1);
      const sub = subtypes[i] || subtypes[0];
      items = (sub?.phases || []).flatMap((phase) => phase.items || []);
      if (!items.length) items = pack.items || [];
      const own = String(sub?.note || "").trim();
      const split = subtypes.some((s) => String(s?.note || "").trim());
      note = own || (split ? "" : String(pack.note || "").trim());
    } else if ((pack.phases || []).length) {
      items = (pack.phases || []).flatMap((phase) => phase.items || []);
      note = String(pack.note || "").trim();
    } else {
      items = pack.items || [];
      note = String(pack.note || "").trim();
    }
    const packWhy = triggerMatch(pack.studyTriggers, entries, who);
    const lines: StudyPackLine[] = [];
    const whyBits = packWhy ? [...packWhy] : [];
    items.forEach((item, index) => {
      const itemWhy = triggerMatch(item?.studyTriggers, entries, who);
      const head = packLineText(item || "");
      const subsRaw = item?.subs || [];
      if (packWhy || itemWhy) {
        if (itemWhy) whyBits.push(...itemWhy);
        const subs = subsRaw
          .map((sub, j) => ({ id: `${pack.id}|${index}|${j}`, text: packLineText(sub) }))
          .filter((sub) => sub.text);
        if (!head && !subs.length) return;
        lines.push({ id: `${pack.id}|${index}`, text: head, subs });
        return;
      }
      const subs: { id: string; text: string }[] = [];
      subsRaw.forEach((sub, j) => {
        const subWhy = triggerMatch(sub?.studyTriggers, entries, who);
        const text = packLineText(sub);
        if (!subWhy || !text) return;
        whyBits.push(...subWhy);
        subs.push({ id: `${pack.id}|${index}|${j}`, text });
      });
      if (subs.length) lines.push({ id: `${pack.id}|${index}`, text: head, subs });
    });
    if (!lines.length && !(packWhy && note)) continue;
    out.push({
      id: String(pack.id || pack.name || out.length),
      name: String(pack.name || "Пакет"),
      note,
      why: [...new Set(whyBits)].join("; "),
      lines,
    });
  }
  return out;
}

type PackNode = {
  text?: string;
  name?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  studyTriggers?: PackTrigger[];
  subs?: PackNode[];
};

function presentStudy(def: StudyDef): StudyDef {
  const over = overlayComputed(def);
  const fields = orderFieldsLikeTemplate(over.fields || [], over.template || "");
  if (fields === over.fields) return over;
  return { ...over, fields };
}

function overlayComputed(def: StudyDef): StudyDef {
  const seed = STUDIES.find((s) => s.key === def.key);
  if (!seed) return def;
  const byKey = new Map((def.fields || []).map((f) => [f.key, f]));
  for (const s of seed.fields) {
    const cur = byKey.get(s.key);
    if (!cur) byKey.set(s.key, s);
    else {
      byKey.set(s.key, {
        ...s,
        ...cur,
        computed: cur.computed ?? s.computed,
        formula: cur.formula || s.formula,
        kind: cur.kind || s.kind,
        options: cur.options?.length ? cur.options : s.options,
        refOp: cur.refOp || s.refOp,
        refMin: cur.refMin ?? s.refMin,
        refMax: cur.refMax ?? s.refMax,
        refOf: cur.refOf || s.refOf,
        refOfMode: cur.refOfMode || s.refOfMode,
      });
    }
  }
  const group = typeof def.group === "string" ? def.group.trim() : (seed.group || "").trim();
  return { ...def, group: group || undefined, fields: [...byKey.values()] };
}

export function drugLine(d: { name: string; dose?: string; dosage?: string; frequency?: string; duration?: string; text?: string }) {
  return rxText(d);
}

export type DrugMention = { head: string; paren: string; text: string };

/** Строка назначения: форма и название, в скобках торговые или состав. */
export function formatDrugMention(d: {
  name: string;
  form?: string;
  brandNames?: string;
  composition?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  note?: string;
  /** Перечислить каждое торговое через запятую, без «и др. аналоги». */
  brandsExact?: boolean;
}): DrugMention {
  const name = d.name.trim();
  const form = (d.form || "").trim();
  const parts = (d.composition || "")
    .split("+")
    .map((s) => s.trim())
    .filter(Boolean);
  const brands = (d.brandNames || "")
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const tail = [d.dosage, d.frequency, d.duration].map((s) => (s || "").trim()).filter(Boolean).join(" - ");
  const note = (d.note || "").trim();
  let head = "";
  let paren = "";
  if (parts.length > 1) {
    head = [form, name ? `«${name}»` : ""].filter(Boolean).join(" ");
    paren = parts.join(" + ");
  } else {
    head = [form, name].filter(Boolean).join(" ");
    if (brands.length > 1 && !d.brandsExact) paren = `${brands.join(", ")} и др. аналоги`;
    else if (brands.length >= 1) paren = brands.join(", ");
    else if (parts.length === 1) paren = parts[0];
  }
  const text = [head, paren ? `(${paren})` : "", tail, note ? `(${note})` : ""].filter(Boolean).join(" ");
  return { head: head || name, paren, text: text || name };
}

/** Примечание схемы и короткие побочки/противопоказания — одной скобкой протокола. */
export function schemeNote(v?: { label?: string; caution?: string } | null): string {
  const note = (v?.label || "").trim();
  const caution = (v?.caution || "").trim();
  if (note && caution) return `${note}; ${caution}`;
  return note || caution;
}

function squashDrugName(value: string): string {
  return value.toLowerCase().replace(/[«»"'“”„]/g, "").replace(/\s+/g, " ").trim();
}

function normScheme(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function takePrefix(text: string, prefix: string): string | null {
  const p = prefix.trim();
  if (!p) return null;
  const re = new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?=\\s|$)`, "i");
  const hit = text.match(re);
  if (!hit) return null;
  return text.slice(hit[0].length).trim();
}

function doseLike(value: string) {
  return /^\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?\s*(?:мг|мкг|г|мл|МЕ|ме|%|ЕД|ед|капл?[яи.]?|таб\.?)(?:\/(?:сут|день|дн|мл|кг))?\s*$/i.test(
    value.trim(),
  );
}

function looseDuration(text: string): { rest: string; duration: string } {
  const hit = text.match(
    /^(.*?)(?:\s+)(\d+(?:\s*-\s*\d+)?\s*(?:дн(?:ей|я|\.)?|нед(?:ели|ель|елю|\.)?|мес(?:яц(?:а|ев)?|\.)?|сут(?:ок|ки)?))\s*$/i,
  );
  if (!hit) return { rest: text.trim(), duration: "" };
  return { rest: hit[1].trim(), duration: hit[2].trim() };
}

function looseSplit(text: string): { dosage: string; frequency: string; duration: string } {
  const { rest, duration } = looseDuration(text.trim());
  const dose = rest.match(
    /^(\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?\s*(?:мг|мкг|г|мл|МЕ|ме|%|ЕД|ед|капл?[яи.]?|таб\.?)(?:\/(?:сут|день|дн|мл|кг))?)\s*(.*)$/i,
  );
  if (!dose) return { dosage: rest, frequency: "", duration };
  return { dosage: dose[1].trim(), frequency: dose[2].trim(), duration };
}

/** «доза кратность курс» через пробел (пакет) или «доза - кратность - курс» (назначение). */
function splitScheme(name: string, tail: string): { dosage: string; frequency: string; duration: string } {
  const trimmed = tail.trim();
  if (!trimmed) return { dosage: "", frequency: "", duration: "" };
  const vars = variantsOf(name);
  for (const v of vars) {
    const parts = [v.dosage, v.frequency, v.duration].map((s) => (s || "").trim()).filter(Boolean);
    if (!parts.length) continue;
    const norm = normScheme(trimmed);
    if (norm === normScheme(parts.join(" ")) || norm === normScheme(parts.join(" - "))) {
      return { dosage: v.dosage || "", frequency: v.frequency || "", duration: v.duration || "" };
    }
  }
  if (/\s-\s/.test(trimmed)) {
    const bits = trimmed.split(/\s+-\s+/).map((s) => s.trim()).filter(Boolean);
    const first = bits[0] || "";
    const known = vars.some((v) => normScheme(v.dosage) === normScheme(first));
    if (bits.length >= 2 && (known || doseLike(first))) {
      const rest = bits.slice(1).join(" - ");
      const freqs = [
        ...new Set(
          vars
            .filter((v) => !known || normScheme(v.dosage) === normScheme(first))
            .map((v) => (v.frequency || "").trim())
            .filter(Boolean),
        ),
      ].sort((a, b) => b.length - a.length);
      for (const freq of freqs) {
        const afterFreq = takePrefix(rest, freq);
        if (afterFreq == null) continue;
        return { dosage: first, frequency: freq, duration: afterFreq.replace(/^[-–—\s]+/, "").trim() };
      }
      return { dosage: first, frequency: bits[1] || "", duration: bits.slice(2).join(" - ") };
    }
  }
  const doses = [...new Set(vars.map((v) => (v.dosage || "").trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const dose of doses) {
    const afterDose = takePrefix(trimmed, dose);
    if (afterDose == null) continue;
    if (/^(?:мг|мкг|г|мл|ме|%|ед|капл|таб)/i.test(afterDose)) continue;
    if (!afterDose) return { dosage: dose, frequency: "", duration: "" };
    const freqs = [
      ...new Set(
        vars
          .filter((v) => normScheme(v.dosage) === normScheme(dose))
          .map((v) => (v.frequency || "").trim())
          .filter(Boolean),
      ),
    ].sort((a, b) => b.length - a.length);
    for (const freq of freqs) {
      const afterFreq = takePrefix(afterDose, freq);
      if (afterFreq == null) continue;
      const duration = afterFreq.replace(/^[-–—\s]+/, "").trim();
      const variant = vars.find((v) => normScheme(v.dosage) === normScheme(dose) && normScheme(v.frequency) === normScheme(freq));
      return { dosage: dose, frequency: freq, duration: duration || variant?.duration || "" };
    }
    const loose = looseDuration(afterDose);
    return { dosage: dose, frequency: loose.rest, duration: loose.duration };
  }
  return looseSplit(trimmed);
}

/** Разобрать уже вставленную строку обратно в поля формы. */
export function parseDrugLine(line: string): { name: string; brand: string; dosage: string; frequency: string; duration: string } | null {
  const rawLine = line.trim();
  if (!rawLine) return null;
  const trail = rawLine.match(/^(.*\s-\s.*)\(([^)]*)\)\s*$/);
  const raw = trail ? trail[1].trim() : rawLine;
  const folded = squashDrugName(raw);
  const rec = liveDrugRecords()
    .filter((d) => {
      const n = squashDrugName(d.name);
      return !!n && folded.includes(n);
    })
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (!rec) return null;
  const paren = raw.match(/\(([^)]*)\)/);
  let brand = "";
  if (paren) {
    const inside = paren[1].trim();
    if (inside && !/и др\.\s*аналоги/i.test(inside) && !inside.includes("+")) {
      const known = (rec.brandNames || "")
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const bits = inside.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
      brand = bits.map((bit) => known.find((b) => b.toLowerCase() === bit.toLowerCase()) || bit).join(", ");
    }
  }
  let tail = raw;
  if (paren && paren.index != null) tail = raw.slice(paren.index + paren[0].length);
  else {
    const bare = rec.name.replace(/[«»"'“”„]/g, "").trim();
    const re = new RegExp(`["«“„]?\\s*${bare.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*["»”"]?`, "i");
    const hit = re.exec(raw);
    tail = hit ? raw.slice(hit.index + hit[0].length) : "";
  }
  const scheme = splitScheme(rec.name, tail.trim());
  return {
    name: rec.name,
    brand,
    dosage: scheme.dosage,
    frequency: scheme.frequency,
    duration: scheme.duration,
  };
}

const DRUG_FORM_WORD = /^(?:таб\.?|капс\.?|капсулы|таблетки|супп\.?|р-р|амп\.?|мазь|крем|гель|капли|спрей|порошок|сироп|сусп\.?)$/i;
const DRUG_FORM_PREFIX = /^(?:таб\.|капс\.|супп\.|р-р|амп\.|мазь|крем|гель|капли|спрей|порошок|сироп|сусп\.)\s+/i;

/** МНН из строки назначения. Первое слово часто «таб.» — его нельзя слать в проверку взаимодействий. */
export function interactionDrugName(line: string): string {
  const parsed = parseDrugLine(line);
  if (parsed?.name) {
    const brand = (parsed.brand || "").trim();
    return brand && brand.toLowerCase() !== parsed.name.toLowerCase() ? `${parsed.name} (${brand})` : parsed.name;
  }
  let text = line.trim().replace(DRUG_FORM_PREFIX, "");
  if (!text || DRUG_FORM_WORD.test(text)) return "";
  const head = (text.split(/\s+-\s+/)[0] || text).trim();
  const paren = head.match(/\(([^)]+)\)/);
  let brand = "";
  if (paren) {
    const inside = paren[1].trim();
    if (inside && !/аналоги/i.test(inside) && !inside.includes("+")) brand = inside;
  }
  let name = head.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  name = name.replace(/\s+\d[\d.,\s/+-]*.*$/, "").replace(DRUG_FORM_PREFIX, "").trim();
  if (!name || DRUG_FORM_WORD.test(name)) return "";
  return brand && brand.toLowerCase() !== name.toLowerCase() ? `${name} (${brand})` : name;
}

export function interactionDrugNames(lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const name = interactionDrugName(line);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export function analogsOf(lineOrName: string): { name: string; line: string }[] {
  const raw = lineOrName.trim();
  if (!raw) return [];
  const records = liveDrugRecords();
  const low = squashDrugName(raw);
  const rec =
    records.find((d) => squashDrugName(d.name) === low) ||
    records
      .slice()
      .sort((a, b) => b.name.length - a.name.length)
      .find((d) => d.name && low.includes(squashDrugName(d.name)));
  const key = (rec?.name || raw).toLowerCase();
  const seen = new Set<string>();
  const out: { name: string; line: string }[] = [];
  const push = (n: string) => {
    const k = n.trim().toLowerCase();
    if (!k || k === key || seen.has(k)) return;
    seen.add(k);
    const hit = records.find((d) => d.name.toLowerCase() === k);
    const v = variantsOf(n)[0];
    out.push({
      name: n,
      line: formatDrugMention({
        name: n,
        form: hit?.form,
        brandNames: hit?.brandNames,
        composition: hit?.composition,
        dosage: v?.dosage,
        frequency: v?.frequency,
        duration: v?.duration,
        note: schemeNote(v),
      }).text,
    });
  };
  if (rec?.group) {
    const g = rec.group.toLowerCase();
    records.forEach((d) => {
      if ((d.group || "").toLowerCase() === g) push(d.name);
    });
  }
  for (const g of groupCatalog()) {
    if (!(g.drugs || []).some((n) => n.toLowerCase() === key)) continue;
    g.drugs.forEach(push);
  }
  return out.slice(0, 12);
}

export type DrugRegimen = { label: string; dosage: string; frequency: string; duration: string; caution?: string };

export type DrugRecord = {
  name: string;
  dose: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  brandNames?: string;
  composition?: string;
  form?: string;
  group?: string;
  mkb10Codes?: string;
  extra?: string;
  regimens?: DrugRegimen[];
};

export function liveDrugRecords(): DrugRecord[] {
  const fromDb: DrugRecord[] = [];
  try {
    Object.values(store.getDrugInfoAll() || {}).forEach((d) => {
      if (!d?.name) return;
      const dosage = String(d.dosage || "").trim();
      const frequency = String(d.frequency || "").trim();
      const duration = String(d.duration || "").trim();
      const rawRegs = Array.isArray((d as { regimens?: DrugRegimen[] }).regimens)
        ? (d as { regimens: DrugRegimen[] }).regimens
        : [];
      const regimens = rawRegs
        .map((r) => ({
          label: String(r?.label || "").trim(),
          dosage: String(r?.dosage || "").trim(),
          frequency: String(r?.frequency || "").trim(),
          duration: String(r?.duration || "").trim(),
          caution: String(r?.caution || "").trim(),
        }))
        .filter((r) => r.label || r.caution || r.dosage || r.frequency || r.duration);
      const dose = [dosage, frequency, duration].filter(Boolean).join(" ");
      fromDb.push({
        name: d.name,
        dose,
        dosage,
        frequency,
        duration,
        brandNames: d.brandNames,
        composition: String((d as { composition?: string }).composition || "").trim(),
        form: String((d as { form?: string }).form || "").trim(),
        group: d.group,
        mkb10Codes: d.mkb10Codes,
        extra: String((d as { extra?: string }).extra || "").trim(),
        regimens,
      });
    });
  } catch {
    /* */
  }
  return fromDb;
}

export type DrugHit = {
  line: string;
  name: string;
  via: "ДВ" | "торговое" | "группа" | "МКБ" | "прочее" | "примечание";
  hint: string;
  /** Схема, чьё примечание совпало с запросом. */
  regimen?: DrugRegimen;
  /** Торговое название, которое писать вместо МНН. */
  writeAs?: string;
};

function groupCatalog(): { label: string; drugs: string[] }[] {
  const list: { label: string; drugs: string[] }[] = [];
  try {
    Object.values(store.getCustomGroups() || {}).forEach((g) => {
      if (g?.label) list.push({ label: g.label, drugs: g.drugs || [] });
    });
  } catch {
    /* */
  }
  return list;
}

function extraHit(text: string, q: string) {
  if (q.length < 3 || !text.trim()) return false;
  const hay = text.toLowerCase();
  if (hay.includes(q)) return true;
  if (tokensOf(text).some((w) => w.startsWith(q))) return true;
  const compactQ = q.replace(/[^a-zа-яё0-9]+/gi, "");
  if (compactQ.length >= 4 && hay.replace(/[^a-zа-яё0-9]+/gi, "").includes(compactQ)) return true;
  return false;
}

/** Текст «прочее» карточки, если название препарата есть в строке назначения. */
export function extraOfLine(line: string): string {
  const low = squashDrugName(line);
  if (!low) return "";
  const rec = liveDrugRecords()
    .filter((d) => d.name && (d.extra || "").trim() && low.includes(squashDrugName(d.name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
  return (rec?.extra || "").trim();
}

function matchedBrand(brandNames: string, q: string): string {
  let loose = "";
  for (const raw of brandNames.split(/[,;]/)) {
    const brand = raw.trim();
    if (!brand) continue;
    const low = brand.toLowerCase();
    const starts =
      low.startsWith(q) ||
      brand
        .toLowerCase()
        .split(/[^a-zа-яё0-9+]+/i)
        .some((w) => w.startsWith(q));
    if (starts) return brand;
    if (!loose && low.includes(q)) loose = brand;
  }
  return loose;
}

export function searchDrugs(query: string, diagnosisCode?: string): DrugHit[] {
  const records = liveDrugRecords();
  const q = squashDrugName(query);
  const hits: DrugHit[] = [];
  const seen = new Set<string>();
  const push = (d: DrugRecord, via: DrugHit["via"], hint: string, regimen?: DrugRegimen, writeAs?: string) => {
    const key = (writeAs || d.name).toLowerCase();
    if (!key) return;
    if (seen.has(key)) {
      if (regimen) {
        const existing = hits.find((h) => (h.writeAs || h.name).toLowerCase() === key);
        if (existing && !existing.regimen) existing.regimen = regimen;
      }
      return;
    }
    seen.add(key);
    const scheme = [d.dosage, d.frequency, d.duration].map((s) => (s || "").trim()).filter(Boolean).join(" · ") || (d.dose || "").trim();
    hits.push({ line: drugLine(d), name: d.name, via, hint: scheme || hint, regimen, writeAs });
  };

  if (!q) {
    if (!diagnosisCode) return [];
    const code = diagnosisCode.toUpperCase();
    const stem = code.split(".")[0];
    records.forEach((d) => {
      const codes = (d.mkb10Codes || "").toUpperCase();
      if (codes.includes(code) || (stem && codes.split(/[,\s]+/).includes(stem))) {
        push(d, "МКБ", d.mkb10Codes || code);
      }
    });
    try {
      store.getDrugsForMkbCode(code).forEach((d) => {
        if (d.name) push({ name: d.name, dose: [d.dosage, d.frequency].filter(Boolean).join(" "), ...d }, "МКБ", code);
      });
      if (stem !== code) {
        store.getDrugsForMkbCode(stem).forEach((d) => {
          if (d.name) push({ name: d.name, dose: [d.dosage, d.frequency].filter(Boolean).join(" "), ...d }, "МКБ", stem);
        });
      }
    } catch {
      /* */
    }
    return hits.slice(0, 16);
  }

  const wordStart = (s: string) =>
    tokensOf(s).some((w) => w.startsWith(q)) || s.toLowerCase().startsWith(q);

  for (const d of records) {
    if (wordStart(d.name) || d.name.toLowerCase().includes(q)) push(d, "ДВ", d.name);
  }
  for (const d of records) {
    const brand = matchedBrand(d.brandNames || "", q);
    if (brand) push(d, "торговое", brand, undefined, brand);
  }
  for (const d of records) {
    if (wordStart(d.group || "") || (d.group || "").toLowerCase().includes(q)) push(d, "группа", d.group || "");
  }
  for (const g of groupCatalog()) {
    if (!wordStart(g.label) && !g.label.toLowerCase().includes(q)) continue;
    for (const n of g.drugs) {
      const rec = records.find((r) => r.name.toLowerCase() === n.toLowerCase()) || { name: n, dose: "" };
      push(rec, "группа", g.label);
    }
  }
  for (const d of records) {
    const codes = (d.mkb10Codes || "").toLowerCase();
    if (codes.includes(q)) push(d, "МКБ", d.mkb10Codes || "");
  }
  for (const d of records) {
    if (extraHit(d.extra || "", q)) push(d, "прочее", d.extra || "");
  }
  for (const d of records) {
    const hit = (d.regimens || []).find(
      (r) => (r.label && extraHit(r.label, q)) || (r.caution && extraHit(r.caution, q)),
    );
    if (hit) push(d, "примечание", hit.label || hit.caution || "", hit);
  }
  if (q.length >= 3) {
    liveIcdMerged()
      .filter((i) => i.code.toLowerCase().includes(q) || matchPhraseOrWord(i.title, q) || i.title.toLowerCase().includes(q))
      .slice(0, 8)
      .forEach((i) => {
        const stem = i.code.split(".")[0].toUpperCase();
        records.forEach((d) => {
          const codes = (d.mkb10Codes || "").toUpperCase();
          if (codes.includes(i.code.toUpperCase()) || codes.split(/[,\s]+/).includes(stem)) {
            push(d, "МКБ", `${i.code} ${i.title}`);
          }
        });
      });
  }
  return hits.slice(0, 24);
}

export type DrugVariant = {
  dosage: string;
  frequency: string;
  duration: string;
  label: string;
  caution: string;
  detail: string;
};

/** Схемы препарата: доза, кратность, курс. Если в карточке их нет — одна строка из старой схемы. */
export function variantsOf(name: string): DrugVariant[] {
  const key = name.trim().toLowerCase();
  if (!key) return [];
  const rec = liveDrugRecords().find((d) => d.name.toLowerCase() === key);
  if (!rec) return [];
  const regs = rec.regimens || [];
  if (regs.length) {
    return regs.map((r) => {
      const scheme = [r.dosage, r.label].filter(Boolean).join(" ");
      return {
        dosage: r.dosage,
        frequency: r.frequency,
        duration: r.duration,
        label: r.label,
        caution: r.caution || "",
        detail: [r.frequency, scheme, r.duration].filter(Boolean).join(" · "),
      };
    });
  }
  if (rec.dosage || rec.frequency || rec.duration) {
    const scheme = [rec.dosage, rec.frequency, rec.duration].filter(Boolean).join(" · ");
    return [{ dosage: rec.dosage || "", frequency: rec.frequency || "", duration: rec.duration || "", label: "", caution: "", detail: scheme }];
  }
  if (rec.dose) return [{ dosage: rec.dose, frequency: "", duration: "", label: "", caution: "", detail: rec.dose }];
  return [];
}

export function dosesForDrug(name: string): { value: string; label: string }[] {
  const seen = new Set<string>();
  const out: { value: string; label: string }[] = [];
  for (const v of variantsOf(name)) {
    const value = v.dosage.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    const extra = [v.frequency, v.label, v.duration].filter(Boolean).join(" · ");
    out.push({ value, label: extra || value });
  }
  return out;
}

export type AllergyHit = { id: string; label: string; hint: string; name: string };

export function searchAllergy(query: string): AllergyHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const out: AllergyHit[] = [];
  const seen = new Set<string>();
  const push = (label: string, hint: string) => {
    const key = label.toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ id: key, label, hint, name: label });
  };
  const wordStart = (s: string) =>
    s
      .toLowerCase()
      .split(/[^a-zа-яё0-9+]+/i)
      .some((w) => w.startsWith(q));
  const labels = new Set<string>();
  for (const g of Object.values(DRUG_GROUPS)) {
    const label = String(g?.label || "").trim();
    if (label) labels.add(label);
  }
  for (const g of groupCatalog()) {
    if (g.label) labels.add(g.label);
  }
  for (const label of labels) {
    if (wordStart(label) || label.toLowerCase().includes(q)) push(label, "группа");
  }
  for (const d of liveDrugRecords()) {
    if (d.name && wordStart(d.name)) push(d.name, "ДВ");
  }
  for (const d of liveDrugRecords()) {
    const brand = matchedBrand(d.brandNames || "", q);
    if (brand) push(brand, "торговое");
  }
  return out.slice(0, 14);
}

export type PracticeChip = { label: string; line: string };

/** Чип «из практики»: короткая подпись, в протокол — полная строка как при обычном выборе. */
export function learnedDrugs(complaints: string[], code: string): PracticeChip[] {
  const names = new Set<string>();
  try {
    if (complaints.length) {
      store.getDrugsForComplaints(complaints).forEach((d) => names.add(d.drug));
    }
    if (code) {
      store.getDrugsForDiagnosisCodes([code, code.split(".")[0]]).forEach((d) => names.add(d.drug));
    }
  } catch {
    /* */
  }
  const db = liveDrugRecords();
  const seen = new Set<string>();
  const out: PracticeChip[] = [];
  for (const n of names) {
    const low = n.trim().toLowerCase();
    if (!low) continue;
    const rec =
      db.find((d) => d.name.toLowerCase() === low) ||
      db
        .filter((d) => {
          const name = d.name.trim().toLowerCase();
          return name.length >= 3 && low.includes(name);
        })
        .sort((a, b) => b.name.length - a.name.length)[0];
    if (!rec) continue;
    const v = variantsOf(rec.name)[0];
    const line = formatDrugMention({
      name: rec.name,
      form: (rec.form || DEFAULT_DRUG_FORM).trim(),
      brandNames: rec.brandNames,
      composition: rec.composition,
      dosage: v?.dosage,
      frequency: v?.frequency,
      duration: v?.duration,
      note: schemeNote(v),
    }).text;
    const label = [rec.name, v?.dosage, v?.frequency]
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .join(" ");
    const key = line.toLowerCase();
    if (!line || seen.has(key)) continue;
    seen.add(key);
    out.push({ label: label || rec.name, line });
  }
  return out;
}
