export const run = {
   usage: ['ping', 'p', 'latencia'],
   category: 'main',
   async: async (m, { client, Utils }) => {
      const timestamp = Date.now()
      const pong = await client.reply(m.chat, '🏓 Probando latencia...', m)
      const latency = Date.now() - timestamp
      client.reply(m.chat, `🏓 *Pong!*\n\n⏱ *Latencia* : ${latency}ms\n🚀 *Velocidad* : ${latency < 100 ? 'Excelente' : latency < 300 ? 'Buena' : 'Lenta'}`, m)
   },
   error: false
}
