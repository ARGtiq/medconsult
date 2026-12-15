import { useState } from 'react'
import { store } from '../lib/store'
import { BUILTIN_STUDIES } from '../data/studyProtocols'
import { STUDIES, SIDE_FORMS, orderFieldsLikeTemplate } from '../../medconsult/data/studies'

export { orderFieldsLikeTemplate }
import { autoFieldLine, replaceWholeLine, syncFieldLine } from '../lib/studyLine'

export const KIND_OPTIONS = [
  { value: 'text', label: 'текст' },
  { value: 'number', label: 'число' },
  { value: 'select', label: 'один из' },
  { value: 'multi', label: 'несколько' },
  { value: 'groups', label: 'исключающие' },
  { value: 'formula', label: 'формула' },
  { value: 'heading', label: 'заголовок' },
]

export const AUTO_TAGS = [
  { token: '{date}', hint: 'дата в выбранном формате' },
  { token: '{name}', hint: 'название исследования' },
  { token: '{summary}', hint: 'все заполненные пункты в одну строку' },
  { token: '{lines}', hint: 'каждый пункт с новой строки: название - значение' },
  { token: '{abnormal}', hint: 'только пункты вне нормы' },
]

export const REF_OPS = [
  { value: '', label: '—' },
  { value: 'lt', label: '<' },
  { value: 'lte', label: '≤' },
  { value: 'gt', label: '>' },
  { value: 'gte', label: '≥' },
  { value: 'range', label: 'диапазон' },
  { value: 'eq', label: '=' },
]

export function blankField() {
  return {
    key: '',
    label: '',
    unit: '',
    normal: '',
    defaultValue: '',
    kind: 'text',
    options: [],
    optionGroups: [],
    groupDrafts: [],
    showIf: null,
    optionDraft: '',
    formula: '',
    computed: false,
    refOp: '',
    refMin: '',
    refMax: '',
    refOf: '',
    refOfMode: 'percent',
    refBy: [],
    refBands: [],
    before: '',
    after: '',
  }
}

export function blankForm() {
  return {
    key: null,
    label: '',
    category: 'instrumental',
    template: '',
    fields: [blankField()],
    referenceNotes: '',
    dateFormat: 'ДД.ММ.ГГГГ',
    templateEdited: false,
    lateral: false,
    presets: [],
    sideWords: {},
    group: '',
  }
}

export function retargetToken(text, oldKey, newKey) {
  if (!oldKey || !newKey || oldKey === newKey) return text || ''
  return String(text || '').split(`{+${oldKey}}`).join(`{+${newKey}}`).split(`{${oldKey}}`).join(`{${newKey}}`)
}

/** New fields in «с названием» get `{+key}` so a hidden line takes the label with it. Untouched «Name - {tag}» lines still follow renames. */
export function adoptFieldLine(template, oldLabel, oldKey, nextField, nextKey, named, wasHeading) {
  let text = template || ''
  if (nextField?.kind === 'heading') {
    const lines = [
      autoFieldLine(oldLabel, oldKey),
      autoFieldLine(oldLabel, nextKey),
      autoFieldLine(nextField.label, nextKey),
      oldKey ? `{+${oldKey}}` : '',
      nextKey && nextKey !== oldKey ? `{+${nextKey}}` : '',
    ]
    for (const line of lines) {
      if (!line) continue
      const dropped = replaceWholeLine(text, line, '')
      if (dropped != null) text = dropped
    }
    return text
  }
  const synced = syncFieldLine(text, oldLabel, oldKey, nextField.label, nextKey)
  if (!named) {
    text = synced
    if (wasHeading) {
      const line = autoFieldLine(nextField.label, nextKey)
      if (line && nextKey && !text.includes(`{${nextKey}}`)) {
        const trimmed = text.replace(/\s+$/, '')
        text = trimmed ? `${trimmed}\n${line}` : line
      }
    }
    return text
  }
  const auto = autoFieldLine(nextField.label, nextKey)
  const oldAutos = [autoFieldLine(oldLabel, oldKey), autoFieldLine(oldLabel, nextKey)].filter(Boolean)
  const hadExact = oldAutos.some((line) => text.split('\n').some((l) => l.trim() === line))
  if (
    auto &&
    nextKey &&
    !hadExact &&
    synced.split('\n').some((l) => l.trim() === auto) &&
    !text.split('\n').some((l) => l.trim() === auto)
  ) {
    text = synced
      .split('\n')
      .map((l) => (l.trim() === auto ? `{+${nextKey}}` : l))
      .join('\n')
  } else {
    text = synced
  }
  if (wasHeading && nextKey && String(nextField.label || '').trim() && !text.includes(`{${nextKey}}`) && !text.includes(`{+${nextKey}}`)) {
    const trimmed = text.replace(/\s+$/, '')
    text = trimmed ? `${trimmed}\n{+${nextKey}}` : `{+${nextKey}}`
  }
  return text
}

