import { create } from "zustand";
import { store as legacy } from "@/legacy/lib/store";
import { checkAllergyLocal } from "@/legacy/data/drugSafety";
import { showToast } from "@/legacy/lib/toast";
import { exportAllBackup, importBackup } from "./data/backup";
import { applyComputed, applyConditionalDefaults, buildAddedInstance } from "./data/studies";
import { addLocalChipToCode, addComplaintTemplate, getComplaintTemplates, getDocKinds, getGlobalTemplates, getLocalPacks, getVisitPacks, getVitaeChipTemplates, localItems, localStatusLines, packsForCodeLive, STD_DOC_BLOCKS, defaultLocalValue } from "./data/templates";
import { cloneVitae, composeVitae, emptyVitae, normalizeVitae, withRemoved } from "./anamnesisChips";
import { fillVitaeTemplate, templateDefaults, vitaeDraftTouched, vitaeTemplates } from "./vitaeTemplates";
import { complaintBaseOf, complaintPicks, composeComplaintPicks, findComplaintVariant, getStudyLive, optionsForComplaint, subsForComplaint, type ComplaintPick } from "./live";
import type { ExtraBlock, Patient, SessionState, SettingsState, StudyEntry, StudyInstance, VisitKind, VisitRecord } from "./types";

const SESSION_KEY = "medconsult_v2_session";
const SETTINGS_KEY = "medconsult_v2_settings";
const PATIENTS_KEY = "medconsult_v2_patients";
const VISITS_KEY = "medconsult_v2_visits";
const CHIPS_KEY = "medconsult_v2_recent_chips";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const defaultSettings = (): SettingsState => ({
  aiButton: "temporary",
  wizardEnabled: false,
  openOnProtocol: true,
  guidelineDisplay: "block",
  railCollapsed: true,
  blocksAsSpoiler: true,
  splitPct: 38,
  studyDeviations: true,
  diagnosisAbovePreview: false,
  infoOnHover: false,
  studyFieldsDefault: "on",
  openRouterKey: "",
  aiModel: "openai/gpt-4o-mini",
});

export const demoPatient = (): Patient => ({
  id: "p_ivanov",
  lastName: "Иванов",
  firstName: "Алексей Петрович",
  age: "42",
  name: "Иванов Алексей Петрович",
  allergies: [],
  currentMedications: [],
});

function nextAnonId(visits: { anonId?: string }[]) {
  const d = new Date();
  const prefix = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const n = visits.filter((v) => (v.anonId || "").startsWith(`${prefix}-`)).length + 1;
  return `${prefix}-${n}`;
}

export function blankSession(partial?: Partial<SessionState>): SessionState {
  return {
    visitKind: "followup",
    mode: "consult",
    patientId: "",
    diagnosisCode: "",
    diagnosisTitle: "",
    guidelineId: null,
    scenario: null,
    openSection: "complaints",
    hiddenBlocks: [],
    complaints: [],
    anamnesis: "",
    anamnesisVitae: "",
    objective: "Состояние удовлетворительное.",
    localStatus: [],
    studies: [],
    recommendations: [],
    generalRecs: "",
    notes: "",
    headerOverride: "",
    previewOverrides: {},
    docStd: [],
    extraBlocks: [],
    allergies: [],
    currentMedications: [],
    medicationNotes: {},
    ...partial,
  };
}

function complaintSource(session: SessionState): { list: string[]; dirty: boolean } {
  const typed = session.complaintsText;
  const dirty = !session.complaintsChipMode && typeof typed === "string";
  return {
    dirty,
    list: dirty ? typed.split(/,\s*/).map((s) => s.trim()).filter(Boolean) : session.complaints,
  };
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(value));
}

function calcAge(dob?: string) {
  if (!dob) return "";
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return "";
  const today = new Date();
  let years = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) years--;
  return String(years);
}

function patientName(p: Patient) {
  return (p.name || `${p.lastName || ""} ${p.firstName || ""}`).replace(/\s+/g, " ").trim();
}

