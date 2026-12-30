import { Printer } from "lucide-react";
import { store as legacy } from "@/legacy/lib/store";
import { escapeHtml, printHtml } from "@/legacy/lib/print";
import { parseDrugLine } from "./live";
import { Sec } from "./protocolUi";
import { formatPatient, useAppStore } from "./store";
import type { Patient, SessionState } from "./types";

const FORM_RE = /^(?:таб\.|капс\.|супп\.|р-р|амп\.|мазь|крем|гель|капли|спрей|порошок|сироп|сусп\.)\s+/i;
const DOSE_RE = /\d+(?:[.,]\d+)?\s*(?:мг|мкг|г|мл|ме|ед\.?|%)/i;

function looksLikeDrug(line: string) {
  if (parseDrugLine(line)) return true;
  if (FORM_RE.test(line.trim())) return true;
  return DOSE_RE.test(line);
}

function chosen(session: SessionState, lines: string[]) {
  if (session.rx107Pick) return new Set(session.rx107Pick);
  return new Set(lines.filter(looksLikeDrug));
}

function blanksWord(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "бланк";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "бланка";
  return "бланков";
}

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function bornOf(patient: Patient | undefined) {
  const dob = (patient?.dob || "").trim();
  const iso = dob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  if (dob) return dob;
  const age = (patient?.age || "").trim();
  return age ? `${age} лет` : "";
}

