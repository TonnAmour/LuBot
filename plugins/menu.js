export const run = {
   usage: ['menu', 'help', 'comandos'],
   category: 'main',
   async: async (m, { client, isPrefix, command, prefix, plugins, setting, Utils }) => {
      const cmdList = Object.entries(plugins).filter(([_, p]) => p.run.usage).map(([path, p]) => {
         return { name: path.split('/').pop().replace('.js', ''), usage: p.run.usage, category: p.run.category || 'general' }
      })

      const categories = {}
      for (const cmd of cmdList) {
         const cat = cmd.category || 'general'
         if (!categories[cat]) categories[cat] = []
         categories[cat].push(...cmd.usage)
      }

      let print = `乂  *L U B O T — M E N Ú*\n\n`
      print += `Hola, soy *LuBot*. Estos son mis comandos:\n\n`

      for (const [cat, cmds] of Object.entries(categories)) {
         print += `┏ ─ ─ ─ 「 *${cat.toUpperCase()}* 」\n`
         print += `┃ ${cmds.map(c => `${isPrefix}${c}`).join(', ')}\n`
         print += `┗ ─ ─ ─ ─ ─ ─ ─\n\n`
      }

      print += global.footer

      client.sendMessageModify(m.chat, print, m, {
         largeThumb: true,
         type: 'preview-link',
         ratio: 'landscape',
         thumbnail: Utils.isUrl(setting.cover) ? setting.cover : Buffer.from(setting.cover, 'base64')
      })
   },
   error: false
}