export function slugifyKey(label) {
  return (label || '').trim().toLowerCase().replace(/[^a-zа-я0-9]+/gi, '_') || `study_${Date.now()}`
}

export function cyrSlug(label) {
  return (label || '')
    .trim()
    .replace(/ё/g, 'е')
    .replace(/Ё/g, 'е')
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
}

export const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}

export function translitKey(label) {
  let out = ''
  for (const ch of (label || '').trim().toLowerCase()) {
    if (TRANSLIT[ch] != null) out += TRANSLIT[ch]
    else if (/[a-z0-9]/.test(ch)) out += ch
    else out += '_'
  }
  return out.replace(/_+/g, '_').replace(/^_+|_+$/g, '')
}

export function slugifyFieldKey(label) {
  return translitKey(label)
}

export function parseNum(v) {
  if (v === '' || v == null) return null
  const n = parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function editorKind(f) {
  if (f.kind === 'heading') return 'heading'
  if (f.kind === 'groups') return 'groups'
  if (f.computed || (f.formula && String(f.formula).trim())) return 'formula'
  if (f.kind === 'select' || f.kind === 'multi' || f.kind === 'number' || f.kind === 'text') return f.kind
  if (Array.isArray(f.options) && f.options.length) return 'select'
  if (f.unit) return 'number'
  return 'text'
}

export function toEditorField(f) {
  if (!f || typeof f !== 'object') return blankField()
  return {
    key: f.key || '',
    label: f.label || '',
    unit: f.unit || '',
    normal: f.normal || '',
    defaultValue: f.defaultValue || '',
    kind: editorKind(f),
    options: Array.isArray(f.options) ? [...f.options] : [],
    optionGroups: Array.isArray(f.optionGroups) ? f.optionGroups.map((g) => [...g]) : [],
    groupDrafts: [],
    showIf: f.showIf?.field
      ? {
          field: f.showIf.field,
          values: [...(f.showIf.values || [])],
          op: f.showIf.op || '',
          num: f.showIf.num ?? '',
          numMax: f.showIf.numMax ?? '',
        }
      : null,
    optionDraft: '',
    formula: f.formula || '',
    computed: !!f.computed,
    refOp: f.refOp || '',
    refMin: f.refMin ?? '',
    refMax: f.refMax ?? '',
    refOf: f.refOf || '',
    refOfMode: f.refOfMode || 'percent',
    refBy: Array.isArray(f.refBy) ? f.refBy.filter((x) => x === 'sex' || x === 'age') : [],
    refBands: Array.isArray(f.refBands)
      ? f.refBands.map((b) => ({
          sex: b.sex === 'm' || b.sex === 'f' ? b.sex : '',
          ageMin: b.ageMin ?? '',
          ageMax: b.ageMax ?? '',
          refOp: b.refOp || '',
          refMin: b.refMin ?? '',
          refMax: b.refMax ?? '',
          normal: b.normal || '',
        }))
      : [],
    before: sidesOf(f).before,
    after: sidesOf(f).after,
    note: f.note ? String(f.note) : undefined,
    showHeading: f.showHeading === false ? false : undefined,
  }
}

export function overlaySeedFields(study) {
  const seed = STUDIES.find((s) => s.key === study.key)
  if (!seed) return study
  const byKey = new Map((study.fields || []).map((f) => [f.key, f]))
  for (const s of seed.fields) {
    const cur = byKey.get(s.key)
    if (!cur) byKey.set(s.key, { ...s })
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
      })
    }
  }
  return { ...study, fields: [...byKey.values()] }
}

