import type { AnamnesisDraft, VitaeDraft } from "./anamnesisChips";

export type VisitKind = "primary" | "followup";
export type SessionMode = "consult" | "study" | "consult_study" | "document";
export type GuidelineDisplay = "block" | "modal";
export type AiButtonMode = "always" | "temporary" | "off";
export type RefFilter = "all" | "schemes" | "complaints" | "guidelines" | "treatment";
export type WorkKind = "primary" | "followup" | "study" | "document";

export type StudyField = {
  key: string;
  label: string;
  unit?: string;
  normal?: string;
  defaultValue?: string;
  kind?: "text" | "number" | "select" | "multi" | "groups" | "heading";
  options?: string[];
  /** Mutually exclusive sets. One pick from each row, e.g. ровные/неровные and четкие/нечеткие. */
  optionGroups?: string[][];
  /** Show this field only when `field` matches a value and/or a numeric comparison. */
  showIf?: {
    field: string;
    values: string[];
    op?: "lt" | "lte" | "gt" | "gte" | "eq" | "range";
    num?: number;
    numMax?: number;
  };
  computed?: boolean;
  /** Серый, пока не включили кликом по названию. */
  optional?: boolean;
  /** Если false — в тексте исследования нет названия пункта, только значение. */
  showHeading?: boolean;
  /** Широкое многострочное поле, не короткая строка. */
  long?: boolean;
  /** Фраза тега. `{value}` — введённое значение. */
  phrase?: string;
  /** Текст перед введённым значением в протоколе. */
  before?: string;
  /** Текст после введённого значения в протоколе. */
  after?: string;
  /** Мелкое пояснение врачу. Видно только в станке, в протокол не пишется. */
  note?: string;
  formula?: string;
  refOp?: "lt" | "lte" | "gt" | "gte" | "range" | "eq";
  refMin?: number;
  refMax?: number;
  refOf?: string;
  refOfMode?: "percent" | "value";
  /** Какие оси референса включены: пол, возраст или обе. */
  refBy?: ("sex" | "age")[];
  /** Отдельные нормы. Пустая ось в строке — для всех. Если ни одна не подошла, остаётся общий референс. */
  refBands?: {
    sex?: "m" | "f";
    ageMin?: number;
    ageMax?: number;
    refOp?: "lt" | "lte" | "gt" | "gte" | "range" | "eq";
    refMin?: number;
    refMax?: number;
    normal?: string;
  }[];
};

export type StudyDef = {
  key: string;
  label: string;
  category: "instrumental" | "lab" | "questionnaire";
  template: string;
  fields: StudyField[];
  referenceNotes: string;
  hint?: string;
  sparse?: boolean;
  /** Дата в протоколе: шаблон `ДД.ММ.ГГГГ`, `ГГГГ-ММ-ДД`, `ДД.ММ.ГГ`, либо свой с `ДН`. */
  dateFormat?: string;
  /** Lab/sparse studies use `template` in the protocol only after the user edits it. */
  templateEdited?: boolean;
  /** Одно и то же исследование для правой и левой стороны. */
  lateral?: boolean;
  /** Слова стороны: ключ тега `{side}` → что писать справа и слева. */
  sideWords?: Record<string, { r: string; l: string }>;
  /** Готовые наборы значений, например по диагнозу. */
  presets?: StudyPreset[];
  /** Группа в «+ обследование», например «УЗИ». Пустая строка — группа снята. */
  group?: string;
};

export type StudyPreset = {
  id: string;
  name: string;
  values: Record<string, string>;
  /** Поля, которые не печатаются. */
  omit?: string[];
};

export type StudyExtra = {
  id: string;
  name: string;
  value: string;
};

export type StudySide = "r" | "l";

export type StudySidePack = {
  fields: Record<string, string>;
  omit?: string[];
};

export type StudyInstance = {
  id: string;
  date: string;
  fields: Record<string, string>;
  omit?: string[];
  /** Свои пункты в конце анализа: название и значение. */
  extras?: StudyExtra[];
  /** Значения по сторонам, если исследование помечено «по сторонам». */
  bySide?: Partial<Record<StudySide, StudySidePack>>;
};

export type StudyEntry = {
  key: string;
  instances: StudyInstance[];
  previous?: StudyInstance;
  /** When set, the protocol uses this text instead of the filled template. */
  textMode?: boolean;
  text?: string;
  /** Какая сторона открыта во вкладке протокола. */
  side?: StudySide;
  /** Стороны, которые не печатаются в протоколе. */
  hiddenSides?: StudySide[];
  /** Пол и возраст для референса, если в карточке пациента их нет. */
  refSex?: "m" | "f";
  refAge?: string;
  /** Общая шапка протокола с другими исследованиями этой вставки. */
  bundleId?: string;
  bundleLabel?: string;
};

export type ExtraBlock = {
  id: string;
  kindId: string;
  title: string;
  text: string;
};

export type PatientGlobals = {
  vitaeDraft?: VitaeDraft;
  anamnesisVitae?: string;
  vitaeTemplateId?: string;
  vitaeFields?: Record<string, string>;
  extraLast?: Record<string, string>;
  studyLast?: Record<string, StudyInstance>;
  allergies?: string[];
  currentMedications?: string[];
  medicationNotes?: Record<string, string>;
};

