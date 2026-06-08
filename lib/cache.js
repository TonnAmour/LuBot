const store = new Map()
const GROUP_TTL = 60000
const pending = new Map()

export const get = jid => {
   const entry = store.get(jid)
   if (entry && Date.now() - entry.ts < GROUP_TTL) return entry.data
   store.delete(jid)
   return undefined
}

export const set = (jid, data) => {
   store.set(jid, { data, ts: Date.now() })
   pending.delete(jid)
}

export const del = jid => {
   store.delete(jid)
   pending.delete(jid)
}

export const getGroupMeta = async (client, chat) => {
   const cached = get(chat)
   if (cached) return cached

   if (pending.has(chat)) return pending.get(chat)

   const promise = client.resolveGroupMetadata(chat)
      .then(data => {
         set(chat, data)
         return data
      })
      .catch(e => {
         pending.delete(chat)
         throw e
      })

   pending.set(chat, promise)
   return promise
}
