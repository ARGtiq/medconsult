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

const ORG = "ООО «Медика Плюс»";
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function todayParts() {
  const d = new Date();
  return {
    day: String(d.getDate()).padStart(2, "0"),
    month: MONTHS[d.getMonth()],
    year: String(d.getFullYear()),
  };
}

function isChild(patient: Patient | undefined) {
  const n = parseInt(String(patient?.age || "").replace(/[^\d]/g, ""), 10);
  if (Number.isFinite(n) && n > 0) return n < 18;
  const dob = (patient?.dob || "").trim();
  const iso = dob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!iso) return false;
  const born = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  const m = now.getMonth() - born.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < born.getDate())) years -= 1;
  return years < 18;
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
  return {
    clinic: clinic || ORG,
    doctor,
    contact,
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
  child: boolean;
  long: boolean;
  lines: string[];
}) {
  const when = todayParts();
  const u = (on: boolean, text: string) => (on ? `<u>${text}</u>` : text);
  const slots = [0, 1, 2].map((i) => opts.lines[i] || "");
  const rps = slots
    .map((line) => {
      const item = line ? rpOf(line) : null;
      const second = item
        ? `D.t.d. N ${item.qty ? escapeHtml(item.qty) : "______"}&nbsp;&nbsp;&nbsp;S. ${item.signa ? escapeHtml(item.signa) : ""}`
        : "";
      return `<div class="rp">
        <div class="rp1"><span class="rk">руб.</span><span class="rk">коп.</span><span class="rk">Rp.</span><span class="rx">${item ? escapeHtml(item.rp) : ""}</span></div>
        <div class="dline">${second}</div>
        <div class="dline"></div>
        <div class="sep"></div>
      </div>`;
    })
    .join("");
  return `<section class="face">
    <div class="annex">Приложение № 2<br>к приказу Министерства здравоохранения<br>Российской Федерации<br>от 24 ноября 2021 г. № 1094н</div>
    <div class="form-title">Форма рецептурного бланка № 107-1/у</div>
    <div class="head">
      <div class="head-l">
        <div>Министерство здравоохранения<br>Российской Федерации</div>
        <div class="lbl">Наименование (штамп)<br>медицинской организации</div>
        <div class="org">${escapeHtml(opts.clinic || ORG)}</div>
        ${opts.contact ? `<div class="addr">${escapeHtml(opts.contact)}</div>` : ""}
        <div class="lbl ip">Наименование (штамп)<br>индивидуального предпринимателя<br><span class="fine">(указать адрес, номер и дату лицензии, наименование органа государственной власти, выдавшего лицензию)</span></div>
      </div>
      <div class="head-r">
        <div>Код формы по ОКУД ______________</div>
        <div>Код учреждения по ОКПО __________</div>
        <div class="doc">Медицинская документация<br>Форма № 107-1/у<br>Утверждена приказом<br>Министерства здравоохранения<br>Российской Федерации<br>от 24 ноября 2021 г. № 1094н</div>
      </div>
    </div>
    <div class="sep fat"></div>
    <div class="rx-title">РЕЦЕПТ</div>
    <div class="center">(${u(!opts.child, "взрослый")}, ${u(opts.child, "детский")} – нужное подчеркнуть)</div>
    <div class="center date">«${when.day}» ${when.month} ${when.year} г.</div>
    <div class="field"><div class="cap">Фамилия, инициалы имени и отчества (последнее – при наличии) пациента</div><div class="line">${escapeHtml(opts.patient)}</div></div>
    <div class="field"><div class="cap">Дата рождения</div><div class="line">${escapeHtml(opts.born)}</div></div>
    <div class="field"><div class="cap">Фамилия, инициалы имени и отчества (последнее – при наличии) лечащего врача (фельдшера, акушерки)</div><div class="line">${escapeHtml(opts.doctor)}</div></div>
    ${rps}
    <div class="sign">
      <div>Подпись<br>и печать лечащего врача<br><span class="fine">(подпись фельдшера, акушерки)</span></div>
      <div class="mp">М.П.</div>
    </div>
    <div class="term">Рецепт действителен в течение ${u(!opts.long, "60 дней")}, ${u(opts.long, "до 1 года")} (${opts.long ? "365" : "__________"})<br><span class="fine">(нужное подчеркнуть)&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(указать количество дней)</span></div>
  </section>
  <section class="back">
    <div>Оборотная сторона</div>
    <div class="vk-wrap"><div class="vk">Отметка о назначении лекарственного препарата по решению врачебной комиссии</div></div>
    <table class="pharm">
      <tr><th>Приготовил</th><th>Проверил</th><th>Отпустил</th></tr>
      <tr><td></td><td></td><td></td></tr>
    </table>
  </section>`;
}

