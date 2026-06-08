export const run = {
   usage: ['owner', 'creator'],
   category: 'main',
   async: async (m, { client, Config }) => {
      client.reply(m.chat, `👤 *Propietario* : ${Config.owner_name}\n📞 *Número* : ${Config.owner}`, m)
   },
   error: false
}