export function autoNormal(out) {
  if ((out.normal || '').trim()) return out.normal
  if (!out.refOp) return ''
  const pct = out.refOf && out.refOfMode !== 'value'
  const suffix = pct ? '%' : ''
  if (out.refOp === 'range' && out.refMin != null && out.refMax != null) {
    return `${out.refMin}–${out.refMax}${suffix}`
  }
  const op = { lt: '<', lte: '≤', gt: '>', gte: '≥', eq: '=' }
  const n = out.refOp === 'gt' || out.refOp === 'gte' || out.refOp === 'eq' ? out.refMin : out.refMax
  if (n == null) return ''
  return `${op[out.refOp] || ''}${n}${suffix}`
}

export function serializeField(f) {
  const key = (f.key || slugifyFieldKey(f.label)).trim()
  const label = (f.label || '').trim()
  if (!key || !label) return null
  if ((f.kind || 'text') === 'heading') return { key, label, kind: 'heading' }
  const out = { key, label }
  const unit = (f.unit || '').trim()
  if (unit) out.unit = unit
  const kind = f.kind || 'text'
  const formula = (f.formula || '').trim()
  const groups = (Array.isArray(f.optionGroups) ? f.optionGroups : [])
    .map((g) => (Array.isArray(g) ? g : []).map((s) => String(s).trim()).filter(Boolean))
    .filter((g) => g.length)
  const opts = (Array.isArray(f.options) ? f.options : []).map((s) => String(s).trim()).filter(Boolean)
  if (kind === 'formula' || formula) {
    out.kind = 'formula'
    out.computed = true
    if (formula) out.formula = formula
  } else if (kind === 'groups' || groups.length) {
    out.kind = 'groups'
    if (groups.length) out.optionGroups = groups
  } else if (kind === 'select' || kind === 'multi' || opts.length) {
    out.kind = kind === 'multi' ? 'multi' : 'select'
    if (opts.length) out.options = opts
  } else if (kind === 'number' || kind === 'text') {
    out.kind = kind
  }
  if (f.refOp) {
    out.refOp = f.refOp
    const min = parseNum(f.refMin)
    const max = parseNum(f.refMax)
    if (min != null) out.refMin = min
    if (max != null) out.refMax = max
    const of = (f.refOf || '').trim()
    if (of) {
      out.refOf = of
      out.refOfMode = f.refOfMode === 'value' ? 'value' : 'percent'
    }
  }
  const normal = autoNormal({ ...out, normal: (f.normal || '').trim() })
  if (normal) out.normal = normal
  const preset = (f.defaultValue || '').trim()
  if (preset) out.defaultValue = preset
  if (f.showHeading === false) out.showHeading = false
  const before = (f.before || '').trim()
  const after = (f.after || '').trim()
  if (before) out.before = before
  if (after) out.after = after
  const note = (f.note || '').trim()
  if (note) out.note = note
  const phrase = before || after
    ? [before, '{value}', after].filter(Boolean).join(' ')
    : (f.phrase || '').trim()
  if (phrase) out.phrase = phrase
  const axes = (Array.isArray(f.refBy) ? f.refBy : []).filter((x) => x === 'sex' || x === 'age')
  if (axes.length && Array.isArray(f.refBands)) {
    const bands = f.refBands
      .map((b) => {
        const band = {}
        if (axes.includes('sex') && (b.sex === 'm' || b.sex === 'f')) band.sex = b.sex
        if (axes.includes('age')) {
          const from = parseNum(b.ageMin)
          const to = parseNum(b.ageMax)
          if (from != null) band.ageMin = from
          if (to != null) band.ageMax = to
        }
        if (b.refOp) {
          band.refOp = b.refOp
          const min = parseNum(b.refMin)
          const max = parseNum(b.refMax)
          if (min != null) band.refMin = min
          if (max != null) band.refMax = max
        }
        const note = String(b.normal || '').trim()
        if (note) band.normal = note
        return band.sex || band.ageMin != null || band.ageMax != null || band.refOp || band.normal ? band : null
      })
      .filter(Boolean)
    if (bands.length) {
      out.refBy = axes
      out.refBands = bands
    }
  }
  if (f.showIf?.field) {
    const values = (f.showIf.values || []).map((s) => String(s).trim()).filter(Boolean)
    const op = f.showIf.op || ''
    const num = parseNum(f.showIf.num)
    const numMax = parseNum(f.showIf.numMax)
    const hasOp = op && num != null && (op !== 'range' || numMax != null)
    if (values.length || hasOp) {
      out.showIf = { field: String(f.showIf.field).trim(), values }
      if (hasOp) {
        out.showIf.op = op
        out.showIf.num = num
        if (op === 'range') out.showIf.numMax = numMax
      }
    }
  }
  return out
}

