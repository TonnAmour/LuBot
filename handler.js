import { Utils, Scraper, Cooldown, Spam, Config } from '@neoxr/wb'
import path from 'path'
import schema from './lib/schema.js'
import { getGroupMeta } from './lib/cache.js'
import parse from './lib/parser.js'

const cooldown = new Cooldown(Config.cooldown || 2)
const spam = new Spam({
   RESET_TIMER: Config.cooldown || 2,
   HOLD_TIMER: Config.timeout || 1800000,
   HOLD_THRESHOLD: Config.hold_threshold || 3,
   PERMANENT_THRESHOLD: Config.permanent_threshold || 5,
   NOTIFY_THRESHOLD: Config.notify_threshold || 8,
   BANNED_THRESHOLD: Config.banned_threshold || 10
})

if (!global.typo) global.typo = new Map()

const getPluginKey = d => d.join(',') + '|'

const getCmdMap = (plugins, disabled) => {
   const key = getPluginKey(disabled)
   if (global._cmdCache?.key === key) return global._cmdCache
   const map = new Map()
   for (const [p, v] of Object.entries(plugins)) {
      if (disabled.includes(path.basename(p, '.js'))) continue
      const usage = v.run?.usage
      if (usage) {
         const cmds = Array.isArray(usage) ? usage : [usage]
         for (const c of cmds) if (!map.has(c)) map.set(c, p)
      }
      const hidden = v.run?.hidden
      if (hidden) {
         const h = Array.isArray(hidden) ? hidden : [hidden]
         for (const c of h) if (!map.has(c)) map.set(c, p)
      }
   }
   global._cmdCache = { map, key }
   return global._cmdCache
}

const getDbMap = type => {
   if (!global._dbMaps) global._dbMaps = {}
   const arr = global.db[type]
   if (!arr) return new Map()
   if (!global._dbMaps[type] || global._dbMaps[type].size !== arr.length) {
      global._dbMaps[type] = new Map(arr.map(v => [v.jid, v]))
   }
   return global._dbMaps[type]
}

