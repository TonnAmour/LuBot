import { models } from './models.js'

export default (m, Config) => {
   if (m.isGroup) {
      if (!global.db.groups.find(v => v.jid === m.chat)) {
         global.db.groups.push({ ...models.groups, jid: m.chat })
      }
   }
   if (!global.db.users.find(v => v.jid === m.sender)) {
      global.db.users.push({ ...models.users, jid: m.sender })
   }
   if (!global.db.chats.find(v => v.jid === m.chat)) {
      global.db.chats.push({ ...models.chats, jid: m.chat })
   }
}