export function EditableOpt({ text, onRename, onRemove }) {
  const [edit, setEdit] = useState(false)
  const [draft, setDraft] = useState(text)
  if (edit) {
    return (
      <input
        autoFocus
        className="study-field-opt-input"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            const next = draft.trim()
            if (next && next !== text) onRename(next)
            setEdit(false)
          }
          if (e.key === 'Escape') {
            setDraft(text)
            setEdit(false)
          }
        }}
        onBlur={() => {
          const next = draft.trim()
          if (next && next !== text) onRename(next)
          setEdit(false)
        }}
      />
    )
  }
  return (
    <span className="study-field-opt study-field-opt-edit">
      <button type="button" className="study-field-opt-label" onClick={() => { setDraft(text); setEdit(true) }} title="Нажми, чтобы править">
        {text}
      </button>
      <button type="button" className="study-field-opt-x" onClick={onRemove} title="Убрать">×</button>
    </span>
  )
}

export function describeShow(rule) {
  if (!rule?.field) return ''
  const bits = []
  if (rule.values?.length) bits.push(rule.values.join(' / '))
  const op = { lt: '<', lte: '≤', gt: '>', gte: '≥', eq: '=', range: 'от' }
  if (rule.op && rule.num !== '' && rule.num != null) {
    bits.push(rule.op === 'range' ? `${rule.num}–${rule.numMax}` : `${op[rule.op] || ''}${rule.num}`)
  }
  return bits.join(' или ')
}

export function fieldBrief(f) {
  if (f.kind === 'heading') return 'заголовок блока'
  const kind = KIND_OPTIONS.find((k) => k.value === (f.kind || 'text'))?.label || 'текст'
  const bits = [kind]
  if ((f.unit || '').trim()) bits.push(String(f.unit).trim())
  const key = (f.key || '').trim()
  if (key) bits.push(`{${key}}`)
  if (f.showIf?.field) {
    const rule = describeShow(f.showIf)
    bits.push(rule ? `если ${rule}` : `если ${f.showIf.field}`)
  }
  if ((f.refBy || []).includes('sex')) bits.push('пол')
  if ((f.refBy || []).includes('age')) bits.push('возраст')
  const normal = String(f.normal || '').trim()
  if (normal) bits.push(normal.length > 48 ? `${normal.slice(0, 48)}…` : normal)
  return bits.join(' · ')
}

