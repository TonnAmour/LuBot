export const run = {
   usage: ['owner', 'creator'],
   category: 'main',
   async: async (m, { client, Config }) => {
      client.sendMessage(m.chat, { text: `👤 *Propietario* : ${Config.owner_name}\n📞 *Número* : ${Config.owner}` }, { quoted: m })
   },
   error: false
}