export type Patient = {
  id: string;
  lastName: string;
  firstName: string;
  age: string;
  /** м или ж. Нужен, если у исследования референс зависит от пола. */
  sex?: "m" | "f";
  name?: string;
  dob?: string;
  /** Закреплён в списке записанных на приём. */
  recorded?: boolean;
  recordedAt?: number;
  note?: string;
  allergies?: string[];
  currentMedications?: string[];
  anamnesisVitae?: string;
  globals?: PatientGlobals;
};

export type VisitRecord = {
  id: string;
  patientId: string;
  savedAt: string;
  visitKind: VisitKind;
  mode: SessionMode;
  diagnosisCode: string;
  diagnosisTitle: string;
  preview: string;
  anonId?: string;
  session: SessionState;
};

export type SessionState = {
  visitKind: VisitKind;
  mode: SessionMode;
  patientId: string;
  diagnosisCode: string;
  diagnosisTitle: string;
  guidelineId: string | null;
  scenario: string | null;
  openSection: string | null;
  hiddenBlocks: string[];
  complaints: string[];
  /** Свободный текст жалоб. Пока не задан — в протоколе склейка чипов. */
  complaintsText?: string;
  /** Чипы выбранных жалоб вместо одного текстового поля. */
  complaintsChipMode?: boolean;
  anamnesis: string;
  anamnesisVitae: string;
  anamnesisDraft?: AnamnesisDraft;
  anamnesisChipMode?: boolean;
  vitaeDraft?: VitaeDraft;
  vitaeChipMode?: boolean;
  vitaeTemplateId?: string;
  vitaeFields?: Record<string, string>;
  objective: string;
  localStatus: string[];
  localStatusAutoFor?: string;
  /** Свой текст локального статуса вместо чипов. */
  localTextMode?: boolean;
  localStatusText?: string;
  activeLocalPacks?: string[];
  localPicks?: LocalPick[];
  /** Правка текстового шаблона локального статуса на этом приёме. Ключ — id пакета. */
  localPackTexts?: Record<string, string>;
  studies: StudyEntry[];
  recommendations: string[];
  /** Какие строки назначений печатать на бланке 107-1/у. Нет списка — все строки, похожие на лекарство. */
  rx107Pick?: string[];
  /** Срок рецепта 1 год вместо 60 дней. */
  rx107Long?: boolean;
  /** Общие рекомендации без полей лекарства. Идут перед назначениями. */
  generalRecs?: string;
  notes: string;
  headerOverride: string;
  /** Свой текст блока в колонке «В Медлок». Нет ключа — текст собран слева. */
  previewOverrides?: Record<string, string>;
  docStd: string[];
  extraBlocks: ExtraBlock[];
  templateId?: string;
  globalTemplateId?: string;
  allergies: string[];
  currentMedications: string[];
  /** Примечание к препарату из «принимает сейчас». Ключ есть — поле включено, даже если текст пустой. */
  medicationNotes?: Record<string, string>;
};

export type SettingsState = {
  aiButton: AiButtonMode;
  wizardEnabled: boolean;
  openOnProtocol: boolean;
  guidelineDisplay: GuidelineDisplay;
  railCollapsed: boolean;
  blocksAsSpoiler: boolean;
  splitPct: number;
  studyDeviations: boolean;
  /** Поле диагноза над колонкой «В Медлок», а не в сборке. */
  diagnosisAbovePreview: boolean;
  /** Всплывашка по наведению на «i», клик всё равно открывает карточку. */
  infoOnHover: boolean;
  /** При добавлении исследования: показатели сразу в тексте или все скрыты. */
  studyFieldsDefault: "on" | "off";
  openRouterKey: string;
  aiModel: string;
};

export type ComplaintChip = {
  text: string;
  codes: string[];
  category: string;
};

export type LocalItem = {
  id: string;
  label: string;
  options: string[];
  /** Опция, которая выбирается при вставке шаблона. Если пусто — первая. */
  defaultOption?: string;
  /** Подпункты опции. Индекс совпадает с options — как у жалобы. */
  optionSubs?: string[][];
  /** Старые группы подпунктов, не привязанные к опции. */
  subs?: string[][];
};

export type LocalPick = {
  packId: string;
  itemId: string;
  value: string;
  /** Несколько патологий сразу. Одна или ноль — смотри value. */
  values?: string[];
  subs?: string[];
  /** Подпункты отдельно у каждой выбранной патологии. Ключ — текст пункта. */
  subsByValue?: Record<string, string[]>;
};

export type LocalPack = {
  id: string;
  codes: string[];
  label: string;
  chips: string[];
  items?: LocalItem[];
  /** Между пунктами внутри шаблона. По умолчанию «, ». */
  itemSep?: string;
  /** После шаблона. По умолчанию «.». Шаблоны и так с новой строки. */
  packSep?: string;
  /** Весь шаблон одним текстом, без пунктов нормы и патологии. */
  asText?: boolean;
  text?: string;
};

export type Guideline = {
  id: string;
  title: string;
  codes: string[];
  scenarios: string[];
  complaints: string[];
  investigations: string[];
  recs: string[];
};

export type Drug = {
  name: string;
  dose: string;
  note?: string;
  codes: string[];
};

export type Scheme = {
  id: string;
  name: string;
  phases: string[];
};