export function splitOptions(raw) {
  return String(raw || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function fieldKeyOf(f) {
  return (f.key || slugifyFieldKey(f.label)).trim()
}

export function guessKey(fields, selfIdx, tests, fallback) {
  for (let i = 0; i < fields.length; i++) {
    if (i === selfIdx) continue
    const f = fields[i]
    const blob = `${fieldKeyOf(f)} ${f.label || ''}`.toLowerCase()
    if (tests.some((re) => re.test(blob))) return fieldKeyOf(f) || fallback
  }
  return fallback
}

export const PRESET_STUDIES = BUILTIN_STUDIES

export function presetByKey(key) {
  return PRESET_STUDIES.find((s) => s.key === key) || STUDIES.find((s) => s.key === key) || null
}

export function listedStudies() {
  const live = store.getAllStudies() || []
  const hidden = new Set([...(store.getHiddenStudies() || []), ...(store.getPurgedStudies?.() || [])])
  const keys = new Set(live.map((s) => s.key))
  const extra = STUDIES.filter(
    (s) => s.category !== 'questionnaire' && s.key !== 'questionnaires' && !keys.has(s.key) && !hidden.has(s.key),
  )
  return [...live, ...extra].map((s) => {
    const fields = orderFieldsLikeTemplate(s.fields || [], s.template || '')
    return fields === s.fields ? s : { ...s, fields }
  })
}

export function splitTemplate(template) {
  const re = /\{[+]?([\p{L}\p{N}_]+)\}/gu
  const parts = []
  let last = 0
  let m
  while ((m = re.exec(template))) {
    if (m.index > last) parts.push({ type: 'text', text: template.slice(last, m.index), start: last })
    parts.push({ type: 'tag', raw: m[0], key: m[1], start: m.index })
    last = m.index + m[0].length
  }
  if (last < template.length || !parts.length) parts.push({ type: 'text', text: template.slice(last), start: last })
  return explodeLegacySides(parts)
}

const LEGACY_SIDE = new Map(SIDE_FORMS.map((f) => [f.token.slice(1, -1), f]))

export function isSideTokenKey(key) {
  return key === 'side' || /^side_\d+$/.test(key || '') || LEGACY_SIDE.has(key)
}

export function sideTokenLabel(key, words) {
  const custom = words?.[key]
  const written = String(custom?.r || '').trim()
  if (written) return written
  const legacy = LEGACY_SIDE.get(key)
  if (legacy) return legacy.r
  if (key === 'side' || /^side_\d+$/.test(key || '')) return 'справа'
  return ''
}

export function nextSideKey(template, words, fields) {
  const used = new Set(Object.keys(words || {}))
  for (const f of fields || []) {
    const k = String(f?.key || '').trim()
    if (k) used.add(k)
  }
  const re = /\{(side(?:_\d+)?)\}/g
  let m
  while ((m = re.exec(template || ''))) used.add(m[1])
  if (!used.has('side')) return 'side'
  let n = 2
  while (used.has(`side_${n}`)) n += 1
  return `side_${n}`
}

export function normalizeSideWords(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw)) {
    if (!k || !v || typeof v !== 'object') continue
    const r = String(v.r || '').trim()
    const l = String(v.l || '').trim()
    if (r || l) out[k] = { r, l }
  }
  return out
}

export function topTemplateTags(template, fields) {
  const re = /\{[+]?([\p{L}\p{N}_]+)\}/gu
  const byKey = new Map((fields || []).map((f) => [fieldKeyOf(f), f]))
  const out = []
  let m
  while ((m = re.exec(template || ''))) {
    const f = byKey.get(m[1])
    if (!f || f.kind === 'heading' || f.showIf?.field) continue
    if (!out.includes(m[1])) out.push(m[1])
  }
  return out
}

function explodeLegacySides(parts) {
  const keys = SIDE_FORMS.map((f) => f.token.slice(1, -1)).join('|')
  const re = new RegExp(`\\{(${keys})\\}`, 'g')
  const out = []
  for (const p of parts) {
    if (p.type !== 'text' || !p.text || !p.text.includes('{')) {
      out.push(p)
      continue
    }
    let last = 0
    let m
    let any = false
    while ((m = re.exec(p.text))) {
      any = true
      if (m.index > last) out.push({ type: 'text', text: p.text.slice(last, m.index), start: (p.start || 0) + last })
      out.push({ type: 'tag', raw: m[0], key: m[1], start: (p.start || 0) + m.index })
      last = m.index + m[0].length
    }
    re.lastIndex = 0
    if (!any) out.push(p)
    else if (last < p.text.length) out.push({ type: 'text', text: p.text.slice(last), start: (p.start || 0) + last })
  }
  return out
}

