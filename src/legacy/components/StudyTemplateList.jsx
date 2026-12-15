import AutoResizeTextarea from './AutoResizeTextarea'
import { autoFieldLine } from '../lib/studyLine'
import {
  AUTO_TAGS, KIND_OPTIONS, REF_OPS, EditableOpt, fieldBrief, fieldKeyOf, splitOptions,
  sidesOf, tagTip, tagsInTemplate, slugifyFieldKey, presetByKey,
} from './studyEditorLib'

export function StudyTemplateList(props) {
  const {
    builtinKeys, duplicate, hidden, archived, listTab, openEdit, remove, restore, restoreArchived,
    purgeArchived, purgeHidden, setListTab, studies, vitae,
  } = props
  return (
    <>
      <div className="drug-db-list">
        {!vitae && (
        <div className="settings-tabs study-list-tabs" role="tablist" aria-label="Шаблоны исследований">
          {[
            ['all', 'Все'],
            ['instrumental', 'Инструментальные'],
            ['lab', 'Лабораторные'],
          ].map(([id, label]) => {
            const n = studies.filter((s) => {
              if (s.category === 'questionnaire') return id === 'all'
              if (id === 'lab') return s.category === 'lab'
              if (id === 'instrumental') return s.category !== 'lab'
              return true
            }).length
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={listTab === id}
                className={listTab === id ? 'active' : ''}
                onClick={() => setListTab(id)}
              >
                {label}
                <span className="study-list-count">{n}</span>
              </button>
            )
          })}
        </div>
        )}
        {studies
          .filter((s) => {
            if (vitae) return true
            if (s.category === 'questionnaire') return listTab === 'all'
            if (listTab === 'lab') return s.category === 'lab'
            if (listTab === 'instrumental') return s.category !== 'lab'
            return true
          })
          .sort((a, b) => String(a.label || '').localeCompare(String(b.label || ''), 'ru'))
          .map((s) => {
            const fields = s.fields || []
            const bits = []
            const headings = fields.filter((f) => f.kind === 'heading').length
            const dataFields = fields.length - headings
            if (fields.some((f) => f.kind === 'select' || f.kind === 'multi')) bits.push('выбор')
            if (fields.some((f) => f.computed || f.formula)) bits.push('формулы')
            if (fields.some((f) => f.refOp)) bits.push('референс')
            if (headings) bits.push(`заголовки ${headings}`)
            return (
              <div key={s.key} className="drug-db-card">
                <div className="drug-db-card-top">
                  <strong className="drug-db-card-name" onClick={() => openEdit(s)} title="Нажми, чтобы редактировать">
                    {s.label}
                  </strong>
                  <span className="drug-db-group">{vitae ? (s.isDefault ? 'по умолчанию' : 'шаблон') : s.category === 'lab' ? 'лабораторное' : s.category === 'questionnaire' ? 'анкета' : 'инструментальное'}</span>
                  <button type="button" className="btn-secondary btn-small" onClick={() => duplicate(s)}>копия</button>
                  <button type="button" className="remove-btn" onClick={() => remove(s)} title={builtinKeys.has(s.key) ? 'Скрыть предустановленное' : 'Удалить'}>×</button>
                </div>
                <div className="drug-db-line">{typeof s.template === 'string' ? s.template : ''}</div>
                {fields.length > 0 && (
                  <div className="drug-db-line">
                    Полей: {dataFields}
                    {bits.length ? ` · ${bits.join(' · ')}` : ''}
                  </div>
                )}
              </div>
            )
          })}
      </div>

      {!vitae && (hidden.length > 0 || (archived || []).length > 0) && (
        <div className="drug-db-list">
          <h4>Архив ({hidden.length + (archived || []).length})</h4>
          {hidden.map((key) => (
            <div key={`h-${key}`} className="drug-db-card">
              <div className="drug-db-card-top">
                <strong>{presetByKey(key)?.label || key}</strong>
                <span className="drug-db-group">предустановленное</span>
                <button type="button" className="btn-secondary btn-small" onClick={() => restore(key)}>
                  Вернуть
                </button>
                <button type="button" className="remove-btn" title="Удалить окончательно" onClick={() => purgeHidden(key)}>
                  ×
                </button>
              </div>
            </div>
          ))}
          {(archived || []).map((s) => (
            <div key={`a-${s.key}`} className="drug-db-card">
              <div className="drug-db-card-top">
                <strong>{s.label || s.key}</strong>
                <span className="drug-db-group">удалённое</span>
                <button type="button" className="btn-secondary btn-small" onClick={() => restoreArchived(s.key)}>
                  Вернуть
                </button>
                <button type="button" className="remove-btn" title="Удалить окончательно" onClick={() => purgeArchived(s.key)}>
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