function stamp() {
  const list = legacy.getPrintTemplates() as { id: string; clinicName?: string; doctorName?: string; contactInfo?: string; headerHtml?: string }[];
  const id = legacy.getDefaultPrintTemplateId() as string | null;
  const pt = list.find((t) => t.id === id) || list[0];
  const clinic = (pt?.clinicName || "").trim();
  const doctor = (pt?.doctorName || "").trim();
  const contact = (pt?.contactInfo || "").trim();
  const html = (pt?.headerHtml || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return {
    clinic: clinic || html,
    doctor,
    contact: clinic ? contact : "",
  };
}

function rpOf(line: string) {
  const parsed = parseDrugLine(line);
  if (!parsed) return { rp: line.trim(), signa: "", qty: "" };
  const head = [parsed.name, parsed.brand ? `(${parsed.brand})` : "", parsed.dosage].filter(Boolean).join(" ");
  const signa = [parsed.frequency, parsed.duration].filter(Boolean).join(", ");
  const qty = `${parsed.dosage} ${parsed.duration}`.match(/(?:№|N|#)\s*(\d+)/i)?.[1] || "";
  return { rp: head || line.trim(), signa, qty };
}

function sheetHtml(opts: {
  clinic: string;
  contact: string;
  doctor: string;
  patient: string;
  born: string;
  date: string;
  long: boolean;
  lines: string[];
}) {
  const row = (label: string, value: string) =>
    `<div class="row"><span class="k">${label}</span><span class="v">${value ? escapeHtml(value) : ""}</span></div>`;
  const rps = opts.lines
    .map((line) => {
      const item = rpOf(line);
      return `<div class="rp">
        <div><b>Rp:</b> ${escapeHtml(item.rp)}</div>
        <div class="sub">D.t.d. N ${item.qty ? escapeHtml(item.qty) : "______"}</div>
        <div class="sub">S. ${item.signa ? escapeHtml(item.signa) : "______________________________"}</div>
      </div>`;
    })
    .join("");
  const term = opts.long
    ? "По специальному назначению. Срок действия рецепта: 1 год. Периодичность отпуска: ежемесячно."
    : "Рецепт действителен в течение 60 дней.";
  return `<section class="sheet">
    <div class="top">
      <div class="stamp">
        <div class="org">${opts.clinic ? escapeHtml(opts.clinic) : "Штамп медицинской организации"}</div>
        <div class="muted">${opts.contact ? escapeHtml(opts.contact) : "адрес, телефон"}</div>
      </div>
      <div class="code">Форма № 107-1/у<br><span class="muted">Код формы по ОКУД ________</span></div>
    </div>
    <h1>РЕЦЕПТ</h1>
    ${row("Дата оформления", opts.date)}
    ${row("Фамилия, инициалы пациента", opts.patient)}
    ${row("Дата рождения", opts.born)}
    ${row("Фамилия, инициалы врача", opts.doctor)}
    ${rps}
    <div class="sign">Подпись врача ________________ &nbsp;&nbsp; личная печать</div>
    <div class="term">${escapeHtml(term)}</div>
  </section>`;
}

const PRINT_CSS = `<style>
  @page { size: A5 portrait; margin: 10mm; }
  body { padding: 0 !important; margin: 0; color: #000 !important; font-family: "Times New Roman", Times, serif !important; font-size: 12px; line-height: 1.35; }
  .sheet { page-break-after: always; }
  .sheet:last-child { page-break-after: auto; }
  .top { display: flex; justify-content: space-between; gap: 12px; }
  .stamp { max-width: 70%; }
  .org { font-weight: 700; }
  .muted { color: #333; font-size: 10px; }
  .code { text-align: right; font-size: 11px; white-space: nowrap; }
  h1 { text-align: center; font-size: 16px; letter-spacing: 0.12em; margin: 10px 0 8px; font-weight: 700; }
  .row { display: flex; gap: 8px; border-bottom: 1px dotted #000; margin-top: 6px; }
  .k { flex: 0 0 auto; }
  .v { flex: 1; min-height: 1em; }
  .rp { margin-top: 10px; }
  .sub { padding-left: 1.6em; }
  .sign { margin-top: 16px; }
  .term { margin-top: 8px; font-size: 11px; }
</style>`;

export function Rx107Block({
  show,
  session,
  setSession,
  patient,
  embedded,
}: {
  show: boolean;
  session: SessionState;
  setSession: (patch: Partial<SessionState>) => void;
  patient: Patient | undefined;
  /** Внутри карточки назначений, а не отдельной секцией ниже. */
  embedded?: boolean;
}) {
  const setToast = useAppStore((s) => s.setToast);
  if (!show) return null;
  const lines = (session.recommendations || []).map((s) => s.trim()).filter(Boolean);
  const on = chosen(session, lines);
  const picked = lines.filter((line) => on.has(line));
  const sheets = Math.max(1, Math.ceil(picked.length / 3));

  function toggle(line: string) {
    const cur = chosen(useAppStore.getState().session, lines);
    if (cur.has(line)) cur.delete(line);
    else cur.add(line);
    setSession({ rx107Pick: [...cur] });
  }

  function print() {
    const live = useAppStore.getState().session;
    const list = (live.recommendations || []).map((s) => s.trim()).filter(Boolean);
    const want = list.filter((line) => chosen(live, list).has(line));
    if (!want.length) {
      setToast("Отметь препараты для бланка");
      return;
    }
    const who = stamp();
    const head = {
      clinic: who.clinic,
      contact: who.contact,
      doctor: who.doctor,
      patient: patient ? formatPatient(patient) : "",
      born: bornOf(patient),
      date: today(),
      long: !!live.rx107Long,
    };
    const pages: string[] = [];
    for (let i = 0; i < want.length; i += 3) pages.push(sheetHtml({ ...head, lines: want.slice(i, i + 3) }));
    printHtml(`${PRINT_CSS}${pages.join("")}`, "Рецепт 107-1/у");
  }

  const body = (
    <>
      <p className="mb-1.5 text-[11px] leading-snug text-mute">
        Отметь, что попадёт на бланк. На одном листе до трёх препаратов, дальше следующий. Штамп и врач — из шаблона
        печати. Подпись ставится от руки.
      </p>
      {lines.length === 0 ? (
        <p className="text-sm text-ink-soft">В назначениях пока пусто.</p>
      ) : (
        <div className="flex flex-col gap-1">
          {lines.map((line, i) => {
            const active = on.has(line);
            return (
              <button
                key={`${i}:${line}`}
                type="button"
                onClick={() => toggle(line)}
                className={`rounded-md border px-2 py-1 text-left text-sm leading-snug ${
                  active ? "border-teal/40 bg-teal-soft text-ink" : "border-line bg-paper text-ink-soft"
                }`}
              >
                <span className={`mr-1.5 text-[10px] font-semibold tracking-wide uppercase ${active ? "text-teal" : "text-mute"}`}>
                  {active ? "в рецепт" : "мимо"}
                </span>
                {line}
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {(
          [
            [false, "60 дней"],
            [true, "до 1 года"],
          ] as const
        ).map(([long, label]) => {
          const active = !!session.rx107Long === long;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setSession({ rx107Long: long })}
              className={`rounded-md px-2 py-1 text-xs ${active ? "bg-teal text-paper" : "border border-line bg-paper text-ink-soft"}`}
            >
              {label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={print}
          className="ml-auto inline-flex items-center gap-1 rounded-md bg-teal px-2.5 py-1 text-xs font-semibold text-paper"
        >
          <Printer className="size-3.5" />
          {picked.length > 3 ? `печать · ${sheets} ${blanksWord(sheets)}` : "печать бланка"}
        </button>
      </div>
      {session.rx107Long ? (
        <p className="mt-1.5 text-[11px] leading-snug text-mute">
          На бланке будет пометка «по специальному назначению», срок 1 год, отпуск ежемесячно. Для такого рецепта нужна
          печать «Для рецептов».
        </p>
      ) : null}
    </>
  );

  if (embedded) {
    return (
      <div className="mt-3 rounded-md border border-teal/30 bg-paper/40 px-2 py-2">
        <div className="mb-1.5 text-sm font-semibold">Рецепт 107-1/у{picked.length ? ` · ${picked.length}` : ""}</div>
        {body}
      </div>
    );
  }

  return (
    <Sec
      id="rx107"
      title="Рецепт 107-1/у"
      badge={picked.length ? String(picked.length) : undefined}
      stayOpen
      open={session.openSection === "rx107"}
      onOpen={() => setSession({ openSection: session.openSection === "rx107" ? null : "rx107" })}
      onRemove={() => useAppStore.getState().toggleBlock("rx107")}
    >
      {body}
    </Sec>
  );
}
