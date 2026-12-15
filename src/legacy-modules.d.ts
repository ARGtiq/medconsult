declare module "@/legacy/components/*" {
  import type { ComponentType } from "react";
  const Component: ComponentType<Record<string, unknown>>;
  export default Component;
}

declare module "@/legacy/lib/store" {
  export const store: {
    savePatient: (p: Record<string, unknown>) => void;
    getPatients: () => Record<string, unknown>[];
    getVisits: () => Record<string, unknown>[];
    saveVisit: (v: Record<string, unknown>) => void;
    recordComplaint: (text: string) => void;
    recordComplaintDrug: (complaint: string, drug: string) => void;
    recordDiagnosisDrug: (code: string, drug: string) => void;
    getCustomGroups: () => Record<string, { label?: string; drugs?: string[] }>;
    getCrossReactivity: () => unknown[];
    getDrugInfoAll: () => Record<
      string,
      {
        name?: string;
        dosage?: string;
        frequency?: string;
        duration?: string;
        brandNames?: string;
        form?: string;
        composition?: string;
        group?: string;
        mkb10Codes?: string;
        sideEffects?: string;
        contraindications?: string;
        interactions?: string;
        monitoring?: string;
        extra?: string;
        evidenceLevel?: string;
      }
    >;
    getDrugInfo: (name: string) => {
      name?: string;
      brandNames?: string;
      dosage?: string;
      frequency?: string;
      duration?: string;
      group?: string;
      mkb10Codes?: string;
      sideEffects?: string;
      contraindications?: string;
      interactions?: string;
      monitoring?: string;
      extra?: string;
      evidenceLevel?: string;
    } | null;
    saveDrugInfo: (info: { name: string; form?: string; composition?: string; brandNames?: string; group?: string; extra?: string }) => void;
    getEmptyDrugEntries: () => { name?: string }[];
    saveCustomGroup: (key: string, group: { label?: string; drugs?: string[] }) => void;
    getGroupMeta: (key: string) => {
      sideEffects?: string;
      contraindications?: string;
      crossAllergyNote?: string;
      mkb10Codes?: string;
    } | null;
    getGuidelines: () => Record<string, unknown> | unknown[];
    getGuidelinesForCodes: (codes: string[]) => Record<string, unknown>[];
    getAllStudies: () => unknown[];
    saveCustomStudy: (study: Record<string, unknown>) => unknown;
    getVitaeTemplates: () => unknown[];
    getVitaeDefault: () => string;
    setVitaeDefault: (key: string) => string;
    saveVitaeTemplate: (study: Record<string, unknown>) => unknown;
    deleteVitaeTemplate: (key: string) => unknown;
    getComplaintSuggestions: (q?: string) => { text: string; count?: number }[];
    getDrugsForComplaints: (complaints: string[]) => { drug: string; weight: number }[];
    getDrugsForDiagnosisCodes: (codes: string[]) => { drug: string; weight: number }[];
    getDrugsForMkbCode: (code: string) => { name?: string; dosage?: string; frequency?: string; duration?: string; mkb10Codes?: string }[];
    getGeneralRecommendations: () => { id: string; title?: string; text: string; note?: string; category?: string; mkb10Codes?: string[] }[];
    exportAll: () => string;
    importAll: (raw: string) => void;
    exportNamespace: (ns: string) => string;
    importNamespace: (ns: string, json: string) => void;
    on: (event: string, cb: () => void) => () => void;
  };
}

declare module "@/legacy/lib/toast" {
  export function showToast(
    message: string,
    opts?: { type?: string; duration?: number; actionLabel?: string; onAction?: () => void },
  ): void;
}

declare module "@/legacy/lib/clinicalLock" {
  export function needsUnlock(): boolean;
  export function trySessionUnlock(): Promise<boolean>;
}

declare module "@/legacy/lib/ilassistant" {
  export function getIlassistantId(): string;
  export function setIlassistantId(id: string): void;
  export function sendToIlassistant(text: string, question?: string): Promise<unknown>;
}

declare module "@/legacy/lib/openrouter" {
  export function hasApiKey(): boolean;
  export function polishNarrative(text: string): Promise<string>;
  export function checkDrugInteractions(names: string[]): Promise<string>;
  export function checkAllergyAI(drugName: string, allergies: string[]): Promise<string>;
}

declare module "@/legacy/lib/print" {
  export function printHtml(html: string, title?: string): void;
  export function escapeHtml(s: string): string;
}

declare module "@/legacy/lib/autoSync" {
  export function initAutoSync(onStatus?: (info: unknown) => void): () => void;
}

declare module "@/legacy/lib/uiPrefs" {
  export function getGuidelineHubMode(): "panel" | "modal" | string;
  export function setGuidelineHubMode(mode: string): void;
}

declare module "@/legacy/lib/theme" {
  export function initTheme(): void;
  export function applyTheme(theme: { accent?: string; dark?: boolean; motion?: boolean }): void;
}

declare module "@/legacy/data/drugSafety" {
  export function checkAllergyLocal(
    drugName: string,
    patientAllergies?: string[],
    customGroups?: unknown,
    groupMeta?: unknown,
    customCrossReactivity?: unknown,
  ): { level: string; message: string }[];
  export function getBuiltinGroupMeta(key: string): {
    sideEffects?: string;
    contraindications?: string;
    crossAllergyNote?: string;
    mkb10Codes?: string;
  } | null;
  export const DRUG_GROUPS: Record<
    string,
    {
      label: string;
      drugs: string[];
      meta?: {
        sideEffects?: string;
        contraindications?: string;
        crossAllergyNote?: string;
        mkb10Codes?: string;
      };
    }
  >;
  export function isBuiltinGroupLabel(text: string): boolean;
  export function looksLikeDrugGroup(text: string): boolean;
}

declare module "@/legacy/data/mkb10" {
  export function getAllMkb10(): { code: string; label: string }[];
}