const PRINT_CSS = `<style>
  @page { size: A5 portrait; margin: 7mm; }
  html, body { padding: 0 !important; margin: 0 !important; color: #000 !important; background: #fff !important; font-family: "Times New Roman", Times, serif !important; font-size: 9.5px !important; line-height: 1.2 !important; }
  .face, .back { page-break-after: always; }
  .back:last-child { page-break-after: auto; }
  .annex { text-align: right; font-size: 8px; line-height: 1.15; }
  .form-title { text-align: center; font-weight: 700; font-size: 12px; margin: 4px 0 6px; }
  .head { display: flex; justify-content: space-between; gap: 10px; }
  .head-l { width: 58%; }
  .head-r { width: 40%; text-align: left; }
  .lbl { margin-top: 6px; }
  .fine { font-size: 7.5px; }
  .org { font-weight: 700; font-size: 12px; margin-top: 1px; text-decoration: underline; }
  .addr { font-size: 8px; }
  .ip { margin-top: 8px; }
  .doc { margin-top: 8px; }
  .sep { border-top: 1px dashed #000; margin-top: 2px; }
  .sep.fat { margin: 6px 0 4px; }
  .rx-title { text-align: center; font-weight: 700; letter-spacing: 0.18em; font-size: 13px; }
  .center { text-align: center; }
  .date { margin-top: 2px; }
  .field { margin-top: 4px; }
  .cap { font-size: 8.5px; }
  .line { border-bottom: 1px solid #000; min-height: 1.15em; font-weight: 700; }
  .rp { margin-top: 5px; }
  .rp1 { display: flex; align-items: flex-end; gap: 0; }
  .rk { display: inline-block; width: 8mm; border-right: 1px solid #000; text-align: center; font-size: 8px; }
  .rk:last-of-type { width: 8mm; }
  .rx { flex: 1; border-bottom: 1px dotted #000; min-height: 1.1em; padding-left: 3px; font-weight: 700; }
  .dline { border-bottom: 1px dotted #000; min-height: 1.15em; margin-top: 1px; padding-left: 24mm; }
  .sign { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8px; }
  .mp { font-weight: 700; margin-right: 18mm; }
  .term { text-align: center; margin-top: 8px; font-size: 8.5px; }
  .vk-wrap { display: flex; justify-content: flex-end; margin-top: 8px; }
  .vk { width: 62%; border: 1px solid #000; min-height: 18mm; padding: 2px 4px; text-align: center; font-size: 8.5px; }
  table.pharm { width: 100%; border-collapse: collapse; margin-top: 4px; }
  table.pharm th, table.pharm td { border: 1px solid #000; font-weight: 400; text-align: center; font-size: 9px; }
  table.pharm td { height: 8mm; }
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
      child: isChild(patient),
      long: !!live.rx107Long,
    };
    const pages: string[] = [];
    for (let i = 0; i < want.length; i += 3) pages.push(sheetHtml({ ...head, lines: want.slice(i, i + 3) }));
    printHtml(`${PRINT_CSS}${pages.join("")}`, "Рецепт 107-1/у");
  }

  const body = (
    <>
      <p className="mb-1.5 text-[11px] leading-snug text-mute">
        Отметь, что попадёт на бланк. На одном листе три назначения, как в форме. Штамп организации — ООО «Медика Плюс»,
        если в шаблоне печати не указана другая. Подпись и печать ставятся от руки.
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
