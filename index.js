import path from 'path'
import { readdirSync, existsSync, mkdirSync } from 'fs'
import pkg from '@neoxr/wb'
import baileys from '@whiskeysockets/baileys'
import handler from './handler.js'
import { initModels } from './lib/models.js'
import './lib/config.js'
import './lib/functions.js'
import { get as cacheGet, set as cacheSet } from './lib/cache.js'

const { Utils, Scraper, Cooldown, Spam, Config } = pkg

global.plugins = {}
global.commands = []
global.prefixes = ['.', '#', '!', '/', '+']
global.db = {
   users: [],
   groups: [],
   chats: [],
   setting: {},
   statistic: {},
   sticker: {},
   instance: []
}

if (!existsSync('./session')) mkdirSync('./session')

const loadPlugins = dir => {
   const walk = d => {
      const entries = readdirSync(d, { withFileTypes: true })
      for (const e of entries) {
         const fp = path.join(d, e.name)
         if (e.isDirectory()) walk(fp)
         else if (e.name.endsWith('.js') && !e.name.startsWith('_')) {
            const mod = require(path.resolve(fp)).run || {}
            const name = path.relative(dir, fp).replace(/\.js$/, '')
            global.plugins[fp] = { run: mod }
            if (mod.usage) {
               const cmds = Array.isArray(mod.usage) ? mod.usage : [mod.usage]
               global.commands.push(...cmds)
               if (mod.hidden) {
                  const h = Array.isArray(mod.hidden) ? mod.hidden : [mod.hidden]
                  global.commands.push(...h)
               }
            }
            if (mod.prefix) global.prefixes.push(...mod.prefix)
         }
      }
   }
   if (existsSync(dir)) walk(dir)
}

const parseMem = s => {
   const n = parseInt(s)
   if (s.includes('gb')) return n * 1024 * 1024 * 1024
   if (s.includes('mb')) return n * 1024 * 1024
   return n || 500 * 1024 * 1024
}

const outbox = []
let flushing = false

const flush = async sock => {
   if (flushing || !outbox.length) return
   flushing = true
   while (outbox.length) {
      const { jid, content, opts } = outbox.shift()
      try {
         await sock.sendMessage(jid, content, opts)
      } catch (e) {
         if (!/rate|timeout|busy/i.test(e.message))
            await sock.sendMessage(jid, content, opts).catch(() => {})
      }
      await new Promise(r => setTimeout(r, 1000 + Math.random() * 1500))
   }
   flushing = false
}

global.sendQueued = (jid, content, opts) => {
   outbox.push({ jid, content, opts })
   flush(global._sock)
}

const main = async () => {
   loadPlugins('./plugins')

   initModels()

   const { state, saveCreds } = await baileys.useMultiFileAuthState('session')

   const sock = baileys.makeWASocket({
      auth: state,
      version: Config.pairing?.version || [2, 3000, 1027023507],
      browser: Config.pairing?.browser || ['Ubuntu', 'Firefox', '20.0.0'],
      shouldIgnoreJid: jid => /newsletter|broadcast/.test(jid),
      cachedGroupMetadata: async jid => cacheGet(jid),
      emitOwnEvents: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      markOnlineOnConnect: Config.online !== false,
      logger: (await import('pino')).default({ level: 'silent' })
   })

   global._sock = sock

   sock.ev.on('creds.update', saveCreds)

   sock.ev.on('messages.upsert', async ({ messages, type }) => {
      for (const msg of messages) {
         try {
            await handler(sock, {
               m: msg,
               type,
               store: {},
               plugins: global.plugins,
               commands: global.commands,
               prefixes: global.prefixes,
               system: {},
               core: {}
            })
         } catch (e) {
            Utils.printError(e)
         }
      }
   })

   sock.ev.on('groups.update', async ([ev]) => {
      try {
         const meta = await sock.groupMetadata(ev.id)
         cacheSet(ev.id, meta)
      } catch (e) {}
   })

   sock.ev.on('group-participants.update', async ev => {
      try {
         const meta = await sock.groupMetadata(ev.id)
         cacheSet(ev.id, meta)
      } catch (e) {}
   })

   sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
      if (connection === 'close') {
         const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== baileys.DisconnectReason.loggedOut
         if (shouldReconnect) main()
      } else if (connection === 'open') {
         console.log('✅ LuBot conectado.')
      }
   })

   setInterval(() => {
      if (process.memoryUsage().rss >= parseMem(Config.ram_limit || '500mb')) {
         console.log('RAM límite alcanzado.')
         process.exit(1)
      }
   }, 30000)

   if (Config.pairing?.state && Config.pairing?.number) {
      setTimeout(async () => {
         if (!sock.authState.creds.registered) {
            const code = await sock.requestPairingCode(String(Config.pairing.number))
            console.log('🔐 Código de pareo:', code)
         }
      }, 2000)
   }
}

main().catch(e => {
   console.error('Error:', e.message)
   process.exit(1)
})
