const KEY = 'medconsult_ilassistant_id'

function store() {
  if (typeof window === 'undefined') {
    const mem = globalThis.__medconsultMemLS || (globalThis.__medconsultMemLS = {})
    return {
      getItem: (k) => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v) },
      removeItem: (k) => { delete mem[k] },
    }
  }
  return window.localStorage
}

export function getIlassistantId() {
  return String(store().getItem(KEY) || '').trim()
}

export function setIlassistantId(value) {
  const id = String(value || '').trim()
  if (!id) store().removeItem(KEY)
  else store().setItem(KEY, id)
}

export function sendToIlassistant(text, question = 'Дополнительный вопрос') {
  const id = getIlassistantId()
  if (!id) return Promise.reject(new Error('Сначала укажи ID расширения ILassistant в настройках'))
  const runtime = globalThis.chrome?.runtime
  if (!runtime?.sendMessage) {
    return Promise.reject(new Error('Открой станок в Chrome, где установлено расширение ILassistant'))
  }
  const payload = {
    op: 'ILassistant.submit',
    text: String(text || ''),
    question: question || 'Дополнительный вопрос',
    profileId: '',
  }
  return new Promise((resolve, reject) => {
    try {
      runtime.sendMessage(id, payload, (response) => {
        const err = runtime.lastError
        if (err) {
          const msg = String(err.message || '')
          if (/port closed/i.test(msg)) {
            resolve(response ?? { ok: true })
            return
          }
          if (/could not establish|receiving end/i.test(msg)) {
            reject(new Error('ILassistant не найден. Проверь ID и что расширение включено на этом сайте'))
            return
          }
          reject(new Error(msg || 'Расширение не ответило'))
          return
        }
        if (response && response.ok === false) {
          reject(new Error(response.error || response.message || 'ILassistant отклонил отправку'))
          return
        }
        console.log(response)
        resolve(response)
      })
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)))
    }
  })
}
