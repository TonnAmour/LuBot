import { models } from './models.js'

const getOrCreate = (arr, jid, template) => {
   for (let i = 0; i < arr.length; i++) {
      if (arr[i].jid === jid) return arr[i]
   }
   const entry = { ...template, jid }
   arr.push(entry)
   return entry
}

export default (m, Config) => {
   if (m.isGroup) getOrCreate(global.db.groups, m.chat, models.groups)
   getOrCreate(global.db.users, m.sender, models.users)
   getOrCreate(global.db.chats, m.chat, models.chats)
}