function markPiece(n, into) {
  if (!n) return
  if (n.nodeType === 3) {
    into.push({ kind: 'text', node: n, len: (n.textContent || '').length })
    return
  }
  if (n.nodeType !== 1) return
  if (n.dataset && n.dataset.raw) {
    into.push({ kind: 'tag', node: n, len: n.dataset.raw.length })
    return
  }
  if (n.tagName === 'BR') {
    into.push({ kind: 'br', node: n, len: 1 })
    return
  }
  const block = n.tagName === 'DIV' || n.tagName === 'P'
  if (block && into.length && into[into.length - 1].kind !== 'break') into.push({ kind: 'break', node: n, len: 1 })
  n.childNodes.forEach((c) => markPiece(c, into))
}

function markPieces(root) {
  const into = []
  if (root) root.childNodes.forEach((c) => markPiece(c, into))
  return into
}

export function serializeMark(root) {
  return markPieces(root).map((p) => (p.kind === 'tag' ? p.node.dataset.raw : p.kind === 'text' ? p.node.textContent || '' : '\n')).join('')
}

export function markCaret(root) {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  if (!root || !root.contains(range.startContainer)) return null
  const pieces = markPieces(root)
  function at(node, offset) {
    let pos = 0
    for (const p of pieces) {
      if (p.kind === 'text' && p.node === node) return pos + Math.min(offset, p.len)
      if (p.node === node) return pos + (offset > 0 ? p.len : 0)
      if (p.kind === 'text' && p.node.parentNode === node) {
        const kids = [...node.childNodes]
        const i = kids.indexOf(p.node)
        if (offset <= i) return pos
      }
      pos += p.len
    }
    return pos
  }
  return { start: at(range.startContainer, range.startOffset), end: at(range.endContainer, range.endOffset) }
}

export function placeMarkCaret(root, pos) {
  if (!root) return
  const pieces = markPieces(root)
  let left = Math.max(0, pos)
  let target = null
  let offset = 0
  for (const p of pieces) {
    if (p.kind === 'text' && left <= p.len) {
      target = p.node
      offset = left
      break
    }
    if (left <= 0) break
    left -= p.len
  }
  const range = document.createRange()
  if (target) range.setStart(target, offset)
  else range.selectNodeContents(root)
  range.collapse(true)
  const sel = window.getSelection()
  if (!sel) return
  sel.removeAllRanges()
  sel.addRange(range)
}

export function sidesOf(f) {
  let before = f?.before || ''
  let after = f?.after || ''
  if (!before && !after && f?.phrase && String(f.phrase).includes('{value}')) {
    const [a, b = ''] = String(f.phrase).split('{value}')
    before = a.trim()
    after = b.trim()
  }
  return { before, after }
}

export function tagTip(f) {
  const { before, after } = sidesOf(f)
  const bits = []
  if (before) bits.push(`перед: ${before}`)
  if (after) bits.push(`после: ${after}`)
  if (!bits.length && f?.phrase) bits.push(f.phrase)
  if (f?.unit) bits.push(f.unit)
  return bits.join(' · ') || 'клик — править пункт'
}

export function tagsInTemplate(template, fields) {
  const keys = []
  const re = /\{[+]?([\p{L}\p{N}_]+)\}/gu
  let m
  while ((m = re.exec(template || ''))) {
    if (!keys.includes(m[1])) keys.push(m[1])
  }
  return keys.map((key) => (fields || []).find((x) => (x.key || '') === key) || { key, label: key, kind: 'text' })
}

