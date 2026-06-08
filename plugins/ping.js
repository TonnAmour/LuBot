export const run = {
   usage: ['ping', 'p', 'latencia'],
   category: 'main',
   async: async (m, { client, Utils }) => {
      const timestamp = Date.now()
      await client.sendMessage(m.chat, { text: '🏓 Probando latencia...' }, { quoted: m })
      const latency = Date.now() - timestamp
      client.sendMessage(m.chat, { text: `🏓 *Pong!*\n\n⏱ *Latencia* : ${latency}ms\n🚀 *Velocidad* : ${latency < 100 ? 'Excelente' : latency < 300 ? 'Buena' : 'Lenta'}` }, { quoted: m })
   },
   error: false
}