export default async (sock, ctx) => {
   let { m, plugins, commands, prefixes, type } = ctx
   if (!m || !m.sender) return
   if (m.chat?.endsWith('broadcast') || /pollUpdate|newsletter/.test(m.mtype || '')) return

   const { body, prefix, command, text, args } = parse(m.body, prefixes)
   const isGroup = m.isGroup

   const [groupMetadata, blockList] = await Promise.all([
      isGroup ? getGroupMeta(sock, m.chat) : Promise.resolve({}),
      sock.fetchBlocklist().catch(() => [])
   ])

   if (isGroup && groupMetadata?.participants) {
      const find = (jid) => groupMetadata.participants.find(v => v.lid === jid || v.id === jid)?.phoneNumber || jid
      if (m.sender?.endsWith('lid')) m.sender = find(m.sender)
      if (m.quoted?.sender?.endsWith('lid')) m.quoted.sender = find(m.quoted.sender)
   }

   schema(m, Config)

   const usersMap = getDbMap('users')
   const groupsMap = getDbMap('groups')
   const chatsMap = getDbMap('chats')

   let groupSet = isGroup ? groupsMap.get(m.chat) : null
   let chats = chatsMap.get(m.chat)
   let users = usersMap.get(m.sender)
   let setting = global.db.setting

   const ownerJids = [Config.owner, ...(setting?.owners || [])]
      .filter(Boolean).map(v => v + '@s.whatsapp.net')
   const isOwner = ownerJids.includes(m.sender)
   const isPrem = isOwner
   const participants = isGroup && groupMetadata ? (groupMetadata.participants || []) : []
   const admins = participants.filter(p => p.admin).map(p => p.id)
   const isAdmin = admins.includes(m.sender)
   const isBotAdmin = admins.some(a => a?.split('@')[0] === sock.user?.id?.split(':')[0])

   if (body && !isNaN(body) && global.typo.has(m.sender)) {
      const session = global.typo.get(m.sender)
      const choice = parseInt(body) - 1
      if (session.commands?.[choice]) {
         clearTimeout(session.timeout)
         const nc = session.commands[choice]
         const nb = session.prefix + nc + (session.text ? ' ' + session.text : '')
         const parsed = parse(nb, prefixes)
         Object.assign(ctx, { m, body: nb, ...parsed })
         if (session.quoted) m.quoted = session.quoted
         global.typo.delete(m.sender)
         await sock.sendMessage(m.chat, { text: `🚀 Ejecutando *${parsed.prefix + parsed.command}*...` }, { quoted: m })
      }
   }

   const isSpam = spam.detection(sock, m, {
      prefix, command, commands, users, cooldown,
      show: 'all',
      banned_times: users?.ban_times,
      exception: isOwner || isPrem
   })

   if (!setting.online) await sock.sendPresenceUpdate('unavailable', m.chat).catch(() => {})
   if (setting.online) {
      await sock.sendPresenceUpdate('available', m.chat).catch(() => {})
      await sock.readMessages([m.key]).catch(() => {})
   }
   if (isGroup && !isBotAdmin && groupSet) groupSet.localonly = false
   if (!setting.multiprefix) setting.noprefix = false

   if (isGroup && groupSet) groupSet.activity = Date.now()
   if (users) { users.name = m.pushName; users.lastseen = Date.now() }
   if (chats) { chats.chat += 1; chats.lastseen = Date.now() }

   if (isGroup && !m.fromMe && users && users.afk > -1) {
      await sock.sendMessage(m.chat, {
         text: `Has vuelto después de estar ausente por : ${Utils.texted('bold', Utils.toTime(new Date - users.afk))}\n\n• ${Utils.texted('bold', 'Razón')}: ${users.afkReason || '-'}`
      }, { quoted: m })
      users.afk = -1; users.afkReason = ''; users.afkObj = {}
   }

   if (isGroup && !m.fromMe && groupSet) {
      const now = Date.now()
      if (!groupSet.member[m.sender]) groupSet.member[m.sender] = { lastseen: now, warning: 0 }
      else groupSet.member[m.sender].lastseen = now
   }

   const cmdSet = global._cmdSet?.size === commands.length ? global._cmdSet : (global._cmdSet = new Set(commands))

   if (body && !setting.self && prefix && cmdSet.has(command) && !setting.multiprefix && setting.onlyprefix && setting.onlyprefix !== prefix && !(Config.evaluate_chars || []).includes(command)) {
      return sock.sendMessage(m.chat, {
         text: `🚩 *Prefijo incorrecto!*, este bot usa el prefijo : *[ ${setting.onlyprefix} ]*\n\n➠ ${setting.onlyprefix + command} ${text || ''}`
      }, { quoted: m })
   }

   const matcher = Utils.matcher(command, commands).filter(v => v.accuracy >= 60)
   if (prefix && !cmdSet.has(command) && matcher.length > 0 && !setting.self) {
      if (!isGroup || (isGroup && !groupSet?.mute)) {
         if (global.typo.has(m.sender)) clearTimeout(global.typo.get(m.sender).timeout)
         const isMedia = /image|video|sticker|audio|document/.test(m.mtype || '')
         global.typo.set(m.sender, {
            commands: matcher.slice(0, 3).map(v => v.string),
            prefix, text, args, quoted: m.quoted || (isMedia ? m : null),
            timeout: setTimeout(() => global.typo.delete(m.sender), 180000)
         })
         let caption = `🚩 *Comando no encontrado.* ¿Quisiste decir :\n\n`
         caption += global.typo.get(m.sender).commands.map((v, i) => `*${i + 1}.* ${prefix + v} (${matcher[i].accuracy}%)`).join('\n')
         caption += `\n\n> Responde con el *número* para ejecutar. (Expira en 3 minutos)`
         return sock.sendMessage(m.chat, { text: caption }, { quoted: m })
      }
   }

   const isCommandMatch =
      (body && prefix && cmdSet.has(command) && setting.multiprefix && (setting.prefix || []).includes(prefix)) ||
      (body && !prefix && cmdSet.has(command) && setting.noprefix) ||
      (body && prefix && cmdSet.has(command) && !setting.multiprefix && setting.onlyprefix === prefix) ||
      (body && !prefix && cmdSet.has(command) && (Config.evaluate_chars || []).includes(command))

   if (isCommandMatch) {
      if ((setting.error || []).includes(command)) {
         return sock.sendMessage(m.chat, { text: Utils.texted('bold', `🚩 Comando _${(prefix || '') + command}_ desactivado.`) }, { quoted: m })
      }
      if (!isGroup && (Config.blocks || []).some(no => m.sender?.startsWith(no))) {
         return sock.updateBlockStatus(m.sender, 'block')
      }
      if (cmdSet.has(command)) { users.hit += 1; users.usebot = Date.now(); Utils.hitstat(command, m.sender) }

      const { map: cmdMap } = getCmdMap(plugins, setting?.pluginDisable || [])
      const pluginPath = cmdMap.get(command)
      if (!pluginPath) return

      const pluginData = plugins[pluginPath]
      if (!pluginData?.run) return

      const cmd = pluginData.run
      const name = path.basename(pluginPath, '.js')

      if (m.isBot || m.chat.endsWith('broadcast') || /edit/.test(m.mtype)) return
      if (setting.self && !isOwner && !m.fromMe) return
      if (!['me', 'owner', 'exec'].includes(name) && users && (users.banned || new Date - users.ban_temporary < Config.timeout)) {
         return sock.sendMessage(m.chat, { text: Utils.texted('bold', `⚠️ Estás baneado.`) }, { quoted: m })
      }
      if (isGroup && !['activation', 'groupinfo'].includes(name) && groupSet?.mute) return
      if (cmd.owner && !isOwner) { return sock.sendMessage(m.chat, { text: global.status.owner }, { quoted: m }) }
      if (cmd.restrict && !isOwner && text && new RegExp('\\b' + (setting.toxic || []).join('\\b|\\b') + '\\b').test(text.toLowerCase())) {
         await sock.sendMessage(m.chat, { text: `⚠️ Violaste los *Términos y Condiciones* del bot usando palabras prohibidas.` }, { quoted: m })
         users.banned = true; await sock.updateBlockStatus(m.sender, 'block')
         return
      }
      if (setting.antispam && isSpam && /(BANNED|NOTIFY)/.test(isSpam.state)) {
         return sock.sendMessage(m.chat, { text: Utils.texted('bold', `⚠️ ${isSpam.msg}`) }, { quoted: m })
      }
      if (setting.antispam && isSpam && /HOLD/.test(isSpam.state)) return
      if (cmd.limit && users.limit < 1) {
         return sock.sendMessage(m.chat, { text: `⚠️ Alcanzaste el límite. Se reiniciará a las 00:00.` }, { quoted: m })
      }
      if (cmd.limit && users.limit > 0) {
         const lim = cmd.limit.constructor.name === 'Boolean' ? 1 : cmd.limit
         if (users.limit >= lim) users.limit -= lim
         else return sock.sendMessage(m.chat, { text: Utils.texted('bold', `⚠️ No tienes suficiente límite para usar esta función.`) }, { quoted: m })
      }
      if (cmd.group && !isGroup) { return sock.sendMessage(m.chat, { text: global.status.group }, { quoted: m }) }
      if (cmd.botAdmin && !isBotAdmin) { return sock.sendMessage(m.chat, { text: global.status.botAdmin }, { quoted: m }) }
      if (cmd.admin && !isAdmin) { return sock.sendMessage(m.chat, { text: global.status.admin }, { quoted: m }) }
      if (cmd.private && isGroup) { return sock.sendMessage(m.chat, { text: global.status.private }, { quoted: m }) }

      cmd.async(m, { client: sock, args, text, isPrefix: prefix, prefixes, command, groupMetadata, participants, users, chats, groupSet, setting, isOwner, isAdmin, isBotAdmin, plugins, blockList, Config, ctx, store: {}, system: {}, Utils, Scraper })
   } else {
      for (const [pluginPath, pluginData] of Object.entries(plugins)) {
         if ((setting?.pluginDisable || []).includes(path.basename(pluginPath, '.js'))) continue
         const name = path.basename(pluginPath, '.js')
         const event = pluginData.run
         if (event.usage) continue
         if ((m.fromMe && m.isBot) || m.chat.endsWith('broadcast') || /pollUpdate/.test(m.mtype)) continue
         if (!isGroup && (Config.blocks || []).some(no => m.sender.startsWith(no))) return sock.updateBlockStatus(m.sender, 'block')
         if (setting.self && !['menfess_ev', 'anti_link', 'anti_tagall', 'anti_virtex', 'filter'].includes(event.pluginName) && !isOwner && !m.fromMe) continue
         if (!['anti_link', 'anti_tagall', 'anti_virtex', 'filter'].includes(name) && users && (users.banned || new Date - users.ban_temporary < Config.timeout)) continue
         if (!['anti_link', 'anti_tagall', 'anti_virtex', 'filter'].includes(name) && groupSet && groupSet.mute) continue
         if (setting.antispam && isSpam && /(NOTIFY)/.test(isSpam.state)) { await sock.sendMessage(m.chat, { text: Utils.texted('bold', `⚠️ ${isSpam.msg}`) }, { quoted: m }); return }
         if (setting.antispam && isSpam && /HOLD/.test(isSpam.state)) continue
         if (event.error) continue
         if (event.owner && !isOwner) continue
         if (event.group && !isGroup) continue
         if (event.botAdmin && !isBotAdmin) continue
         if (event.admin && !isAdmin) continue
         if (event.private && isGroup) continue
         if (event.download && body && Utils.socmed(body) && !setting.autodownload && Utils.generateLink(body) && Utils.generateLink(body).some(v => Utils.socmed(v))) continue
         event.async(m, { client: sock, body, prefixes, groupMetadata, participants, users, chats, groupSet, setting, isOwner, isAdmin, isBotAdmin, plugins, blockList, Config, ctx, store: {}, system: {}, Utils, Scraper })
      }
   }
}
