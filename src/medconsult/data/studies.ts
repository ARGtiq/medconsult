import type { StudyDef, StudyField, StudyInstance, StudySide } from "../types";
import { domainLine, QUESTION_SCALES, scaleFromStudyKey, studyKeyForScale, verdictFor, type ScaleDef } from "./questionnaires";
import { getQuestionScales } from "./templates";

export const STUDIES: StudyDef[] = [
  {
    key: "ta_prostate",
    label: "УЗИ простаты",
    category: "instrumental",
    group: "УЗИ",
    template:
      "УЗИ предстательной железы от {date}: размеры {length}×{width}×{height} мм, объём {volume} см³, контуры ровные, эхоструктура {echo}. Остаточная моча {residual} мл. Узлы: {nodes}.",
    fields: [
      { key: "length", label: "Длина", unit: "мм", kind: "number", normal: "норма до 40" },
      { key: "width", label: "Ширина", unit: "мм", kind: "number", normal: "норма до 45" },
      { key: "height", label: "Высота", unit: "мм", kind: "number", normal: "норма до 35" },
      {
        key: "volume",
        label: "Объём",
        unit: "см³",
        normal: "Д×Ш×В×0,52",
        computed: true,
        formula: "prostate_volume",
      },
      { key: "residual", label: "Остаточная моча", unit: "мл", kind: "number", normal: "<50 мл", refOp: "lt", refMax: 50 },
      { key: "echo", label: "Эхоструктура", kind: "select", options: ["однородная", "неоднородная", "диффузно изменена"], normal: "однородная" },
      { key: "nodes", label: "Узлы", kind: "select", options: ["нет", "есть"], normal: "нет" },
    ],
    referenceNotes: "Объём = длина × ширина × высота × 0,52 (размеры в мм → см³ / 1000). Норма до 25–30 см³.",
  },
  {
    key: "trus",
    label: "ТРУЗИ",
    category: "instrumental",
    group: "УЗИ",
    template:
      "ТРУЗИ предстательной железы от {date}: размеры {length}×{width}×{height} мм, объём {volume} см³, контуры ровные, очаговых изменений не выявлено. Семенные пузырьки не изменены.",
    fields: [
      { key: "length", label: "Длина", unit: "мм", kind: "number", normal: "до 40" },
      { key: "width", label: "Ширина", unit: "мм", kind: "number", normal: "до 45" },
      { key: "height", label: "Высота", unit: "мм", kind: "number", normal: "до 35" },
      {
        key: "volume",
        label: "Объём",
        unit: "см³",
        normal: "Д×Ш×В×0,52",
        computed: true,
        formula: "prostate_volume",
      },
    ],
    referenceNotes: "Объём простаты в норме до 25–30 см³. ТРУЗИ точнее трансабдоминального УЗИ для структуры.",
  },
  {
    key: "kidneys_us",
    label: "УЗИ почек / МП",
    category: "instrumental",
    group: "УЗИ",
    template:
      "УЗИ почек и мочевого пузыря от {date}: почки расположены типично. Правая — {rightSize} мм, левая — {leftSize} мм. Паренхима {parenchyma} мм. ЧЛС не расширена. Пузырь: объём {bladder} мл, остаточная моча {residual} мл ({residualPct}%).",
    fields: [
      { key: "rightSize", label: "Правая почка", unit: "мм", normal: "~100×50 мм" },
      { key: "leftSize", label: "Левая почка", unit: "мм", normal: "~100×50 мм" },
      { key: "parenchyma", label: "Паренхима", unit: "мм", kind: "number", normal: "15–25 мм", refOp: "range", refMin: 15, refMax: 25 },
      { key: "bladder", label: "Объём МП", unit: "мл", kind: "number", normal: "300–500 мл" },
      {
        key: "residual",
        label: "Остаточная моча",
        unit: "мл",
        kind: "number",
        normal: "≤15% объёма МП",
        refOp: "lte",
        refMax: 15,
        refOf: "bladder",
        refOfMode: "percent",
      },
      {
        key: "residualPct",
        label: "Остаточная, %",
        unit: "%",
        computed: true,
        formula: "{residual}/{bladder}*100",
        normal: "≤15%",
        refOp: "lte",
        refMax: 15,
      },
    ],
    referenceNotes: "Норма почки взрослого ~100×50×40 мм. Паренхима 15–25 мм. Остаточная моча ≤10–15% объёма наполненного пузыря (обычно <50 мл).",
  },
  {
    key: "uroflowmetry",
    label: "Урофлоуметрия",
    category: "instrumental",
    template:
      "Урофлоуметрия от {date}: Qmax {qmax} мл/с, Qavg {qavg} мл/с, время {voidTime} с, объём {voidVolume} мл, остаточная моча {residual} мл. Кривая: {curve}.",
    fields: [
      { key: "qmax", label: "Qmax", unit: "мл/с", kind: "number", normal: ">15", refOp: "gt", refMin: 15 },
      { key: "qavg", label: "Qavg", unit: "мл/с", kind: "number", normal: "обычно ~½ Qmax" },
      { key: "voidTime", label: "Время", unit: "с", kind: "number" },
      { key: "voidVolume", label: "Объём", unit: "мл", kind: "number", normal: "150–400 мл информативно" },
      { key: "residual", label: "Остаточная моча", unit: "мл", kind: "number", normal: "<50 мл", refOp: "lt", refMax: 50 },
      { key: "curve", label: "Кривая", kind: "select", options: ["колокол", "плато", "прерывистая", "пилообразная"], normal: "колокол" },
    ],
    referenceNotes: "Qmax >15 мл/с — норма. <10 мл/с — признак инфравезикальной обструкции.",
  },
  {
    key: "scrotum_us",
    label: "УЗИ мошонки",
    category: "instrumental",
    group: "УЗИ",
    template:
      "УЗИ органов мошонки от {date}: правое яичко {rightTestis} мм, левое {leftTestis} мм, эхоструктура однородная, придатки не увеличены, свободной жидкости нет.",
    fields: [
      { key: "rightTestis", label: "Правое яичко", unit: "мм", normal: "~40×25×20 мм, 12–20 см³" },
      { key: "leftTestis", label: "Левое яичко", unit: "мм", normal: "~40×25×20 мм, 12–20 см³" },
    ],
    referenceNotes: "Объём яичка 12–20 см³. Разница >20% — настороженность. Варикоцеле: вены >2–3 мм.",
  },
  {
    key: "penile_doppler",
    label: "Допплер полового члена",
    category: "instrumental",
    template:
      "Допплерография сосудов полового члена от {date}: PSV {psv} см/с, EDV {edv} см/с, RI {ri}. Заключение: {conclusion}.",
    fields: [
      { key: "psv", label: "PSV", unit: "см/с", normal: ">30 норма, <25 артериальная недостаточность" },
      { key: "edv", label: "EDV", unit: "см/с", normal: "<5 норма, >5 веноокклюзия" },
      { key: "ri", label: "RI", normal: ">0.8 норма" },
      { key: "conclusion", label: "Заключение", normal: "данных за васкулогенную ЭД нет" },
    ],
    referenceNotes: "PSV >30 см/с и RI >0.8 — норма притока. EDV >5 см/с — веноокклюзивная недостаточность.",
  },
  {
    key: "oam",
    label: "ОАМ",
    category: "lab",
    template:
      "ОАМ от {date}: цвет {color}, прозрачность {clarity}, уд. вес {density}, белок {protein}, лейк. {leukocytes} в п/зр, эр. {erythrocytes} в п/зр, бактерии {bacteria}, нитриты {nitrites}.",
    fields: [
      { key: "color", label: "Цвет", kind: "select", options: ["соломенно-жёлтый", "жёлтый", "тёмно-жёлтый", "красный", "коричневый"], normal: "соломенно-жёлтый" },
      { key: "clarity", label: "Прозрачность", kind: "select", options: ["прозрачная", "слегка мутная", "мутная"], normal: "прозрачная" },
      { key: "density", label: "Уд. вес", kind: "number", normal: "1.010–1.025", refOp: "range", refMin: 1.01, refMax: 1.025 },
      { key: "protein", label: "Белок", unit: "г/л", kind: "number", normal: "отриц. / <0.033", refOp: "lt", refMax: 0.033 },
      { key: "leukocytes", label: "Лейкоциты", unit: "в п/зр", kind: "number", normal: "0–3 (муж)", refOp: "range", refMin: 0, refMax: 3 },
      { key: "erythrocytes", label: "Эритроциты", unit: "в п/зр", kind: "number", normal: "0–2", refOp: "range", refMin: 0, refMax: 2 },
      { key: "bacteria", label: "Бактерии", kind: "select", options: ["не обнаружены", "скудно", "умеренно", "обильно"], normal: "не обнаружены" },
      { key: "nitrites", label: "Нитриты", kind: "select", options: ["отрицательно", "положительно"], normal: "отрицательно" },
    ],
    referenceNotes: "Лейкоцитурия >5–10 + нитриты + бактерии — признаки ИМП.",
  },
  {
    key: "oak",
    label: "ОАК",
    category: "lab",
    template:
      "ОАК от {date}: Hb {hb} г/л, эр. {rbc} ×10¹²/л, лейк. {wbc} ×10⁹/л, тр. {plt} ×10⁹/л, СОЭ {esr} мм/ч.",
    fields: [
      { key: "hb", label: "Гемоглобин", unit: "г/л", kind: "number", normal: "130–160 (муж)", refOp: "range", refMin: 130, refMax: 160 },
      { key: "rbc", label: "Эритроциты", unit: "×10¹²/л", kind: "number", normal: "4.0–5.5", refOp: "range", refMin: 4, refMax: 5.5 },
      { key: "wbc", label: "Лейкоциты", unit: "×10⁹/л", kind: "number", normal: "4.0–9.0", refOp: "range", refMin: 4, refMax: 9 },
      { key: "plt", label: "Тромбоциты", unit: "×10⁹/л", kind: "number", normal: "150–400", refOp: "range", refMin: 150, refMax: 400 },
      { key: "esr", label: "СОЭ", unit: "мм/ч", kind: "number", normal: "2–15 (муж)", refOp: "range", refMin: 2, refMax: 15 },
    ],
    referenceNotes: "Лейкоцитоз + сдвиг влево + СОЭ — воспаление. Hb <130 у мужчин — анемия.",
  },
  {
    key: "bh_blood",
    label: "БХ крови",
    category: "lab",
    hint: "креатинин, АЛТ, АСТ, глюкоза…",
    template:
      "БХ крови от {date}: креатинин {crea} мкмоль/л, мочевина {urea} ммоль/л, мочевая кислота {uric} мкмоль/л, АЛТ {alt} Ед/л, АСТ {ast} Ед/л, билирубин общ. {bili} мкмоль/л, глюкоза {glucose} ммоль/л, белок {protein} г/л, калий {k} ммоль/л, натрий {na} ммоль/л.",
    fields: [
      { key: "crea", label: "Креатинин", unit: "мкмоль/л", kind: "number", normal: "62–115 (муж)", refOp: "range", refMin: 62, refMax: 115 },
      { key: "urea", label: "Мочевина", unit: "ммоль/л", kind: "number", normal: "2,5–8,3", refOp: "range", refMin: 2.5, refMax: 8.3 },
      { key: "uric", label: "Мочевая кислота", unit: "мкмоль/л", kind: "number", normal: "200–420 (муж)", refOp: "range", refMin: 200, refMax: 420 },
      { key: "alt", label: "АЛТ", unit: "Ед/л", kind: "number", normal: "≤40", refOp: "lte", refMax: 40 },
      { key: "ast", label: "АСТ", unit: "Ед/л", kind: "number", normal: "≤40", refOp: "lte", refMax: 40 },
      { key: "bili", label: "Билирубин общ.", unit: "мкмоль/л", kind: "number", normal: "3,4–20,5", refOp: "range", refMin: 3.4, refMax: 20.5 },
      { key: "glucose", label: "Глюкоза", unit: "ммоль/л", kind: "number", normal: "3,3–5,5", refOp: "range", refMin: 3.3, refMax: 5.5 },
      { key: "protein", label: "Общий белок", unit: "г/л", kind: "number", normal: "65–85", refOp: "range", refMin: 65, refMax: 85 },
      { key: "k", label: "Калий", unit: "ммоль/л", kind: "number", normal: "3,5–5,1", refOp: "range", refMin: 3.5, refMax: 5.1 },
      { key: "na", label: "Натрий", unit: "ммоль/л", kind: "number", normal: "136–145", refOp: "range", refMin: 136, refMax: 145 },
    ],
    referenceNotes: "Референсы мужские, ориентир. Отклонение от нормы подчёркивается в тексте для копирования.",
  },
  {
    key: "custom_lab",
    label: "Свой анализ",
    category: "lab",
    hint: "название, дата и текст",
    template: "{title} от {date}: {body}",
    templateEdited: true,
    fields: [
      { key: "title", label: "Название" },
      { key: "body", label: "Текст", long: true },
    ],
    referenceNotes: "Впишите название и текст. Дата — в строке сверху. Пустое название в протоколе станет «Свой анализ».",
  },
  {
    key: "psa",
    label: "ПСА",
    category: "lab",
    template: "ПСА общий от {date}: {total} нг/мл, свободный {free} нг/мл, доля свободного {ratio} %.",
    fields: [
      { key: "total", label: "Общий ПСА", unit: "нг/мл", kind: "number", normal: "<4", refOp: "lt", refMax: 4 },
      { key: "free", label: "Свободный", unit: "нг/мл", kind: "number" },
      { key: "ratio", label: "Доля св.", unit: "%", computed: true, formula: "{free}/{total}*100", normal: ">15%", refOp: "gt", refMin: 15 },
    ],
    referenceNotes: "ПСА интерпретировать вместе с объёмом простаты (плотность ПСА).",
  },
  {
    key: "prostate_secret",
    label: "Секрет простаты",
    category: "lab",
    sparse: true,
    hint: "лейкоциты, лецитин, флора",
    template: "Секрет простаты от {date}: лейк. {leukocytes} в п/зр, лецитиновые зёрна {lecithin}, флора {flora}.",
    fields: [
      { key: "leukocytes", label: "Лейкоциты", unit: "в п/зр", normal: "<10" },
      { key: "lecithin", label: "Лецитиновые зёрна", normal: "обильно" },
      { key: "flora", label: "Флора", normal: "нет" },
      { key: "epithelium", label: "Эпителий" },
      { key: "amyloid", label: "Амилоидные тельца" },
    ],
    referenceNotes: "Лейкоциты >10–15 в п/зр + снижение лецитиновых зёрен — воспалительный секрет. Не заменяет посев и ПЦР.",
  },
  {
    key: "urine_culture",
    label: "Посев мочи",
    category: "lab",
    sparse: true,
    hint: "возбудитель, КОЕ, чувствительность",
    template: "Посев мочи от {date}: {result}.",
    fields: [
      { key: "result", label: "Результат", normal: "стерильно" },
      { key: "pathogen", label: "Возбудитель" },
      { key: "cfu", label: "КОЕ/мл", normal: "значимо ≥10⁵" },
      { key: "sensitivity", label: "Чувствительность" },
    ],
    referenceNotes: "Значимая бактериурия обычно ≥10⁵ КОЕ/мл. При цистите/простатите порог ниже, если клиника яркая.",
  },
  {
    key: "pcr_sti",
    label: "ПЦР ИППП",
    category: "lab",
    sparse: true,
    hint: "хламидии, гонорея, M.genitalium…",
    template: "ПЦР ИППП от {date}: {summary}.",
    fields: [
      { key: "ct", label: "C. trachomatis", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "ng", label: "N. gonorrhoeae", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "mg", label: "M. genitalium", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "uu", label: "U. urealyticum", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "up", label: "U. parvum", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "mh", label: "M. hominis", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "tv", label: "T. vaginalis", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
      { key: "hpv", label: "ВПЧ", kind: "select", options: ["не обнар.", "обнар."], normal: "не обнар." },
    ],
    referenceNotes: "В Медлок попадут только заполненные позиции. «не обнар.» / «обнар.» достаточно.",
  },
  {
    key: "spermogram",
    label: "Спермограмма",
    category: "lab",
    sparse: true,
    hint: "ВОЗ 2021, объём × концентрация",
    template: "Спермограмма от {date}: объём {volume} мл, концентрация {concentration} млн/мл.",
    fields: [
      { key: "volume", label: "Объём", unit: "мл", kind: "number", normal: "≥1,4 (ВОЗ 2021)", refOp: "gte", refMin: 1.4 },
      { key: "concentration", label: "Концентрация", unit: "млн/мл", kind: "number", normal: "≥16", refOp: "gte", refMin: 16 },
      {
        key: "totalCount",
        label: "Всего",
        unit: "млн",
        normal: "≥39",
        computed: true,
        formula: "sperm_total",
      },
      { key: "motilityPR", label: "PR (a+b)", unit: "%", normal: "≥30" },
      { key: "motilityTotal", label: "Общая подвижность", unit: "%", normal: "≥42" },
      { key: "morphology", label: "Морфология Крюгер", unit: "%", normal: "≥4" },
      { key: "vitality", label: "Жизнеспособн.", unit: "%", normal: "≥54" },
      { key: "leukocytes", label: "Лейкоциты", unit: "млн/мл", normal: "<1" },
      { key: "ph", label: "pH", normal: "≥7,2" },
      { key: "liquefaction", label: "Разжижение", unit: "мин", normal: "≤60" },
      { key: "agglutination", label: "Агглютинация", normal: "нет" },
      { key: "comment", label: "Заключение" },
    ],
    referenceNotes:
      "Нижние референсы ВОЗ 2021. Всего = объём × концентрация. Предыдущий результат подставляется в скобках.",
  },
  {
    key: "semen_culture",
    label: "Посев эякулята",
    category: "lab",
    sparse: true,
    hint: "посев спермы",
    template: "Посев эякулята от {date}: {result}.",
    fields: [
      { key: "result", label: "Результат", normal: "роста нет" },
      { key: "pathogen", label: "Возбудитель" },
      { key: "cfu", label: "КОЕ/мл" },
      { key: "sensitivity", label: "Чувствительность" },
    ],
    referenceNotes: "Интерпретировать вместе со спермограммой и клиникой (простатит, бесплодие).",
  },
  {
    key: "hormones",
    label: "Гормоны",
    category: "lab",
    sparse: true,
    hint: "Т, ГСПГ, ЛГ, ФСГ, пролактин",
    template: "Гормоны от {date}: Т {t} нмоль/л.",
    fields: [
      { key: "t", label: "Тестостерон", unit: "нмоль/л", normal: "утро 8,3–29" },
      { key: "freeT", label: "Св. Т", unit: "пмоль/л" },
      { key: "shbg", label: "ГСПГ", unit: "нмоль/л", normal: "18–54" },
      { key: "lh", label: "ЛГ", unit: "МЕ/л", normal: "1,7–8,6" },
      { key: "fsh", label: "ФСГ", unit: "МЕ/л", normal: "1,5–12,4" },
      { key: "prl", label: "Пролактин", unit: "мМЕ/л", normal: "86–324" },
      { key: "e2", label: "Эстрадиол", unit: "пмоль/л", normal: "40–160" },
      { key: "tsh", label: "ТТГ", unit: "мМЕ/л", normal: "0,4–4,0" },
    ],
    referenceNotes:
      "Т лучше утром. нг/мл × 3,47 = нмоль/л. Низкий Т + высокий ЛГ/ФСГ — первичный гипогонадизм; низкий Т + низкий/нормальный ЛГ — вторичный.",
  },
  {
    key: "creatinine_gfr",
    label: "Креатинин / СКФ",
    category: "lab",
    sparse: true,
    hint: "почечная функция",
    template: "Креатинин от {date}: {crea} мкмоль/л, СКФ {egfr}.",
    fields: [
      { key: "crea", label: "Креатинин", unit: "мкмоль/л", kind: "number", normal: "62–115 (муж)", refOp: "range", refMin: 62, refMax: 115 },
      { key: "egfr", label: "СКФ", unit: "мл/мин/1,73", kind: "number", normal: "≥90", refOp: "gte", refMin: 90 },
      { key: "urea", label: "Мочевина", unit: "ммоль/л", kind: "number", normal: "2,8–7,2", refOp: "range", refMin: 2.8, refMax: 7.2 },
    ],
    referenceNotes: "СКФ <60 — снижение функции. Перед КТ с контрастом и НПВС смотреть креатинин.",
  },
  {
    key: "urethral_smear",
    label: "Мазок из уретры",
    category: "lab",
    sparse: true,
    hint: "микроскопия",
    template: "Мазок из уретры от {date}: лейк. {leukocytes} в п/зр.",
    fields: [
      { key: "leukocytes", label: "Лейкоциты", unit: "в п/зр", normal: "0–4" },
      { key: "flora", label: "Флора", normal: "нет" },
      { key: "gc", label: "Гонококки", normal: "не обнар." },
      { key: "tv", label: "Трихомонады", normal: "не обнар." },
    ],
    referenceNotes: "Лейкоциты ≥5 в п/зр — уретрит. Гонококки/трихомонады — при микроскопии; ПЦР чувствительнее.",
  },
  {
    key: "questionnaires",
    label: "Анкеты",
    category: "questionnaire",
    hint: "IPSS, МИЭФ-5, PEDT, NIH-CPSI, AMS",
    template: "Анкеты от {date}: {summary}.",
    fields: [
      { key: "ipss", label: "IPSS", normal: "0–7 лёгкие · 8–19 умеренные · 20–35 тяжёлые" },
      { key: "ipssQol", label: "IPSS-QoL", normal: "0 отлично — 6 невыносимо" },
      { key: "iief5", label: "МИЭФ-5", normal: "22–25 нет ЭД · 17–21 лёгкая · 12–16 лёгкая/умеренная · 8–11 умеренная · 5–7 тяжёлая" },
      { key: "pedt", label: "PEDT", normal: "≥11 ПЭ · 9–10 вероятная · ≤8 нет" },
      { key: "nihcpsi", label: "NIH-CPSI", normal: "0–43 (боль 0–21, мочеиспуск. 0–10, QoL 0–12)" },
      { key: "iciq", label: "ICIQ-SF", normal: "0–21 · 1–5 лёгкая · 6–12 умеренная · 13–21 тяжёлая инконтиненция" },
      { key: "ams", label: "AMS", normal: "17–26 нет · 27–36 лёгкие · 37–49 умеренные · ≥50 тяжёлые" },
      { key: "other", label: "Другая", normal: "название и балл" },
    ],
    referenceNotes:
      "IPSS 0–35. МИЭФ-5 (IIEF-5) 5–25. PEDT ≥11 — преждевременная эякуляция. NIH-CPSI — хронический простатит. ICIQ-SF — недержание. AMS — возрастной андрогенный дефицит.",
  },
];

export function getStudy(key: string) {
  return STUDIES.find((s) => s.key === key) ?? null;
}

export function prostateVolume(length: string, width: string, height: string) {
  const l = parseFloat(length.replace(",", "."));
  const w = parseFloat(width.replace(",", "."));
  const h = parseFloat(height.replace(",", "."));
  if (![l, w, h].every((n) => Number.isFinite(n) && n > 0)) return "";
  return ((l * w * h * 0.52) / 1000).toFixed(0);
}

export function spermTotal(volume: string, concentration: string) {
  const v = parseFloat(volume.replace(",", "."));
  const c = parseFloat(concentration.replace(",", "."));
  if (![v, c].every((n) => Number.isFinite(n) && n >= 0)) return "";
  const n = v * c;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export const STUDY_GROUP_ORDER = ["lab", "instrumental", "questionnaire"] as const;
export const STUDY_GROUP_LABEL: Record<string, string> = {
  lab: "Лаборатория",
  instrumental: "Инструментальные",
  questionnaire: "Анкеты",
  other: "Другое",
};

export function liveScales(): ScaleDef[] {
  try {
    const list = getQuestionScales();
    if (list?.length) return list;
  } catch {
    /* seed */
  }
  return QUESTION_SCALES;
}

export function studiesFromScales(scales: ScaleDef[] = liveScales()): StudyDef[] {
  return scales.map((scale) => ({
    key: studyKeyForScale(scale.totalKey),
    label: scale.title,
    category: "questionnaire" as const,
    hint: scale.hint,
    template: `${scale.title} от {date}: {${scale.totalKey}}.`,
    fields: [
      { key: scale.totalKey, label: scale.title },
      ...(scale.extra ? [{ key: scale.extra.key, label: scale.extra.label }] : []),
    ],
    referenceNotes: scale.hint || "",
  }));
}

export function studyMatchesQuery(s: StudyDef, needle: string) {
  const q = needle.trim().toLowerCase();
  if (!q) return true;
  if (s.label.toLowerCase().includes(q)) return true;
  if ((s.hint || "").toLowerCase().includes(q)) return true;
  if ((s.category || "").toLowerCase().includes(q)) return true;
  if ((s.group || "").toLowerCase().includes(q)) return true;
  const group = STUDY_GROUP_LABEL[s.category] || "";
  if (group.toLowerCase().includes(q)) return true;
  return (s.fields || []).some((f) => f.label.toLowerCase().includes(q));
}

export function applyComputed(def: StudyDef, fields: Record<string, string>) {
  const next = { ...fields };
  for (const f of def.fields) {
    if (!f.formula && !f.computed) continue;
    const expr = f.formula || "";
    if (expr === "prostate_volume") {
      next[f.key] = prostateVolume(next.length || "", next.width || "", next.height || "");
    } else if (expr === "sperm_total") {
      next[f.key] = spermTotal(next.volume || "", next.concentration || "");
    } else if (expr) {
      next[f.key] = evalFormula(expr, next);
    }
  }
  return next;
}

function withPrev(cur: string, prev?: string, prevDate?: string) {
  const c = (cur || "").trim() || "—";
  const p = (prev || "").trim();
  if (!p || p === c) return c;
  const d = prettyDate(prevDate);
  return d ? `${c} (${p}, ${d})` : `${c} (${p})`;
}

type HistoryPoint = { date: string; value: string };
type FieldHistory = Record<string, HistoryPoint[]>;

/** Старые значения анализа: «15,5 (27.08.2024 - 7,7, 06.02.2026 - 16,7)». */
function appendHistory(shown: string, points?: HistoryPoint[]): string {
  if (!points?.length) return shown;
  const note = points.map((x) => `${prettyDate(x.date)} - ${x.value}`).join(", ");
  if (!note) return shown;
  if (!shown || shown === "—") return `(${note})`;
  return `${shown} (${note})`;
}

function seriesValue(
  v: string,
  prev: string | undefined,
  prevDate: string | undefined,
  abnormal: boolean,
  points: HistoryPoint[] | undefined,
  series: boolean,
): string {
  if (!series) return markDeviant(v, prev, prevDate, abnormal);
  return appendHistory(markDeviant(v, "", undefined, abnormal), points);
}

/** Underline the current value in the copy block when it sits outside the reference. */
function markDeviant(cur: string, prev: string | undefined, prevDate: string | undefined, abnormal: boolean) {
  const base = withPrev(cur, prev, prevDate);
  if (!abnormal) return base;
  const c = (cur || "").trim();
  if (!c || c === "—") return base;
  if (base.startsWith(c)) return `++${c}++${base.slice(c.length)}`;
  return `++${base}++`;
}

function parseScore(raw: string) {
  const n = parseFloat(raw.replace(",", ".").replace(/[^\d.+-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function interpretScore(key: string, raw: string, scale?: ScaleDef) {
  const v = (raw || "").trim();
  if (!v) return "";
  const n = parseScore(v);
  if (n === null) return v;
  const hit = verdictFor(scale || liveScales().find((s) => s.totalKey === key), n);
  if (hit) return `${n} (${hit.text})`;
  if (key === "ipss") {
    const band = n <= 7 ? "лёгкие" : n <= 19 ? "умеренные" : "тяжёлые";
    return `${n} (${band})`;
  }
  if (key === "ipssQol") return String(n);
  if (key === "iief5") {
    const band =
      n >= 22 ? "нет ЭД" : n >= 17 ? "лёгкая ЭД" : n >= 12 ? "лёгкая/умеренная ЭД" : n >= 8 ? "умеренная ЭД" : "тяжёлая ЭД";
    return `${n} (${band})`;
  }
  if (key === "pedt") {
    const band = n >= 11 ? "ПЭ" : n >= 9 ? "вероятная ПЭ" : "ПЭ нет";
    return `${n} (${band})`;
  }
  if (key === "nihcpsi") return `${n}`;
  if (key === "iciq") {
    const band = n <= 0 ? "нет" : n <= 5 ? "лёгкая" : n <= 12 ? "умеренная" : "тяжёлая";
    return `${n} (${band})`;
  }
  if (key === "ams") {
    const band = n <= 26 ? "нет" : n <= 36 ? "лёгкие" : n <= 49 ? "умеренные" : "тяжёлые";
    return `${n} (${band})`;
  }
  return v;
}

function parseNumLoose(s: string) {
  const raw = String(s ?? "").trim();
  if (!raw) return null;
  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let t = raw;
  if (lastComma >= 0 && lastDot >= 0) {
    const decAt = Math.max(lastComma, lastDot);
    const thousand = raw[decAt] === "," ? "." : ",";
    t = raw.split(thousand).join("").replace(raw[decAt], ".");
  } else {
    t = raw.replace(",", ".");
  }
  t = t.replace(/\s/g, "").replace(/[^\d.+-]/g, "");
  if (!t || t === "+" || t === "-" || t === "." || t === "+." || t === "-.") return null;
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

/** Up to 2 decimal places, Russian comma, trailing zeros dropped. */
function formatFormulaNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
  if (Math.abs(rounded) < 1e-9) return "0";
  const text = rounded.toFixed(2).replace(/\.?0+$/, "");
  return text.replace(".", ",");
}

export function evalFormula(expr: string, fields: Record<string, string>): string {
  const raw = (expr || "").trim();
  if (!raw) return "";
  if (raw === "prostate_volume") return prostateVolume(fields.length || "", fields.width || "", fields.height || "");
  if (raw === "sperm_total") return spermTotal(fields.volume || "", fields.concentration || "");
  const refs = [...raw.matchAll(/\{([\p{L}\p{N}_]+)\}/gu)].map((m) => m[1]);
  if (refs.some((k) => parseNumLoose(fields[k] || "") == null)) return "";
  let s = raw;
  for (const k of refs.sort((a, b) => b.length - a.length)) {
    const n = parseNumLoose(fields[k] || "");
    s = s.replaceAll(`{${k}}`, n == null ? "NaN" : String(n));
  }
  s = s.replace(/\{[\p{L}\p{N}_]+\}/gu, "NaN");
  s = s.replace(/(\d),(\d)/g, "$1.$2");
  if (s.includes("NaN") || !/^[\d.eE\s+\-*/()]+$/.test(s)) return "";
  try {
    const v = Function(`"use strict"; return (${s})`)();
    if (typeof v !== "number" || !Number.isFinite(v)) return "";
    return formatFormulaNumber(v);
  } catch {
    return "";
  }
}

export function referenceInsertValue(f: StudyField): string {
  const preset = (f.defaultValue || "").trim();
  if (preset) return preset;
  if (f.computed) return "";
  const normal = (f.normal || "").trim();
  if ((f.kind === "select" || f.kind === "multi") && f.options?.length) {
    const hit =
      f.options.find((o) => o.toLowerCase() === normal.toLowerCase()) ||
      f.options.find((o) => normal.toLowerCase().startsWith(o.toLowerCase()));
    if (hit) return f.kind === "multi" ? hit : hit;
  }
  if (!normal || f.refOf) return "";
  if (f.kind === "number" || f.unit) {
    if (/\d+(?:[.,]\d+)?\s*[–\-]\s*\d/.test(normal)) return "";
    const num = normal.match(/(\d+(?:[.,]\d+)?)/);
    return num ? num[1] : "";
  }
  if (normal.length > 48) return "";
  return normal;
}

export type RefWho = { age?: number | null; sex?: "m" | "f" | "" };

export function patientRefWho(p?: { age?: string; sex?: string } | null): RefWho {
  const age = parseNumLoose(String(p?.age || ""));
  const sex = p?.sex === "m" || p?.sex === "f" ? p.sex : "";
  return { age, sex };
}

/** Референс исследования: свои пол и возраст, если в карточке пациента пусто. */
export function mergeRefWho(
  base: RefWho | null | undefined,
  entry?: { refSex?: "m" | "f" | ""; refAge?: string },
): RefWho {
  const sex = entry?.refSex === "m" || entry?.refSex === "f" ? entry.refSex : base?.sex || "";
  const ownAge = (entry?.refAge || "").trim();
  const age = ownAge ? parseNumLoose(ownAge) : base?.age;
  return { age: age ?? null, sex };
}

/** Полоса пола/возраста, если включена и пациент в неё попал. Иначе общий референс поля. */
export function activeRef<T extends StudyField>(field: T, who?: RefWho | null): T {
  const axes = field.refBy || [];
  const bands = field.refBands || [];
  if (!who || !axes.length || !bands.length) return field;
  let best: (typeof bands)[number] | null = null;
  let score = -1;
  for (const band of bands) {
    if (axes.includes("sex")) {
      if (band.sex && who.sex && band.sex !== who.sex) continue;
      if (band.sex && !who.sex) continue;
    }
    if (axes.includes("age")) {
      const bounded = band.ageMin != null || band.ageMax != null;
      if (bounded && who.age == null) continue;
      if (who.age != null && band.ageMin != null && who.age < band.ageMin) continue;
      if (who.age != null && band.ageMax != null && who.age > band.ageMax) continue;
    }
    let s = 0;
    if (band.sex) s += 2;
    if (band.ageMin != null || band.ageMax != null) s += 1;
    if (s > score) {
      best = band;
      score = s;
    }
  }
  if (!best) return field;
  const own = !!(best.refOp || (best.normal || "").trim());
  return {
    ...field,
    refOp: best.refOp || (own ? undefined : field.refOp),
    refMin: best.refMin ?? (best.refOp ? undefined : field.refMin),
    refMax: best.refMax ?? (best.refOp ? undefined : field.refMax),
    normal: (best.normal || "").trim() || field.normal,
  };
}

export function formatRefHint(
  f: { refOp?: string; refMin?: number; refMax?: number; refOf?: string; refOfMode?: string; normal?: string; refBy?: StudyField["refBy"]; refBands?: StudyField["refBands"] },
  who?: RefWho | null,
): string {
  const src = who ? activeRef(f as StudyField, who) : f;
  if (src.normal && String(src.normal).trim()) return String(src.normal).trim();
  if (!src.refOp) return "";
  const pct = src.refOf && src.refOfMode !== "value";
  if (src.refOp === "range" && src.refMin != null && src.refMax != null) {
    return pct ? `${src.refMin}–${src.refMax}%` : `${src.refMin}–${src.refMax}`;
  }
  const op: Record<string, string> = { lt: "<", lte: "≤", gt: ">", gte: "≥", eq: "=" };
  const n = src.refOp === "gt" || src.refOp === "gte" || src.refOp === "eq" ? (src.refMin ?? src.refMax) : (src.refMax ?? src.refMin);
  if (n == null) return "";
  return `${op[src.refOp] || ""}${n}${pct ? "%" : ""}`;
}

export function relativeShare(value: string, ofValue: string): number | null {
  const v = parseNumLoose(value);
  const o = parseNumLoose(ofValue);
  if (v == null || o == null || o === 0) return null;
  return (v / o) * 100;
}

function isAbnormalVsRef(num: number, op: string, min?: number, max?: number): boolean {
  switch (op) {
    case "lt":
      return (max ?? min) != null && num >= (max ?? min)!;
    case "lte":
      return (max ?? min) != null && num > (max ?? min)!;
    case "gt":
      return (min ?? max) != null && num <= (min ?? max)!;
    case "gte":
      return (min ?? max) != null && num < (min ?? max)!;
    case "eq":
      return (min ?? max) != null && num !== (min ?? max)!;
    case "range":
      return (min != null && num < min) || (max != null && num > max);
    default:
      return false;
  }
}

function numberInRule(raw: string, op: NonNullable<StudyField["showIf"]>["op"], num?: number, numMax?: number): boolean {
  const n = parseNumLoose(raw);
  if (n == null || !op || num == null) return false;
  if (op === "lt") return n < num;
  if (op === "lte") return n <= num;
  if (op === "gt") return n > num;
  if (op === "gte") return n >= num;
  if (op === "eq") return n === num;
  if (op === "range") return numMax != null && n >= num && n <= numMax;
  return false;
}

/** True unless a conditional sub-item's parent value misses the chosen values or range. */
export function fieldShown(field: StudyField, values: Record<string, string>): boolean {
  const rule = field.showIf;
  if (!rule?.field) return true;
  const hasValues = !!rule.values?.length;
  const hasOp = !!rule.op && rule.num != null && (rule.op !== "range" || rule.numMax != null);
  if (!hasValues && !hasOp) return true;
  const raw = String(values[rule.field] || "");
  if (hasOp && numberInRule(raw, rule.op, rule.num, rule.numMax)) return true;
  if (!hasValues) return false;
  const parts = raw
    .split(/[,;/]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return rule.values.some((v) => parts.includes(v.trim().toLowerCase()));
}

/** Пустые (ещё не заданные) поля получают фразу из шаблона. Уже стёртое (`""`) не возвращается. */
export function seedDefaultValues(def: StudyDef, fields?: Record<string, string> | null): Record<string, string> {
  const next = { ...(fields || {}) };
  for (const f of def.fields) {
    if (f.computed || f.kind === "heading") continue;
    const preset = (f.defaultValue || "").trim();
    if (!preset) continue;
    if (next[f.key] == null) next[f.key] = preset;
  }
  return next;
}

/** Fill an empty sub-item with its default phrase while the condition holds; clear that phrase when it does not. */
export function applyConditionalDefaults(def: StudyDef, fields: Record<string, string>): Record<string, string> {
  let next = fields;
  for (const f of def.fields) {
    const preset = (f.defaultValue || "").trim();
    if (!preset || !f.showIf?.field) continue;
    const shown = fieldShown(f, next);
    const cur = (next[f.key] || "").trim();
    if (shown && !cur) next = { ...next, [f.key]: preset };
    else if (!shown && cur === preset) next = { ...next, [f.key]: "" };
  }
  return next;
}

/** Compare a filled value to structured ref and/or the `normal` hint. */
export function fieldAbnormal(
  value: string,
  normal?: string,
  field?: StudyField,
  all?: Record<string, string>,
  who?: RefWho | null,
): boolean {
  const v = (value || "").trim();
  if (!v) return false;
  const src = field && who ? activeRef(field, who) : field;
  const num = parseNumLoose(v);

  if (src?.refOp && num != null) {
    let compared = num;
    if (src.refOf && all) {
      const of = parseNumLoose(all[src.refOf] || "");
      if (of != null && of !== 0 && src.refOfMode !== "value") {
        compared = (num / of) * 100;
      } else if (of == null && src.refOfMode !== "value") {
        /* fall through to string normal */
      } else if (of != null && src.refOfMode === "value") {
        compared = num;
      }
    }
    const ofMissing = !!(src.refOf && src.refOfMode !== "value" && parseNumLoose(all?.[src.refOf] || "") == null);
    if (ofMissing) return false;
    return isAbnormalVsRef(compared, src.refOp, src.refMin, src.refMax);
  }

  const nrm = ((who ? src?.normal : "") || normal || src?.normal || "").trim();
  if (!nrm) return false;

  const range = nrm.match(/(\d+(?:[.,]\d+)?)\s*[–\-]\s*(\d+(?:[.,]\d+)?)/);
  if (num != null && range) {
    const lo = parseNumLoose(range[1]);
    const hi = parseNumLoose(range[2]);
    if (lo != null && hi != null) return num < lo || num > hi;
  }
  const until = nrm.match(/(?:^|[^\d])до\s*(\d+(?:[.,]\d+)?)/i);
  if (num != null && until && !range) {
    const hi = parseNumLoose(until[1]);
    return hi != null && num > hi;
  }
  const ge = nrm.match(/(≥|>=|>)\s*(\d+(?:[.,]\d+)?)/);
  const le = nrm.match(/(≤|<=|<)\s*(\d+(?:[.,]\d+)?)/);
  if (num != null && ge) {
    const t = parseNumLoose(ge[2]);
    if (t != null) {
      const lowBad = ge[1] === ">" ? num <= t : num < t;
      if (le) {
        const t2 = parseNumLoose(le[2]);
        const highBad = t2 != null && (le[1] === "<" ? num >= t2 : num > t2);
        return lowBad || !!highBad;
      }
      return lowBad;
    }
  }
  if (num != null && le && !ge) {
    const t = parseNumLoose(le[2]);
    if (t != null) return le[1] === "<" ? num >= t : num > t;
  }

  if (field && (field.kind === "select" || field.kind === "multi" || field.kind === "text" || field.kind === "groups")) {
    const nrmQ = ((who ? src?.normal : "") || normal || field.normal || "").trim();
    const numericHint = field.kind === "text" && num != null && /\d/.test(nrmQ);
    if (nrmQ && nrmQ.length <= 80 && !/^[~≈]/.test(nrmQ) && !numericHint) {
      const accepted = nrmQ
        .split(/[,;/|]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (accepted.length) {
        if (field.kind === "multi" || field.kind === "groups") {
          const parts = v
            .split(/[,;/]+/)
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
          if (parts.length) return parts.some((p) => !accepted.includes(p));
        } else {
          return !accepted.includes(v.trim().toLowerCase());
        }
      }
    }
  }

  if (/не обнар|отриц|стерильно|роста нет|однородн|прозрачн|соломенно/i.test(nrm)) {
    if (/не обнар|отриц|стерильно|роста нет|однородн|прозрачн|соломенно|норма|^[-—–.]+$|нет$/i.test(v)) return false;
    return true;
  }
  return false;
}

export type Deviation = {
  study: string;
  studyKey: string;
  label: string;
  value: string;
  normal: string;
  date?: string;
  /** Nesting of a conditional sub-item. 0 = root field. */
  depth?: number;
};

const WEEKDAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

/** `ДД` день, `ММ` месяц, `ГГ`/`ГГГГ` год, `ДН` день недели. Пусто и `full` — `25.09.2026`. */
export function formatStudyDate(iso: string | undefined | null, format?: string | null): string {
  const raw = String(iso || "").trim();
  if (!raw) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!m) return raw;
  const pattern =
    !format || format === "full" || format === "ДД.ММ.ГГГГ"
      ? "ДД.ММ.ГГГГ"
      : format === "iso"
        ? "ГГГГ-ММ-ДД"
        : format === "short"
          ? "ДД.ММ.ГГ"
          : format;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const dn = WEEKDAYS[dt.getDay()] || "";
  return pattern
    .replaceAll("ДД", m[3])
    .replaceAll("ММ", m[2])
    .replaceAll("ГГГГ", m[1])
    .replaceAll("ГГ", m[1].slice(-2))
    .replaceAll("ДН", dn);
}

function composeStudyDate(
  current: string | undefined,
  previous: string | undefined,
  format?: string | null,
): string {
  const cur = current ? formatStudyDate(current, format) : "—";
  if (previous && previous !== current) return `${cur} (ранее ${formatStudyDate(previous, format)})`;
  return cur;
}

function useLabTemplate(def: StudyDef): boolean {
  const text = (def.template || "").trim();
  if (!text) return false;
  if (!STUDIES.some((s) => s.key === def.key)) return true;
  return def.templateEdited === true;
}

function prettyDate(iso?: string) {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

function fieldDepth(field: StudyField, byKey: Map<string, StudyField>): number {
  let depth = 0;
  let cur: StudyField | undefined = field;
  const seen = new Set<string>();
  while (cur?.showIf?.field && !seen.has(cur.key)) {
    seen.add(cur.key);
    depth += 1;
    cur = byKey.get(cur.showIf.field);
    if (depth > 8) break;
  }
  return depth;
}

function instanceHasValues(fields?: Record<string, string>) {
  return Object.values(fields || {}).some((v) => String(v || "").trim());
}

/** Next «+ предыдущее / ещё результат» row. Copies the prior visit, or the last filled row. */
export function buildAddedInstance(
  entry: { instances: StudyInstance[]; previous?: StudyInstance },
  opts: { copy: boolean; today: string; id: string },
): { instance: StudyInstance; copied: boolean } {
  const last = entry.instances[entry.instances.length - 1];
  let source: StudyInstance | undefined;
  if (opts.copy) {
    if (entry.instances.length === 1 && entry.previous && instanceHasValues(entry.previous.fields)) {
      source = entry.previous;
    } else if (last && instanceHasValues(last.fields)) {
      source = last;
    }
  }
  const fromPrev = !!source && source === entry.previous;
  return {
    copied: !!source,
    instance: {
      id: opts.id,
      date: source && fromPrev && source.date ? source.date : opts.today,
      fields: source ? { ...source.fields } : {},
      omit: source?.omit?.length ? [...source.omit] : undefined,
      bySide: source?.bySide
        ? {
            r: source.bySide.r
              ? { fields: { ...source.bySide.r.fields }, omit: source.bySide.r.omit ? [...source.bySide.r.omit] : undefined }
              : undefined,
            l: source.bySide.l
              ? { fields: { ...source.bySide.l.fields }, omit: source.bySide.l.omit ? [...source.bySide.l.omit] : undefined }
              : undefined,
          }
        : undefined,
    },
  };
}
export function collectDeviations(
  studies: { key: string; instances: StudyInstance[]; hiddenSides?: StudySide[]; refSex?: "m" | "f"; refAge?: string }[],
  lookup: (key: string) => StudyDef | null | undefined,
  who?: RefWho | null,
): Deviation[] {
  const out: Deviation[] = [];
  for (const entry of studies || []) {
    const def = lookup(entry.key);
    if (!def) continue;
    const entryWho = mergeRefWho(who, entry);
    const hidden = new Set(entry.hiddenSides || []);
    for (const inst of entry.instances || []) {
      const date = prettyDate(inst.date);
      if (def.category === "questionnaire") {
        const fields = applyComputed(def, inst.fields || {});
        const scale = scaleFromStudyKey(def.key, liveScales());
        const raw = (fields[scale?.totalKey || ""] || "").trim();
        const n = parseScore(raw);
        if (scale && n != null) {
          const hit = verdictFor(scale, n);
          if (hit?.flag) {
            out.push({
              study: scale.title,
              studyKey: entry.key,
              label: "балл",
              value: interpretScore(scale.totalKey, raw, scale),
              normal: scale.verdicts?.find((v) => !v.flag)?.text || scale.hint || "",
              date,
            });
          }
        }
        continue;
      }
      const packs = def.lateral
        ? (["r", "l"] as const)
            .filter((side) => !hidden.has(side))
            .map((side) => ({
            fields: sideView(inst, side).fields,
            study: `${def.label}, ${side === "r" ? "справа" : "слева"}`,
          }))
        : [{ fields: inst.fields || {}, study: def.label }];
      const byKey = new Map(def.fields.map((f) => [f.key, f]));
      for (const pack of packs) {
        if (def.lateral && !sideHasValues(pack.fields)) continue;
        const fields = applyComputed(def, applyConditionalDefaults(def, pack.fields));
        for (const f of def.fields) {
          if (f.kind === "heading") continue;
          const val = (fields[f.key] || "").trim();
          if (!val || !fieldShown(f, fields)) continue;
          const abnormal = fieldAbnormal(val, f.normal, f, fields, entryWho);
          const child = !!f.showIf?.field;
          if (!abnormal && !child) continue;
          out.push({
            study: pack.study,
            studyKey: entry.key,
            label: f.label,
            value: f.unit ? `${val} ${f.unit}` : val,
            normal: abnormal ? formatRefHint(f, entryWho) : "",
            date,
            depth: fieldDepth(f, byKey),
          });
        }
      }
    }
  }
  return out;
}

function dateSortKey(pretty?: string) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(pretty || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

export type DeviationGroup = {
  study: string;
  studyKey: string;
  date?: string;
  items: Deviation[];
};

/** One block per study result (study + date). Newest date first, undated last. */
export function groupDeviations(list: Deviation[]): DeviationGroup[] {
  const map = new Map<string, DeviationGroup>();
  for (const d of list) {
    const key = `${d.studyKey}|${d.date || ""}`;
    let g = map.get(key);
    if (!g) {
      g = { study: d.study, studyKey: d.studyKey, date: d.date, items: [] };
      map.set(key, g);
    }
    g.items.push(d);
  }
  return [...map.values()].sort((a, b) => {
    const da = dateSortKey(a.date);
    const db = dateSortKey(b.date);
    if (da !== db) {
      if (!da) return 1;
      if (!db) return -1;
      return db.localeCompare(da);
    }
    return a.study.localeCompare(b.study, "ru");
  });
}

export function formatDeviations(list: Deviation[]) {
  const groups = groupDeviations(list);
  if (!groups.length) return "";
  return groups
    .map((g) => {
      const head = `${g.study}${g.date ? ` ${g.date}` : ""}`;
      const body = g.items
        .map((d) => `${d.label} ${d.value}${d.normal ? ` (норма ${d.normal})` : ""}`)
        .join(", ");
      return `${head}: ${body}`;
    })
    .join(". ");
}

function withFieldNote(text: string, _note?: string): string {
  return text;
}

/** Пояснение врача в протокол не попадает. Старые метки {.n} вырезаются. */
function hoistFieldNotes(text: string): string {
  if (!text || !text.includes("{.n}")) return text;
  return text
    .replace(/\{\.n\}[\s\S]*?\{\/\.n\}/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([,.;:])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function fieldShownText(f: StudyField, value: string) {
  const before = (f.before || "").trim();
  const after = (f.after || "").trim();
  if (before || after) return [before, value, after].filter(Boolean).join(" ");
  if (f.phrase) return f.phrase.replaceAll("{value}", value);
  return value;
}

function filledFieldBit(
  f: StudyField,
  fields: Record<string, string>,
  prevFields?: Record<string, string>,
  prevDate?: string,
  who?: RefWho | null,
  history?: FieldHistory,
): { label: string; shown: string } | null {
  const v = (fields[f.key] || "").trim();
  if (!v && !history?.[f.key]?.length) return null;
  const p = prevFields ? (prevFields[f.key] || "").trim() : "";
  const unit = f.unit ? ` ${f.unit}` : "";
  const bad = !!v && fieldAbnormal(v, f.normal, f, fields, who);
  const series = history != null;
  const core = seriesValue(
    series ? v : `${v}${unit}`.trim(),
    series ? p : p ? `${p}${unit}`.trim() : "",
    prevDate,
    bad,
    history?.[f.key],
    series,
  );
  const value = series ? `${core}${unit}`.trim() : core;
  const shown = fieldShownText(f, value);
  return { label: f.showHeading === false ? "" : f.label, shown: withFieldNote(shown, f.note) };
}

/** `{name}` `{summary}` `{lines}` `{abnormal}` — unless a field already owns that key. */
function studyAutoTag(
  tag: string,
  def: StudyDef,
  fields: Record<string, string>,
  prevFields: Record<string, string> | undefined,
  omit: Set<string>,
  prevDate?: string,
  who?: RefWho | null,
  history?: FieldHistory,
): string | null {
  if (def.fields.some((f) => f.kind !== "heading" && f.key === tag)) return null;
  if (tag === "name") return def.label;
  if (tag !== "summary" && tag !== "lines" && tag !== "abnormal") return null;
  const bits: { label: string; shown: string }[] = [];
  for (const f of def.fields) {
    if (f.kind === "heading") continue;
    if (omit.has(f.key) || !fieldShown(f, fields)) continue;
    const v = (fields[f.key] || "").trim();
    if (!v && !history?.[f.key]?.length) continue;
    if (tag === "abnormal" && (!v || !fieldAbnormal(v, f.normal, f, fields, who))) continue;
    const bit = filledFieldBit(f, fields, prevFields, prevDate, who, history);
    if (bit) bits.push(bit);
  }
  const line = (b: { label: string; shown: string }) => (b.label ? `${b.label} - ${b.shown}` : b.shown);
  const inline = (b: { label: string; shown: string }) => (b.label ? `${b.label} ${b.shown}` : b.shown);
  if (tag === "lines") return bits.map(line).join("\n");
  return bits.map(inline).join(", ");
}

function extraTail(extras?: { name?: string; value?: string }[]): string {
  return (extras || [])
    .map((e) => {
      const name = (e.name || "").trim();
      const value = (e.value || "").trim();
      if (!name && !value) return "";
      if (!name) return value;
      if (!value) return name;
      return `${name} - ${value}`;
    })
    .filter(Boolean)
    .join(", ");
}

function withStudyExtras(text: string, extras?: { name?: string; value?: string }[], fallback?: string): string {
  const tail = extraTail(extras);
  const base = text.trim();
  if (!tail) return base;
  if (!base) return fallback ? `${fallback}: ${tail}.` : tail;
  if (base.endsWith(".")) return `${base.slice(0, -1)}, ${tail}.`;
  return `${base}, ${tail}`;
}

/** Ключи тегов в порядке первого появления в тексте шаблона. */
export function templateKeyOrder(template?: string): string[] {
  const re = /\{[+]?([\p{L}\p{N}_]+)\}/gu;
  const out: string[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(template || ""))) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push(m[1]);
  }
  return out;
}

/**
 * Порядок пунктов как в тексте шаблона.
 * Заголовок остаётся перед своим блоком, подпункт без своего тега — сразу за родителем.
 * Пункты, которых нет в тексте, сохраняют взаимный порядок в конце.
 */
export function orderFieldsLikeTemplate<T extends { key?: string; kind?: string; showIf?: { field?: string } | null }>(
  fields: T[],
  template?: string,
): T[] {
  if (!fields || fields.length < 2) return fields;
  const order = templateKeyOrder(template);
  if (!order.length) return fields;
  const index = new Map(order.map((key, i) => [key, i]));
  const score = fields.map((f) => {
    const key = (f.key || "").trim();
    if (key && index.has(key)) return index.get(key)!;
    const parent = (f.showIf?.field || "").trim();
    if (parent && index.has(parent)) return index.get(parent)! + 0.001;
    return Number.POSITIVE_INFINITY;
  });
  for (let i = 0; i < fields.length; i++) {
    if (fields[i].kind !== "heading") continue;
    let min = Number.POSITIVE_INFINITY;
    for (let j = i + 1; j < fields.length; j++) {
      if (fields[j].kind === "heading") break;
      if (score[j] < min) min = score[j];
    }
    score[i] = Number.isFinite(min) ? min - 0.01 : Number.POSITIVE_INFINITY;
  }
  const next = fields
    .map((f, i) => ({ f, i, s: score[i] }))
    .sort((a, b) => (a.s === b.s ? a.i - b.i : a.s < b.s ? -1 : 1))
    .map((row) => row.f);
  return next.every((f, i) => f === fields[i]) ? fields : next;
}

/** Склоняемый тег стороны. В шаблоне пишется форма «справа», в протоколе слева подставляется пара. */
export const SIDE_FORMS: { token: string; r: string; l: string; group: string }[] = [
  { token: "{правая}", r: "правая", l: "левая", group: "жен." },
  { token: "{правой}", r: "правой", l: "левой", group: "жен." },
  { token: "{правую}", r: "правую", l: "левую", group: "жен." },
  { token: "{правый}", r: "правый", l: "левый", group: "муж." },
  { token: "{правого}", r: "правого", l: "левого", group: "муж." },
  { token: "{правому}", r: "правому", l: "левому", group: "муж." },
  { token: "{правым}", r: "правым", l: "левым", group: "муж." },
  { token: "{правом}", r: "правом", l: "левом", group: "муж." },
  { token: "{правое}", r: "правое", l: "левое", group: "ср." },
  { token: "{справа}", r: "справа", l: "слева", group: "где" },
];

export function sideView(
  inst: { fields?: Record<string, string>; omit?: string[]; bySide?: StudyInstance["bySide"] },
  side: StudySide,
): { fields: Record<string, string>; omit: string[] } {
  const pack = inst.bySide?.[side];
  if (pack) return { fields: { ...(pack.fields || {}) }, omit: [...(pack.omit || [])] };
  if (side === "r") return { fields: { ...(inst.fields || {}) }, omit: [...(inst.omit || [])] };
  return { fields: {}, omit: [] };
}

function pairForSide(key: string, words?: Record<string, { r: string; l: string }>) {
  const custom = words?.[key];
  const r = (custom?.r || "").trim();
  const l = (custom?.l || "").trim();
  if (r || l) return { r, l };
  const legacy = SIDE_FORMS.find((f) => f.token === `{${key}}`);
  if (legacy) return { r: legacy.r, l: legacy.l };
  if (key === "side" || /^side_\d+$/.test(key)) return { r: "справа", l: "слева" };
  return null;
}

function applySideWords(text: string, side: StudySide, words?: Record<string, { r: string; l: string }>): string {
  const re = /\{(side(?:_\d+)?|правая|правой|правую|правый|правого|правому|правым|правом|правое|справа)\}/g;
  return text.replace(re, (raw, key: string) => {
    const pair = pairForSide(key, words);
    if (!pair) return raw;
    return side === "r" ? pair.r : pair.l;
  });
}

function sideHasValues(fields?: Record<string, string>) {
  return Object.values(fields || {}).some((v) => String(v || "").trim());
}

export function fillStudyTemplate(
  def: StudyDef,
  instance: {
    date: string;
    fields: Record<string, string>;
    omit?: string[];
    extras?: { name?: string; value?: string }[];
    bySide?: StudyInstance["bySide"];
  },
  previous?: StudyInstance,
  who?: RefWho | null,
  history?: FieldHistory,
  hideSides?: StudySide[],
) {
  if (!def.lateral) return hoistFieldNotes(fillStudyBody(def, instance, previous, who, history));
  const hidden = new Set(hideSides || []);
  const parts = (["r", "l"] as const)
    .filter((side) => !hidden.has(side))
    .map((side) => {
      const cur = sideView(instance, side);
      const fields = seedDefaultValues(def, cur.fields);
      if (!sideHasValues(fields)) return "";
      const prev = previous
        ? {
            ...previous,
            fields: seedDefaultValues(def, sideView(previous, side).fields),
            omit: sideView(previous, side).omit,
          }
        : undefined;
      const text = fillStudyBody(def, { ...instance, fields, omit: cur.omit }, prev, who);
      return applySideWords(text, side, def.sideWords).trim();
    })
    .filter(Boolean);
  return hoistFieldNotes(joinLateralTexts(parts));
}

/** Общее начало (название, дата) один раз, дальше текст справа и слева отдельно. */
function joinLateralTexts(parts: string[]): string {
  if (parts.length < 2) return parts.join("\n");
  const right = parts[0];
  const left = parts[1];
  if (right === left) return right;
  let i = 0;
  const n = Math.min(right.length, left.length);
  while (i < n && right[i] === left[i]) i += 1;
  let end = i;
  while (end > 0 && !/[\s:.;,\n)]/.test(right[end - 1])) end -= 1;
  const boundary = Math.max(right.lastIndexOf(":", end), right.lastIndexOf("\n", end), right.lastIndexOf(".", end));
  if (boundary < 0) return parts.join("\n");
  const title = right.slice(0, boundary + 1).trim();
  const rBody = right.slice(boundary + 1).trim();
  const lBody = left.slice(boundary + 1).trim();
  if (title.length < 4 || !rBody || !lBody) return parts.join("\n");
  return [title, rBody, lBody].join("\n");
}

function fillStudyBody(
  def: StudyDef,
  instance: { date: string; fields: Record<string, string>; omit?: string[]; extras?: { name?: string; value?: string }[] },
  previous?: StudyInstance,
  who?: RefWho | null,
  history?: FieldHistory,
) {
  const seeded = applyConditionalDefaults(def, instance.fields);
  const fields = applyComputed(def, seeded);
  const prevFields = previous ? applyComputed(def, previous.fields) : undefined;
  const prevDate = previous?.date;
  const date = composeStudyDate(instance.date, previous?.date, def.dateFormat);
  const omit = new Set(instance.omit || []);
  const visible = def.fields.filter((f) => !omit.has(f.key));

  if (def.key === "custom_lab") {
    const named = (fields.title || "").trim();
    const body = (fields.body || "").trim();
    const title = named || def.label || "Свой анализ";
    if (!named && !body && !extraTail(instance.extras)) return "";
    const core = body ? `${title} от ${date}: ${body}` : named ? `${title} от ${date}` : "";
    return withStudyExtras(core, instance.extras, `${title} от ${date}`);
  }

  if (def.category === "questionnaire") {
    const scales = liveScales();
    const one = scaleFromStudyKey(def.key, scales);
    const targets = one
      ? [one]
      : scales.filter((s) => def.fields.some((f) => f.key === s.totalKey));
    const bits: string[] = [];
    for (const scale of targets.length ? targets : []) {
      const v = (fields[scale.totalKey] || "").trim();
      if (!v) continue;
      const p = prevFields ? (prevFields[scale.totalKey] || "").trim() : "";
      const shown = interpretScore(scale.totalKey, v, scale);
      const domains = domainLine(fields, scale);
      const prevShown = p && p !== v ? interpretScore(scale.totalKey, p, scale) : "";
      const prevBit = prevShown ? withPrev(shown, prevShown, prevDate) : shown;
      let line = `${scale.title} ${prevBit}`;
      if (domains) line = `${line}; ${domains}`;
      bits.push(line);
    }
    if (!bits.length) {
      for (const f of def.fields) {
        const v = (fields[f.key] || "").trim();
        if (!v) continue;
        const p = prevFields ? (prevFields[f.key] || "").trim() : "";
        const shown = interpretScore(f.key, v);
        bits.push(p && p !== v ? `${f.label} ${withPrev(shown, interpretScore(f.key, p), prevDate)}` : `${f.label} ${shown}`);
      }
    }
    if (!bits.length) return "";
    const prefix = one ? one.title : "Анкеты";
    if (!extraTail(instance.extras)) return `${prefix} от ${date}: ${bits.join("; ")}.`;
    return withStudyExtras(`${prefix} от ${date}: ${bits.join("; ")}.`, instance.extras);
  }

  if ((def.sparse || def.category === "lab") && !useLabTemplate(def)) {
    const bits: string[] = [];
    for (const f of visible) {
      if (f.kind === "heading") continue;
      if (!fieldShown(f, fields)) continue;
      const v = (fields[f.key] || "").trim();
      if (!v && !history?.[f.key]?.length) continue;
      const p = prevFields ? (prevFields[f.key] || "").trim() : "";
      const unit = f.unit ? ` ${f.unit}` : "";
      const cur = `${v}${unit}`.trim();
      const prev = p ? `${p}${unit}`.trim() : "";
      const series = history != null;
      const bad = !!v && fieldAbnormal(v, f.normal, f, fields, who);
      const core = seriesValue(series ? v : cur, series ? p : prev, prevDate, bad, history?.[f.key], series);
      const shown = series ? `${core}${unit}`.trim() : core;
      const text = fieldShownText(f, shown);
      const label = f.showHeading === false ? "" : f.label;
      bits.push(withFieldNote(`${label} ${text}`.trim(), f.note));
    }
    if (!bits.length) return withStudyExtras("", instance.extras, `${def.label} от ${date}`);
    return withStudyExtras(`${def.label} от ${date}: ${bits.join(", ")}.`, instance.extras);
  }

  let text = def.template.replaceAll("{date}", date);
  for (const f of def.fields) {
    const named = `{+${f.key}}`;
    if (!text.includes(named)) continue;
    text = text.split(named).join(withFieldNote(namedFieldText(f, fields, prevFields, omit, prevDate, who, history), f.note));
  }
  for (const f of def.fields) {
    const hidden = !fieldShown(f, fields);
    const v = omit.has(f.key) || hidden ? "" : (fields[f.key] || "").trim();
    const p = prevFields ? (prevFields[f.key] || "").trim() : "";
    const series = history != null;
    const bad = !!v && fieldAbnormal(v, f.normal, f, fields, who);
    const valueBit = seriesValue(v, p, prevDate, bad, history?.[f.key], series);
    const replacement =
      f.kind === "heading" || omit.has(f.key) || hidden || (!v && f.computed && !history?.[f.key]?.length)
        ? ""
        : fieldShownText(f, valueBit);
    text = text.replaceAll(`{${f.key}}`, withFieldNote(replacement, f.note));
  }
  for (const tag of ["name", "summary", "lines", "abnormal"]) {
    if (!text.includes(`{${tag}}`)) continue;
    const value = studyAutoTag(tag, def, fields, prevFields, omit, prevDate, who, history);
    if (value == null) continue;
    text = text.replaceAll(`{${tag}}`, value);
  }
  for (const f of def.fields) {
    if (!f.showIf?.field || !fieldShown(f, fields) || omit.has(f.key)) continue;
    if (def.template.includes(`{${f.key}}`) || def.template.includes(`{+${f.key}}`)) continue;
    const phrase = (fields[f.key] || "").trim();
    if (phrase) text = `${text} ${withFieldNote(phrase, f.note)}`;
  }
  return withStudyExtras(
    text
    .replace(/,\s*,/g, ",")
    .replace(/:\s*,/g, ": ")
    .replace(/\s*\(\s*%?\s*\)/g, "")
    .replace(/\s*\(—%?\)/g, "")
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/^\s*[-*] \s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s+\./g, ".")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .join("\n")
    .trim(),
    instance.extras,
  );
}

/** `{+key}` → «название - значение». Hidden, omitted or empty field disappears with its name. */
function namedFieldText(
  f: StudyField,
  fields: Record<string, string>,
  prevFields: Record<string, string> | undefined,
  omit: Set<string>,
  prevDate?: string,
  who?: RefWho | null,
  history?: FieldHistory,
): string {
  if (f.kind === "heading" || omit.has(f.key) || !fieldShown(f, fields)) return "";
  const v = (fields[f.key] || "").trim();
  if (!v && !history?.[f.key]?.length) return "";
  const p = prevFields ? (prevFields[f.key] || "").trim() : "";
  const unit = f.unit ? ` ${f.unit}` : "";
  const bad = !!v && fieldAbnormal(v, f.normal, f, fields, who);
  const series = history != null;
  const core = seriesValue(series ? v : `${v}${unit}`.trim(), series ? p : p ? `${p}${unit}`.trim() : "", prevDate, bad, history?.[f.key], series);
  const shown = series ? `${core}${unit}`.trim() : core;
  if (f.before || f.after || f.phrase) return fieldShownText(f, shown);
  if (f.showHeading === false) return shown;
  return `${(f.label || f.key).trim()} - ${shown}`.trim();
}

function pointFields(def: StudyDef, inst: StudyInstance): Record<string, string> {
  return applyComputed(def, applyConditionalDefaults(def, inst.fields || {}));
}

function dateRank(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  if (!m) return 0;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

/** Текст исследования в протоколе. Анализы с несколькими датами — одна строка, старые значения в скобках по дате. */
export function studyProtocolText(
  def: StudyDef,
  entry: { instances: StudyInstance[]; previous?: StudyInstance; hiddenSides?: StudySide[] },
  who?: RefWho | null,
  join = " ",
): string {
  const instances = entry.instances || [];
  if (!instances.length) return "";
  if (def.category !== "questionnaire" && !def.lateral && instances.length > 1) {
    return fillDatedSeries(def, instances, entry.previous, who);
  }
  return instances
    .map((inst, idx) => fillStudyTemplate(def, inst, idx === 0 ? entry.previous : instances[idx - 1], who, undefined, entry.hiddenSides))
    .filter(Boolean)
    .join(join);
}

/** Фраза шаблона до «от {date}», иначе короткое название. */
export function studyTitleFromTemplate(def: StudyDef): string {
  const t = (def.template || "").trim();
  const m = t.match(/^([\s\S]+?)\s+от\s+\{date\}/i);
  const title = (m?.[1] || "").replace(/\s+/g, " ").trim();
  return title || def.label;
}

function splitProtocolHead(text: string): { date: string; body: string } | null {
  const m = text.match(/^[\s\S]+?\sот\s(\d{2}\.\d{2}\.\d{4}(?:\s*\([^)]*\))?)\s*:\s*([\s\S]*)$/);
  if (!m) return null;
  return { date: m[1].trim(), body: m[2].trim() };
}

/** Несколько исследований одной вставки: общая шапка и дальше только тексты. */
export function bundleProtocolText(rows: { def: StudyDef; text: string }[]): string {
  const kept = rows.filter((r) => r.def);
  if (!kept.length) return "";
  const titles = kept.map((r) => studyTitleFromTemplate(r.def));
  const parsed = kept.map((r) => {
    const text = (r.text || "").trim();
    return { text, head: text ? splitProtocolHead(text) : null };
  });
  const dates = parsed.map((p) => p.head?.date || "");
  const lead = dates.map((d) => d.replace(/\s*\(.*$/, "").trim());
  const dated = lead.filter(Boolean);
  const same = dated.length > 0 && dated.every((d) => d === dated[0]);
  const header = same
    ? `${titles.join(", ")} от ${dated[0]}`
    : dated.length
      ? kept.map((_, i) => (dates[i] ? `${titles[i]} от ${dates[i]}` : titles[i])).join(", ")
      : titles.join(", ");
  const bodies = parsed
    .map((p) => (p.head ? p.head.body : p.text).trim())
    .filter(Boolean);
  if (!bodies.length) return header;
  const sep = bodies.some((b) => b.includes("\n")) ? "\n" : " ";
  return `${header}: ${bodies.join(sep)}`;
}

function fillDatedSeries(
  def: StudyDef,
  instances: StudyInstance[],
  previous: StudyInstance | undefined,
  who?: RefWho | null,
): string {
  const points: { date: string; inst: StudyInstance; order: number }[] = [];
  let order = 0;
  if (previous) points.push({ date: previous.date || "", inst: previous, order: order++ });
  for (const inst of instances) points.push({ date: inst.date || "", inst, order: order++ });
  if (!points.length) return "";
  points.sort((a, b) => dateRank(a.date) - dateRank(b.date) || a.order - b.order);
  const latest = points[points.length - 1];
  const history: FieldHistory = {};
  for (const p of points.slice(0, -1)) {
    const fields = pointFields(def, p.inst);
    const omit = new Set(p.inst.omit || []);
    for (const f of def.fields) {
      if (f.kind === "heading" || omit.has(f.key) || !fieldShown(f, fields)) continue;
      const value = (fields[f.key] || "").trim();
      if (!value) continue;
      (history[f.key] ||= []).push({ date: p.date, value });
    }
  }
  return fillStudyTemplate(def, latest.inst, undefined, who, history);
}
