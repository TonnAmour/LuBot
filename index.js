import { WoBot } from '@neoxr/wb'
import handler from './handler.js'

const main = async () => {
   const bot = new WoBot(handler, {
      models: (await import('./lib/models.js')).models,
      structure: (await import('./lib/models.js')).structure,
      ignore: ['node_modules'],
      online: true
   })

   await bot.start()
   console.log('✅ LuBot iniciado correctamente.')
}

main().catch(e => {
   console.error('Error al iniciar LuBot:', e)
   process.exit(1)
})