function isoFromParts(day: string, month: string, yearRaw: string) {
  let year = Number(yearRaw);
  if (yearRaw.length === 2) {
    const yy = Number(yearRaw);
    const cut = new Date().getFullYear() % 100;
    year = yy <= cut ? 2000 + yy : 1900 + yy;
  }
  const d = Number(day);
  const m = Number(month);
  if (!year || year < 1900 || year > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return "";
  return `${String(year).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** «ФИО, ДД.ММ.ГГГГ, ФИО, ДД.ММ.ГГГГ» или «ФИО ДД.ММ.ГГГГ» через запятую или с новой строки. */
export function parseRecordedList(raw: string): { name: string; dob: string }[] {
  const dateRe = /(\d{1,2})[./](\d{1,2})[./](\d{2,4})/;
  const chunks = String(raw || "")
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: { name: string; dob: string }[] = [];
  let pending = "";
  const push = (name: string, dob: string) => {
    const n = name.replace(/\s+/g, " ").trim();
    if (n.length < 2 || !dob) return;
    out.push({ name: n, dob });
  };
  for (const chunk of chunks) {
    const dm = chunk.match(dateRe);
    if (dm && chunk.replace(dateRe, "").trim() === "") {
      if (pending) push(pending, isoFromParts(dm[1], dm[2], dm[3]));
      pending = "";
      continue;
    }
    if (dm) {
      const name = chunk.replace(dateRe, " ").replace(/\s+/g, " ").trim();
      if (pending) push(pending, "");
      push(name || pending, isoFromParts(dm[1], dm[2], dm[3]));
      pending = "";
      continue;
    }
    if (pending) push(pending, "");
    pending = chunk;
  }
  return out;
}

export function adaptPatient(p: Record<string, unknown>): Patient {
  const name = String(p.name || "");
  const parts = name.trim().split(/\s+/);
  const globals = (p.globals && typeof p.globals === "object" ? p.globals : {}) as Patient["globals"];
  return {
    id: String(p.id || uid("p")),
    lastName: String(p.lastName || parts[0] || ""),
    firstName: String(p.firstName || parts.slice(1).join(" ") || ""),
    age: String(p.age || calcAge(p.dob as string) || ""),
    sex: p.sex === "m" || p.sex === "f" ? p.sex : undefined,
    name: name || `${p.lastName || ""} ${p.firstName || ""}`.trim(),
    dob: p.dob as string | undefined,
    recorded: !!p.recorded,
    recordedAt: Number(p.recordedAt) || 0,
    note: typeof p.note === "string" ? p.note : undefined,
    allergies: Array.isArray(p.allergies)
      ? (p.allergies as string[])
      : Array.isArray(globals?.allergies)
        ? globals.allergies
        : [],
    currentMedications: Array.isArray(p.currentMedications)
      ? (p.currentMedications as string[])
      : Array.isArray(globals?.currentMedications)
        ? globals.currentMedications
        : [],
    anamnesisVitae: typeof p.anamnesisVitae === "string" ? p.anamnesisVitae : globals?.anamnesisVitae,
    globals,
  };
}

function mergePatients(v2: Patient[], legacyList: Patient[]): Patient[] {
  const byId: Record<string, Patient> = {};
  [...v2, ...legacyList].forEach((p) => {
    byId[p.id] = { ...byId[p.id], ...p };
  });
  const list = Object.values(byId);
  return list.length ? list : [demoPatient()];
}

let subscribed = false;

function refreshPatientsFromLegacy(current: Patient[]): Patient[] {
  try {
    const legacyPatients = legacy.getPatients().map((p: Record<string, unknown>) => adaptPatient(p));
    return mergePatients(current, legacyPatients);
  } catch {
    return current.length ? current : [demoPatient()];
  }
}

function writePatient(p: Patient) {
  try {
    legacy.savePatient({
      id: p.id,
      name: p.name,
      dob: p.dob || "",
      sex: p.sex || "",
      recorded: !!p.recorded,
      recordedAt: p.recordedAt || 0,
      note: p.note || "",
      allergies: p.allergies || [],
      currentMedications: p.currentMedications || [],
      anamnesisVitae: p.anamnesisVitae || "",
      globals: p.globals || {},
    });
  } catch {
    /* */
  }
}

function pickFilledInstance(instances?: StudyInstance[]): StudyInstance | undefined {
  const filled = (instances || []).filter((i) =>
    Object.values(i.fields || {}).some((x) => String(x || "").trim()),
  );
  if (!filled.length) return undefined;
  return [...filled].sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0];
}

function persistGlobals(session: SessionState, patients: Patient[]): Patient[] {
  if (!session.patientId) return patients;
  const idx = patients.findIndex((p) => p.id === session.patientId);
  if (idx < 0) return patients;
  const prev = patients[idx];
  const extraLast = { ...(prev.globals?.extraLast || {}) };
  (session.extraBlocks || []).forEach((b) => {
    if (b.text.trim()) extraLast[b.kindId] = b.text;
  });
  const studyLast = { ...(prev.globals?.studyLast || {}) };
  (session.studies || []).forEach((s) => {
    const inst = pickFilledInstance(s.instances);
    if (inst) studyLast[s.key] = { ...inst, fields: { ...inst.fields } };
  });
  const allergies = session.allergies || [];
  const currentMedications = session.currentMedications || [];
  const medicationNotes = session.medicationNotes || {};
  const next: Patient = {
    ...prev,
    allergies,
    currentMedications,
    anamnesisVitae: session.anamnesisVitae || prev.anamnesisVitae,
    globals: {
      ...(prev.globals || {}),
      vitaeDraft: session.vitaeDraft || prev.globals?.vitaeDraft,
      vitaeTemplateId: session.vitaeTemplateId ?? prev.globals?.vitaeTemplateId,
      vitaeFields: session.vitaeFields || prev.globals?.vitaeFields,
      anamnesisVitae: session.anamnesisVitae || prev.globals?.anamnesisVitae,
      extraLast,
      studyLast,
      allergies,
      currentMedications,
      medicationNotes,
    },
  };
  const list = patients.map((p, i) => (i === idx ? next : p));
  writeJson(PATIENTS_KEY, list);
  writePatient(next);
  return list;
}

function applyGlobals(session: SessionState, patient: Patient | undefined): SessionState {
  if (!patient) return session;
  const draft = patient.globals?.vitaeDraft;
  const vitaeText = patient.anamnesisVitae || patient.globals?.anamnesisVitae || "";
  const allergies = patient.allergies || [];
  const currentMedications = patient.currentMedications || [];
  const medicationNotes = patient.globals?.medicationNotes || {};
  const card = { medications: currentMedications, medicationNotes, allergies };
  const storedId = patient.globals?.vitaeTemplateId;
  const touched = vitaeDraftTouched(draft);
  let templateId = storedId;
  let vitaeFields = patient.globals?.vitaeFields;
  let composed = "";
  let nextDraft = draft;
  const chipHit = templateId ? getVitaeChipTemplates().find((t) => t.id === templateId) : undefined;
  if (chipHit) {
    nextDraft = withRemoved(touched ? normalizeVitae(draft) : cloneVitae(chipHit.draft), touched ? undefined : chipHit.removed);
    templateId = chipHit.id;
    vitaeFields = undefined;
    composed = composeVitae(nextDraft, card);
  } else if (templateId && templateId !== "chips" && templateId !== "standard") {
    const tpl = vitaeTemplates().find((t) => t.key === templateId);
    if (tpl) composed = fillVitaeTemplate(tpl, vitaeFields || templateDefaults(tpl), card);
  } else if (templateId === "standard" && vitaeFields && Object.keys(vitaeFields).length) {
    const tpl = vitaeTemplates().find((t) => t.key === "standard");
    if (tpl) composed = fillVitaeTemplate(tpl, vitaeFields, card);
  } else if (templateId === "chips" || touched) {
    templateId = templateId || "chips";
    nextDraft = normalizeVitae(draft);
    composed = composeVitae(nextDraft, card);
  } else if (vitaeText.trim()) {
    composed = vitaeText;
  } else {
    const chip = getVitaeChipTemplates().find((t) => t.isDefault) || getVitaeChipTemplates()[0];
    if (chip) {
      nextDraft = withRemoved(cloneVitae(chip.draft), chip.removed);
      templateId = chip.id;
      vitaeFields = undefined;
      composed = composeVitae(nextDraft, card);
    } else {
      templateId = "chips";
      nextDraft = emptyVitae();
      composed = composeVitae(nextDraft, card);
    }
  }
  return {
    ...session,
    allergies,
    currentMedications,
    medicationNotes,
    anamnesisVitae: composed || vitaeText,
    vitaeDraft: nextDraft,
    vitaeTemplateId: templateId,
    vitaeFields,
    vitaeChipMode: !!(templateId && templateId !== ""),
  };
}

function findPreviousStudy(
  visits: VisitRecord[],
  patientId: string,
  key: string,
  patients: Patient[],
): StudyInstance | undefined {
  if (!patientId) return undefined;
  for (const v of visits) {
    if (v.patientId !== patientId) continue;
    const e = v.session?.studies?.find((s) => s.key === key);
    const inst = pickFilledInstance(e?.instances) || (e?.previous && pickFilledInstance([e.previous]));
    if (inst) return inst;
  }
  const p = patients.find((x) => x.id === patientId);
  return p?.globals?.studyLast?.[key];
}

function findPreviousExtra(visits: VisitRecord[], patientId: string, kindId: string, patients: Patient[]): string {
  if (!patientId) return "";
  for (const v of visits) {
    if (v.patientId !== patientId) continue;
    const hit = (v.session?.extraBlocks || []).find((b) => b.kindId === kindId && b.text.trim());
    if (hit) return hit.text;
  }
  const p = patients.find((x) => x.id === patientId);
  return p?.globals?.extraLast?.[kindId] || "";
}

type AppStore = {
  hydrated: boolean;
  session: SessionState;
  settings: SettingsState;
  patients: Patient[];
  visits: VisitRecord[];
  recentChips: string[];
  toast: string | null;
  aiUndo: { section: string; before: string } | null;
  drugInfoQuery: string | null;
  hydrate: () => void;
  setSession: (patch: Partial<SessionState>) => void;
  setSettings: (patch: Partial<SettingsState>) => void;
  setToast: (msg: string | null) => void;
  addStudy: (key: string) => void;
  addStudyBundle: (keys: string[], label: string) => void;
  removeStudy: (key: string) => void;
  addStudyInstance: (key: string) => void;
  updateInstance: (key: string, instanceId: string, fields: Record<string, string>, date?: string, omit?: string[]) => void;
  toggleStudyOmit: (key: string, instanceId: string, fieldKey: string) => void;
  removeInstance: (key: string, instanceId: string) => void;
  toggleBlock: (id: string) => void;
  toggleComplaint: (text: string) => void;
  applyComplaintOption: (base: string, option: string) => void;
  applyComplaintSub: (base: string, option: string, child: string) => void;
  toggleLocal: (text: string) => void;
  addLocalPhrase: (text: string) => void;
  addRecommendation: (text: string) => void;
  renameList: (field: "complaints" | "localStatus" | "recommendations", next: string[]) => void;
  addPatient: (input: { lastName: string; firstName: string; patronymic?: string; year?: string; sex?: "m" | "f" }) => Patient;
  addRecorded: (raw: string) => number;
  updatePatient: (id: string, patch: Partial<Patient>) => void;
  addExtraBlock: (kindId: string, title?: string) => void;
  updateExtraBlock: (id: string, patch: Partial<ExtraBlock>) => void;
  removeExtraBlock: (id: string) => void;
  toggleDocStd: (id: string) => void;
  applyLocalFromIcd: (code: string) => void;
  applyVisitPack: (id: string) => void;
  ensureGlobals: () => void;
  deleteVisit: (id: string) => void;
  saveVisit: () => void;
  loadVisit: (id: string) => void;
  loadLastForPatient: () => void;
  clearProtocol: () => void;
  setAiUndo: (u: { section: string; before: string } | null) => void;
  undoAi: () => void;
  exportData: () => string;
  importData: (raw: string) => boolean;
  openDrugInfo: (query: string) => void;
  closeDrugInfo: () => void;
};

function omittedKeys(
  def: { fields: { key: string; kind?: string }[] } | null | undefined,
  fieldsOff: boolean,
): string[] | undefined {
  if (!fieldsOff || !def) return undefined;
  const keys = def.fields.filter((f) => f.kind !== "heading" && f.key).map((f) => f.key);
  return keys.length ? keys : undefined;
}

function blankStudyEntry(
  key: string,
  opts: {
    def: ReturnType<typeof getStudyLive>;
    prevInst?: StudyInstance;
    fieldsOff: boolean;
    bundleId?: string;
    bundleLabel?: string;
  },
): StudyEntry {
  const def = opts.def;
  const seeded: Record<string, string> = {};
  if (def) {
    for (const f of def.fields) {
      const v = (f.defaultValue || "").trim();
      if (v && !f.computed) seeded[f.key] = v;
    }
  }
  const fields = def ? applyComputed(def, seeded) : seeded;
  const omit = omittedKeys(def, opts.fieldsOff);
  return {
    key,
    instances: [
      {
        id: uid("i"),
        date: todayISO(),
        fields,
        ...(omit ? { omit } : {}),
        ...(def?.lateral
          ? {
              bySide: {
                r: { fields: { ...fields }, omit: [...(omit || [])] },
                l: { fields: { ...fields }, omit: [...(omit || [])] },
              },
            }
          : {}),
      },
    ],
    previous: opts.prevInst ? { ...opts.prevInst, fields: { ...opts.prevInst.fields } } : undefined,
    ...(opts.bundleId ? { bundleId: opts.bundleId, bundleLabel: opts.bundleLabel } : {}),
  };
}

function persistSession(session: SessionState) {
  pendingSession = session;
  if (typeof window === "undefined") {
    writeJson(SESSION_KEY, session);
    pendingSession = null;
    return;
  }
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(flushSession, 200);
}

let persistTimer: ReturnType<typeof setTimeout> | 0 = 0;
let pendingSession: SessionState | null = null;

function flushSession() {
  if (!pendingSession) return;
  const next = pendingSession;
  pendingSession = null;
  writeJson(SESSION_KEY, next);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushSession);
}

export const useAppStore = create<AppStore>((set, get) => ({
  hydrated: false,
  session: blankSession(),
  settings: defaultSettings(),
  patients: [],
  visits: [],
  recentChips: [],
  toast: null,
  aiUndo: null,
  drugInfoQuery: null,

  hydrate() {
    const v2Patients = readJson<Patient[]>(PATIENTS_KEY, []);
    const patients = refreshPatientsFromLegacy(v2Patients);
    const v2Visits = readJson<VisitRecord[]>(VISITS_KEY, []);
    const raw = readJson(SESSION_KEY, blankSession({ patientId: patients[0]?.id || "" }));
    let session = blankSession(raw);
    const p = patients.find((x) => x.id === session.patientId);
    if (p) {
      if (!session.allergies?.length && p.allergies?.length) {
        session = { ...session, allergies: p.allergies };
      }
      if (!session.currentMedications?.length && p.currentMedications?.length) {
        session = { ...session, currentMedications: p.currentMedications };
      }
      if (!session.anamnesisVitae && !session.vitaeDraft) {
        session = applyGlobals(session, p);
      }
    }
    set({
      hydrated: true,
      session,
      settings: { ...defaultSettings(), ...readJson(SETTINGS_KEY, {}) },
      patients,
      visits: v2Visits,
      recentChips: readJson(CHIPS_KEY, []),
    });
    if (!subscribed) {
      subscribed = true;
      try {
        legacy.on("patients", () => {
          set({ patients: refreshPatientsFromLegacy(get().patients) });
        });
      } catch {
        /* */
      }
    }
  },

  setSession(patch) {
    const prev = get().session;
    let patients = get().patients;
    let session: SessionState;
    const switching = "patientId" in patch && (patch.patientId || "") !== (prev.patientId || "");
    const attachDraft = switching && !(prev.patientId || "") && !!(patch.patientId || "");
    if (switching && !attachDraft) {
      patients = persistGlobals(prev, patients);
      const patientId = patch.patientId || "";
      const rest = { ...patch };
      delete rest.patientId;
      session = blankSession({
        patientId,
        visitKind: rest.visitKind ?? prev.visitKind,
        mode: rest.mode ?? prev.mode,
      });
      if (patientId) {
        session = applyGlobals(session, patients.find((p) => p.id === patientId));
      }
      session = { ...session, ...rest, patientId };
    } else {
      session = { ...prev, ...patch };
      if (attachDraft) {
        const p = patients.find((x) => x.id === (patch.patientId || ""));
        if (p) {
          const keepVitae = !!(session.anamnesisVitae || "").trim() || vitaeDraftTouched(session.vitaeDraft);
          if (!keepVitae) {
            const filled = applyGlobals(session, p);
            session = {
              ...session,
              allergies: session.allergies?.length ? session.allergies : filled.allergies,
              currentMedications: session.currentMedications?.length ? session.currentMedications : filled.currentMedications,
              medicationNotes:
                session.medicationNotes && Object.keys(session.medicationNotes).length
                  ? session.medicationNotes
                  : filled.medicationNotes,
              anamnesisVitae: filled.anamnesisVitae,
              vitaeDraft: filled.vitaeDraft,
              vitaeTemplateId: filled.vitaeTemplateId,
              vitaeFields: filled.vitaeFields,
              vitaeChipMode: filled.vitaeChipMode,
            };
          } else {
            if (!session.allergies?.length && p.allergies?.length) session = { ...session, allergies: [...p.allergies] };
            if (!session.currentMedications?.length && p.currentMedications?.length) {
              session = {
                ...session,
                currentMedications: [...p.currentMedications],
                medicationNotes: { ...(p.globals?.medicationNotes || {}) },
              };
            }
          }
        }
      }
    }
    const vitaeTouched =
      "vitaeDraft" in patch ||
      "vitaeTemplateId" in patch ||
      "vitaeFields" in patch ||
      "anamnesisVitae" in patch ||
      "extraBlocks" in patch ||
      "studies" in patch ||
      "allergies" in patch ||
      "currentMedications" in patch ||
      "medicationNotes" in patch;
    if (vitaeTouched && !switching) patients = persistGlobals(session, patients);
    persistSession(session);
    set({ session, patients });
  },

  setSettings(patch) {
    const settings = { ...get().settings, ...patch };
    writeJson(SETTINGS_KEY, settings);
    set({ settings });
  },

  setToast(msg) {
    set({ toast: msg });
    if (msg) {
      try {
        showToast(msg, { type: "info", duration: 2200 });
      } catch {
        /* */
      }
      setTimeout(() => set({ toast: null }), 2200);
    }
  },

  addStudy(key) {
    const session = get().session;
    const repeatCustom =
      key === "custom_lab" && session.studies.some((s) => s.key === "custom_lab" || s.key.startsWith("custom_lab__"));
    const storeKey = repeatCustom ? `custom_lab__${uid("s")}` : key;
    const def = getStudyLive(storeKey);
    if (!repeatCustom && session.studies.some((s) => s.key === storeKey)) {
      if (def?.category === "questionnaire") {
        get().addStudyInstance(key);
        const next = { ...get().session, openSection: key };
        persistSession(next);
        set({ session: next });
        get().setToast("Контрольная анкета. Прошлые ответы скрыты — включи «прошлые» в шапке");
      }
      return;
    }
    const prevInst = repeatCustom ? undefined : findPreviousStudy(get().visits, session.patientId, storeKey, get().patients);
    const fieldsOff = get().settings.studyFieldsDefault === "off";
    const entry = blankStudyEntry(storeKey, { def, prevInst, fieldsOff });
    const studies = [...session.studies, entry];
    const mode: SessionState["mode"] =
      session.mode === "consult" || session.mode === "consult_study"
        ? "consult_study"
        : session.mode === "document"
          ? "document"
          : "study";
    const next = { ...session, studies, mode, openSection: storeKey };
    persistSession(next);
    set({ session: next });
    if (prevInst) get().setToast("Подставил прошлый результат под поля");
  },

  addStudyBundle(keys, label) {
    const unique = [...new Set(keys.map((k) => k.trim()).filter(Boolean))];
    if (!unique.length) return;
    const session = get().session;
    const bundleId = uid("b");
    const bundleLabel = label.trim() || "группа";
    const fieldsOff = get().settings.studyFieldsDefault === "off";
    let studies = session.studies.map((s) =>
      unique.includes(s.key) ? { ...s, bundleId, bundleLabel } : s,
    );
    let seededPrev = false;
    for (const key of unique) {
      if (studies.some((s) => s.key === key)) continue;
      const def = getStudyLive(key);
      const prevInst = findPreviousStudy(get().visits, session.patientId, key, get().patients);
      if (prevInst) seededPrev = true;
      studies = [...studies, blankStudyEntry(key, { def, prevInst, fieldsOff, bundleId, bundleLabel })];
    }
    const mode: SessionState["mode"] =
      session.mode === "consult" || session.mode === "consult_study"
        ? "consult_study"
        : session.mode === "document"
          ? "document"
          : "study";
    const next = { ...session, studies, mode, openSection: unique[unique.length - 1] };
    persistSession(next);
    set({ session: next });
    if (seededPrev) get().setToast("Подставил прошлый результат под поля");
  },

  removeStudy(key) {
    const session = get().session;
    const studies = session.studies.filter((s) => s.key !== key);
    const mode: SessionState["mode"] =
      studies.length === 0 ? (session.mode === "study" ? "study" : "consult") : session.mode;
    const next = { ...session, studies, mode };
    persistSession(next);
    set({ session: next });
  },

  addStudyInstance(key) {
    const session = get().session;
    const def = getStudyLive(key);
    let copied = false;
    const studies = session.studies.map((s) => {
      if (s.key !== key) return s;
      const built = buildAddedInstance(s, {
        copy: def?.category !== "questionnaire",
        today: todayISO(),
        id: uid("i"),
      });
      if (built.copied) copied = true;
      let instance = built.instance;
      if (!built.copied && get().settings.studyFieldsDefault === "off") {
        const omit = omittedKeys(def, true);
        if (omit) {
          instance = {
            ...instance,
            omit,
            ...(def?.lateral
              ? {
                  bySide: {
                    r: { fields: { ...(instance.bySide?.r?.fields || instance.fields) }, omit: [...omit] },
                    l: { fields: { ...(instance.bySide?.l?.fields || {}) }, omit: [...omit] },
                  },
                }
              : {}),
          };
        }
      }
      return { ...s, instances: [...s.instances, instance] };
    });
    const next = { ...session, studies };
    persistSession(next);
    set({ session: next });
    if (copied) get().setToast("Скопировал предыдущие значения");
  },

  updateInstance(key, instanceId, fields, date, omit) {
    const def = getStudyLive(key);
    const session = get().session;
    const studies = session.studies.map((s) => {
      if (s.key !== key) return s;
      const side = def?.lateral && s.side === "l" ? "l" : "r";
      return {
        ...s,
        instances: s.instances.map((i) => {
          if (i.id !== instanceId) return i;
          const raw = def ? applyConditionalDefaults(def, fields) : fields;
          const computed = def ? applyComputed(def, raw) : fields;
          if (!def?.lateral) return { ...i, fields: computed, date: date ?? i.date, ...(omit ? { omit } : {}) };
          const bySide = {
            r: i.bySide?.r || { fields: { ...i.fields }, omit: [...(i.omit || [])] },
            l: i.bySide?.l || { fields: {}, omit: [] as string[] },
          };
          bySide[side] = { ...(bySide[side] || { fields: {}, omit: [] }), fields: computed, ...(omit ? { omit } : {}) };
          return {
            ...i,
            date: date ?? i.date,
            fields: bySide.r?.fields || {},
            omit: bySide.r?.omit,
            bySide,
          };
        }),
      };
    });
    const next = { ...session, studies };
    const patients = persistGlobals(next, get().patients);
    persistSession(next);
    set({ session: next, patients });
  },

  toggleStudyOmit(key, instanceId, fieldKey) {
    const def = getStudyLive(key);
    const session = get().session;
    const studies = session.studies.map((s) => {
      if (s.key !== key) return s;
      const side = def?.lateral && s.side === "l" ? "l" : "r";
      return {
        ...s,
        instances: s.instances.map((i) => {
          if (i.id !== instanceId) return i;
          if (!def?.lateral) {
            const omit = new Set(i.omit || []);
            if (omit.has(fieldKey)) omit.delete(fieldKey);
            else omit.add(fieldKey);
            return { ...i, omit: [...omit] };
          }
          const bySide = {
            r: i.bySide?.r || { fields: { ...i.fields }, omit: [...(i.omit || [])] },
            l: i.bySide?.l || { fields: {}, omit: [] as string[] },
          };
          const omit = new Set(bySide[side]?.omit || []);
          if (omit.has(fieldKey)) omit.delete(fieldKey);
          else omit.add(fieldKey);
          bySide[side] = { ...(bySide[side] || { fields: {}, omit: [] }), omit: [...omit] };
          return { ...i, fields: bySide.r?.fields || i.fields, omit: bySide.r?.omit, bySide };
        }),
      };
    });
    const next = { ...session, studies };
    persistSession(next);
    set({ session: next });
  },

  removeInstance(key, instanceId) {
    const session = get().session;
    let studies = session.studies.map((s) =>
      s.key !== key ? s : { ...s, instances: s.instances.filter((i) => i.id !== instanceId) },
    );
    studies = studies.filter((s) => s.instances.length > 0);
    const next = { ...session, studies };
    persistSession(next);
    set({ session: next });
  },

  toggleBlock(id) {
    const hidden = new Set(get().session.hiddenBlocks);
    if (hidden.has(id)) hidden.delete(id);
    else hidden.add(id);
    get().setSession({ hiddenBlocks: [...hidden] });
  },

  toggleComplaint(text) {
    const session = get().session;
    const templates = (() => {
      try {
        return getComplaintTemplates();
      } catch {
        return [];
      }
    })();
    const base = complaintBaseOf(text, templates);
    const { list: source, dirty } = complaintSource(session);
    const existing = findComplaintVariant(source, base, templates) || (source.includes(text) ? text : undefined);
    const complaints = existing
      ? source.filter((c) => c !== existing && c !== text)
      : [...source, text];
    const recent = Array.from(new Set([base.replace(/ ×\d+$/, ""), ...get().recentChips])).slice(0, 8);
    writeJson(CHIPS_KEY, recent);
    const next = {
      ...session,
      complaints,
      ...(dirty ? { complaintsText: complaints.join(", ") } : {}),
    };
    persistSession(next);
    set({ session: next, recentChips: recent });
    try {
      if (!existing) {
        legacy.recordComplaint(base);
        addComplaintTemplate(base);
      }
    } catch {
      /* */
    }
  },

  applyComplaintOption(base, option) {
    const session = get().session;
    const templates = (() => {
      try {
        return getComplaintTemplates();
      } catch {
        return [];
      }
    })();
    const b = base.trim();
    const catalog = optionsForComplaint(b, templates);
    const { list: source, dirty } = complaintSource(session);
    const existing = findComplaintVariant(source, b, templates);
    const picks = complaintPicks(existing, b);
    let nextPicks: ComplaintPick[];
    if (!option) nextPicks = [];
    else if (picks.some((p) => p.text.toLowerCase() === option.toLowerCase())) {
      nextPicks = picks.filter((p) => p.text.toLowerCase() !== option.toLowerCase());
    } else nextPicks = [...picks, { text: option, children: [] }];
    const ordered = catalog
      .map((o) => nextPicks.find((p) => p.text.toLowerCase() === o.toLowerCase()))
      .filter((p): p is ComplaintPick => !!p);
    const extras = nextPicks.filter((p) => !catalog.some((o) => o.toLowerCase() === p.text.toLowerCase()));
    const composed = composeComplaintPicks(b, [...ordered, ...extras]);
    const complaints = source.filter((c) => c !== existing && c !== b);
    if (!complaints.includes(composed)) complaints.push(composed);
    const next = {
      ...session,
      complaints,
      ...(dirty ? { complaintsText: complaints.join(", ") } : {}),
    };
    persistSession(next);
    set({ session: next });
  },

  applyComplaintSub(base, option, child) {
    const session = get().session;
    const templates = (() => {
      try {
        return getComplaintTemplates();
      } catch {
        return [];
      }
    })();
    const b = base.trim();
    const opt = option.trim();
    const kid = child.trim();
    if (!b || !opt || !kid) return;
    const catalog = optionsForComplaint(b, templates);
    const subs = subsForComplaint(b, opt, templates);
    const { list: source, dirty } = complaintSource(session);
    const existing = findComplaintVariant(source, b, templates);
    const picks = complaintPicks(existing, b);
    const row = picks.find((p) => p.text.toLowerCase() === opt.toLowerCase());
    let nextPicks: ComplaintPick[];
    if (!row) {
      nextPicks = [...picks, { text: opt, children: [kid] }];
    } else {
      const has = row.children.some((c) => c.toLowerCase() === kid.toLowerCase());
      const children = has ? row.children.filter((c) => c.toLowerCase() !== kid.toLowerCase()) : [...row.children, kid];
      const orderedKids = [
        ...subs.filter((s) => children.some((c) => c.toLowerCase() === s.toLowerCase())),
        ...children.filter((c) => !subs.some((s) => s.toLowerCase() === c.toLowerCase())),
      ];
      nextPicks = picks.map((p) => (p === row ? { ...p, children: orderedKids } : p));
    }
    const ordered = catalog
      .map((o) => nextPicks.find((p) => p.text.toLowerCase() === o.toLowerCase()))
      .filter((p): p is ComplaintPick => !!p);
    const extras = nextPicks.filter((p) => !catalog.some((o) => o.toLowerCase() === p.text.toLowerCase()));
    const composed = composeComplaintPicks(b, [...ordered, ...extras]);
    const complaints = source.filter((c) => c !== existing && c !== b);
    if (!complaints.includes(composed)) complaints.push(composed);
    const next = {
      ...session,
      complaints,
      ...(dirty ? { complaintsText: complaints.join(", ") } : {}),
    };
    persistSession(next);
    set({ session: next });
  },

  toggleLocal(text) {
    const session = get().session;
    const has = session.localStatus.includes(text);
    const localStatus = has ? session.localStatus.filter((c) => c !== text) : [...session.localStatus, text];
    get().setSession({ localStatus });
  },

  addLocalPhrase(text) {
    const t = text.trim();
    if (!t) return;
    const session = get().session;
    const localStatus = session.localStatus.includes(t) ? session.localStatus : [...session.localStatus, t];
    get().setSession({ localStatus });
    addLocalChipToCode(session.diagnosisCode, t);
    get().setToast("В блок и в шаблоны");
  },

  renameList(field, next) {
    get().setSession({ [field]: next } as Partial<SessionState>);
    if (field === "complaints") {
      next.forEach((t) => {
        try {
          addComplaintTemplate(t);
        } catch {
          /* */
        }
      });
    }
  },

  addRecommendation(text) {
    const session = get().session;
    if (session.recommendations.includes(text)) return;
    const allergies = session.allergies || [];
    if (allergies.length) {
      try {
        const raw = checkAllergyLocal(
          text,
          allergies,
          legacy.getCustomGroups(),
          undefined,
          legacy.getCrossReactivity(),
        );
        const warnings = Array.isArray(raw) ? raw : raw ? [raw] : [];
        if (warnings.length) {
          const msg = warnings
            .map((w) => (typeof w === "string" ? w : w.message || "совпадение с карточкой"))
            .join("\n");
          const ok = window.confirm(`${msg}\n\nВсё равно добавить «${text}»?`);
          if (!ok) {
            get().setToast("Не добавил — аллергия");
            return;
          }
        }
      } catch {
        /* */
      }
    }
    get().setSession({ recommendations: [...session.recommendations, text] });
    try {
      const low = text.toLowerCase();
      const known = Object.values(legacy.getDrugInfoAll() || {}).find((d) => {
        const name = String(d?.name || "").trim().toLowerCase();
        return name.length >= 3 && low.includes(name);
      });
      const drugName = String(known?.name || "").trim();
      if (drugName) {
        if (session.diagnosisCode) legacy.recordDiagnosisDrug(session.diagnosisCode, drugName);
        session.complaints.forEach((c) => legacy.recordComplaintDrug(c, drugName));
      }
    } catch {
      /* */
    }
  },

  addPatient(input) {
    const first = [input.firstName, input.patronymic].filter(Boolean).join(" ").trim();
    const year = (input.year || "").trim();
    const dob = /^\d{4}$/.test(year) ? `${year}-01-01` : undefined;
    const session = get().session;
    const p: Patient = {
      id: uid("p"),
      lastName: input.lastName.trim(),
      firstName: first,
      age: calcAge(dob),
      sex: input.sex,
      name: `${input.lastName.trim()} ${first}`.trim(),
      dob,
      allergies: session.allergies || [],
      currentMedications: session.currentMedications || [],
      globals: {
        allergies: session.allergies || [],
        currentMedications: session.currentMedications || [],
        medicationNotes: session.medicationNotes || {},
      },
    };
    const patients = [...get().patients, p];
    const unique = Object.values(Object.fromEntries(patients.map((x) => [x.id, x]))) as Patient[];
    writeJson(PATIENTS_KEY, unique);
    set({ patients: unique });
    writePatient(p);
    get().setSession({ patientId: p.id });
    get().setToast(`Пациент: ${p.name}`);
    return p;
  },

  addRecorded(raw) {
    const rows = parseRecordedList(raw);
    if (!rows.length) {
      get().setToast("Нужны ФИО и дата: Иванов Иван Иванович, 22.03.1990");
      return 0;
    }
    const base = Date.now();
    let patients = [...get().patients];
    rows.forEach((row, i) => {
      const key = row.name.toLowerCase();
      const existing = patients.find((p) => patientName(p).toLowerCase() === key && (!p.dob || p.dob === row.dob));
      const recordedAt = base + (rows.length - i);
      if (existing) {
        const next = { ...existing, dob: existing.dob || row.dob, age: existing.age || calcAge(row.dob), recorded: true, recordedAt };
        patients = patients.map((p) => (p.id === existing.id ? next : p));
        writePatient(next);
        return;
      }
      const parts = row.name.split(/\s+/);
      const lastName = parts[0] || "";
      const first = parts.slice(1).join(" ");
      const created: Patient = {
        id: uid("p"),
        lastName,
        firstName: first,
        age: calcAge(row.dob),
        name: row.name,
        dob: row.dob,
        allergies: [],
        currentMedications: [],
        recorded: true,
        recordedAt,
      };
      patients.push(created);
      writePatient(created);
    });
    writeJson(PATIENTS_KEY, patients);
    set({ patients });
    get().setToast(`Записанные: ${rows.length}`);
    return rows.length;
  },

  updatePatient(id, patch) {
    const patients = get().patients.map((p) => {
      if (p.id !== id) return p;
      const next = { ...p, ...patch };
      next.globals = {
        ...(p.globals || {}),
        allergies: next.allergies,
        currentMedications: next.currentMedications,
      };
      return next;
    });
    writeJson(PATIENTS_KEY, patients);
    set({ patients });
    const p = patients.find((x) => x.id === id);
    if (p) writePatient(p);
  },

  addExtraBlock(kindId, title) {
    const session = get().session;
    const kinds = getDocKinds();
    const kind = kinds.find((k) => k.id === kindId);
    const label = title || kind?.title || "Блок";
    const copy = kind?.copyPrevious;
    const patient = get().patients.find((p) => p.id === session.patientId);
    let text = "";
    if (copy) {
      text =
        findPreviousExtra(get().visits, session.patientId, kindId, get().patients) ||
        patient?.globals?.extraLast?.[kindId] ||
        "";
    }
    const block: ExtraBlock = { id: uid("xb"), kindId, title: label, text };
    get().setSession({ extraBlocks: [...(session.extraBlocks || []), block], openSection: block.id });
    if (text) get().setToast("Подставил прошлый текст");
  },

  updateExtraBlock(id, patch) {
    const session = get().session;
    get().setSession({
      extraBlocks: (session.extraBlocks || []).map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  },

  removeExtraBlock(id) {
    const session = get().session;
    get().setSession({ extraBlocks: (session.extraBlocks || []).filter((b) => b.id !== id) });
  },

  toggleDocStd(id) {
    const session = get().session;
    const setIds = new Set(session.docStd || []);
    if (setIds.has(id)) setIds.delete(id);
    else setIds.add(id);
    const hidden = session.hiddenBlocks.filter((h) => h !== id);
    get().setSession({ docStd: [...setIds], hiddenBlocks: hidden, openSection: id });
  },

  applyLocalFromIcd(code) {
    const session = get().session;
    if (!code || session.localStatusAutoFor === code) return;
    const auto = packsForCodeLive(code).flatMap((p) => (p.id === "custom_free" ? [] : p.chips));
    if (!auto.length) {
      get().setSession({ localStatusAutoFor: code });
      return;
    }
    const localStatus = [...session.localStatus];
    auto.forEach((c) => {
      if (!localStatus.includes(c)) localStatus.push(c);
    });
    get().setSession({ localStatus, localStatusAutoFor: code });
  },

  applyVisitPack(id) {
    const pack = getVisitPacks().find((p) => p.id === id);
    if (!pack) return;
    const session = get().session;
    const kinds = getDocKinds();
    const extraBlocks: ExtraBlock[] = [];
    pack.extraKinds.forEach((kindId) => {
      const existing = (session.extraBlocks || []).find((b) => b.kindId === kindId);
      if (existing) {
        extraBlocks.push(existing);
        return;
      }
      const kind = kinds.find((k) => k.id === kindId);
      const patient = get().patients.find((p) => p.id === session.patientId);
      let text = "";
      if (kind?.copyPrevious) {
        text =
          findPreviousExtra(get().visits, session.patientId, kindId, get().patients) ||
          patient?.globals?.extraLast?.[kindId] ||
          "";
      }
      extraBlocks.push({ id: uid("xb"), kindId, title: kind?.title || "Блок", text });
    });
    const allStd = STD_DOC_BLOCKS.map((b) => b.id);
    const hidden = allStd.filter((b) => !pack.stdBlocks.includes(b));
    let mode = session.mode;
    let visitKind = session.visitKind;
    if (pack.kind === "document") {
      mode = "document";
    } else if (pack.kind === "study") {
      mode = "study";
    } else {
      visitKind = pack.kind;
      mode = session.studies.length ? "consult_study" : "consult";
    }
    let activeLocalPacks = [...(session.activeLocalPacks || [])];
    let localPicks = [...(session.localPicks || [])];
    let localStatus = [...session.localStatus];
    if (pack.localPackIds.length) {
      const locals = getLocalPacks();
      const generated = new Set(localStatusLines(session.localPicks || [], locals, []));
      const free = session.localStatus.filter((x) => !generated.has(x));
      for (const id of pack.localPackIds) {
        const lp = locals.find((p) => p.id === id);
        if (!lp) continue;
        if (!activeLocalPacks.includes(id)) activeLocalPacks.push(id);
        localPicks = localPicks.filter((x) => x.packId !== id);
        for (const it of localItems(lp)) {
          localPicks.push({ packId: id, itemId: it.id, value: defaultLocalValue(it) });
        }
      }
      localStatus = localStatusLines(localPicks, locals, free);
    }
    get().setSession({
      templateId: pack.id,
      globalTemplateId: undefined,
      visitKind,
      mode,
      docStd: pack.stdBlocks,
      extraBlocks,
      hiddenBlocks: hidden,
      localStatus,
      activeLocalPacks,
      localPicks,
      openSection: pack.stdBlocks[0] || extraBlocks[0]?.id || session.openSection,
    });
    get().setToast(`Набор: ${pack.name}`);
  },

  applyGlobalTemplate(id: string) {
    const tpl = getGlobalTemplates().find((p) => p.id === id);
    if (!tpl) return;
    const session = get().session;
    const kinds = getDocKinds();
    const extraBlocks: ExtraBlock[] = [];
    tpl.extraKinds.forEach((kindId) => {
      const existing = (session.extraBlocks || []).find((b) => b.kindId === kindId);
      if (existing) {
        extraBlocks.push(existing);
        return;
      }
      const kind = kinds.find((k) => k.id === kindId);
      const patient = get().patients.find((p) => p.id === session.patientId);
      let text = "";
      if (kind?.copyPrevious) {
        text =
          findPreviousExtra(get().visits, session.patientId, kindId, get().patients) ||
          patient?.globals?.extraLast?.[kindId] ||
          "";
      }
      extraBlocks.push({ id: uid("xb"), kindId, title: kind?.title || "Блок", text });
    });
    const allStd = STD_DOC_BLOCKS.map((b) => b.id);
    const hidden = allStd.filter((b) => !tpl.stdBlocks.includes(b));
    let mode = session.mode;
    let visitKind = session.visitKind;
    if (tpl.kind === "document") {
      mode = "document";
    } else if (tpl.kind === "study") {
      mode = "study";
    } else {
      visitKind = tpl.kind;
      mode = session.studies.length ? "consult_study" : "consult";
    }
    const lines = (list: string[]) => list.map((s) => s.trim()).filter(Boolean);
    const complaints = lines(tpl.complaints);
    const localStatus = lines(tpl.localStatus);
    const recommendations = lines(tpl.recommendations);
    get().setSession({
      globalTemplateId: tpl.id,
      templateId: undefined,
      visitKind,
      mode,
      docStd: tpl.stdBlocks,
      extraBlocks,
      hiddenBlocks: hidden,
      openSection: tpl.stdBlocks[0] || extraBlocks[0]?.id || session.openSection,
      ...(complaints.length ? { complaints, complaintsChipMode: false, complaintsText: undefined } : {}),
      ...(tpl.anamnesis.trim() ? { anamnesis: tpl.anamnesis, anamnesisChipMode: false } : {}),
      ...(tpl.anamnesisVitae.trim()
        ? { anamnesisVitae: tpl.anamnesisVitae, vitaeChipMode: false, vitaeTemplateId: "" }
        : {}),
      ...(tpl.objective.trim() ? { objective: tpl.objective } : {}),
      ...(localStatus.length ? { localStatus } : {}),
      ...(tpl.diagnosisCode.trim() ? { diagnosisCode: tpl.diagnosisCode.trim() } : {}),
      ...(tpl.diagnosisTitle.trim() ? { diagnosisTitle: tpl.diagnosisTitle } : {}),
      ...(recommendations.length ? { recommendations } : {}),
      ...(tpl.notes.trim() ? { notes: tpl.notes } : {}),
    });
    get().setToast(`Шаблон: ${tpl.name}`);
  },

  deleteVisit(id: string) {
    const visits = get().visits.filter((v) => v.id !== id);
    writeJson(VISITS_KEY, visits);
    set({ visits });
    try {
      legacy.deleteVisit(id);
    } catch {
      /* */
    }
  },

  ensureGlobals() {
    const { session, patients } = get();
    const p = patients.find((x) => x.id === session.patientId);
    if (!p) return;
    if (session.anamnesisVitae || session.vitaeDraft) return;
    const next = applyGlobals(session, p);
    persistSession(next);
    set({ session: next });
  },

  saveVisit() {
    const { session, patients, visits } = get();
    const synced = persistGlobals(session, patients);
    set({ patients: synced });
    const patient = synced.find((p) => p.id === session.patientId);
    const anonId = session.patientId ? undefined : nextAnonId(visits);
    const rec: VisitRecord = {
      id: uid("v"),
      patientId: session.patientId,
      savedAt: new Date().toISOString(),
      visitKind: session.visitKind,
      mode: session.mode,
      diagnosisCode: session.diagnosisCode,
      diagnosisTitle: session.diagnosisTitle,
      preview: `${patient ? shortName(patient) : "без пациента"} · ${session.diagnosisCode || "без кода"}`,
      anonId,
      session: { ...session },
    };
    const next = [rec, ...visits].slice(0, 80);
    writeJson(VISITS_KEY, next);
    set({ visits: next });
    try {
      legacy.saveVisit({
        id: rec.id,
        patientId: rec.patientId,
        patientDisplayName: patient ? formatPatient(patient) : anonId || "без пациента",
        visitDate: todayISO(),
        templateId: "protocol-v2",
        templateName: rec.preview,
        diagnosisCode: rec.diagnosisCode,
        anonId,
        sectionValues: {
          diagnosis: rec.diagnosisTitle,
          complaints: session.complaints,
          anamnesis: session.anamnesis,
          recommendations: session.recommendations.map((name) => ({ name })),
        },
        session,
      });
    } catch {
      /* */
    }
    get().setToast("Визит сохранён в историю");
  },

  loadVisit(id) {
    const rec = get().visits.find((v) => v.id === id);
    if (!rec) return;
    const session = blankSession(rec.session);
    persistSession(session);
    set({ session });
    get().setToast("Сеанс загружен");
  },

  loadLastForPatient() {
    const { session, visits } = get();
    const last = visits.find((v) => v.patientId === session.patientId);
    if (!last) {
      get().setToast("Нет прошлого сеанса у этого пациента");
      return;
    }
    const next = blankSession(last.session);
    persistSession(next);
    set({ session: next });
    get().setToast("Повторил прошлый сеанс");
  },

  clearProtocol() {
    const prev = get().session;
    const patients = persistGlobals(prev, get().patients);
    let session = blankSession({
      patientId: prev.patientId,
      visitKind: prev.visitKind,
      mode: "consult",
      allergies: prev.patientId ? prev.allergies || [] : [],
      currentMedications: prev.patientId ? prev.currentMedications || [] : [],
      medicationNotes: prev.patientId ? prev.medicationNotes || {} : {},
    });
    if (prev.patientId) {
      session = applyGlobals(session, patients.find((p) => p.id === prev.patientId));
    }
    persistSession(session);
    set({ session, patients, aiUndo: null });
    get().setToast(prev.patientId ? "Протокол очищен · карточка на месте" : "Протокол очищен");
  },

  setAiUndo(u) {
    set({ aiUndo: u });
  },

  undoAi() {
    const u = get().aiUndo;
    if (!u) return;
    if (u.section === "complaints") {
      const parsed = JSON.parse(u.before);
      if (Array.isArray(parsed)) get().setSession({ complaints: parsed, complaintsText: undefined, complaintsChipMode: false });
      else
        get().setSession({
          complaints: parsed.complaints || [],
          complaintsText: parsed.complaintsText ?? undefined,
          complaintsChipMode: !!parsed.complaintsChipMode,
        });
    } else if (u.section === "recommendations") {
      get().setSession({ [u.section]: JSON.parse(u.before) } as Partial<SessionState>);
    } else {
      get().setSession({ [u.section]: u.before } as Partial<SessionState>);
    }
    set({ aiUndo: null });
    get().setToast("AI отменён");
  },

  exportData() {
    return exportAllBackup();
  },

  importData(raw) {
    try {
      const ok = importBackup(raw);
      if (!ok) {
        get().setToast("Файл не прочитался");
        return false;
      }
      get().hydrate();
      get().setToast("Импорт выполнен");
      return true;
    } catch {
      get().setToast("Файл не прочитался");
      return false;
    }
  },

  openDrugInfo(query) {
    set({ drugInfoQuery: query });
  },

  closeDrugInfo() {
    set({ drugInfoQuery: null });
  },
}));

export function shortName(p: Patient) {
  return `${formatPatient(p)}, ${p.age}`;
}

export function formatPatient(p: Patient) {
  if (p.name && !p.lastName) return p.name;
  const parts = (p.firstName || "").trim().split(/\s+/).filter(Boolean);
  const ini = parts.map((x) => (x ? `${x[0]}.` : "")).join(" ");
  return `${p.lastName || p.name || ""} ${ini}`.trim();
}

export function visitKindLabel(k: VisitKind) {
  return k === "primary" ? "первичный" : "повторный";
}

export function modeLabel(mode: SessionState["mode"], studies: StudyEntry[]) {
  const studyNames = studies.map((s) => getStudyLive(s.key)?.label).filter(Boolean);
  if (mode === "document") return "Другой документ";
  if (mode === "study") return studyNames.join(" + ") || "Исследование";
  if (studyNames.length) return `Консультация + ${studyNames.join(", ")}`;
  return "Консультация уролога";
}

export function workKindOf(session: SessionState): "primary" | "followup" | "study" | "document" {
  if (session.mode === "study") return "study";
  if (session.mode === "document") return "document";
  return session.visitKind;
}
