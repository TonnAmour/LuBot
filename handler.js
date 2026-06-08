import { Utils, Scraper, Cooldown, Spam, Config } from '@neoxr/wb'
import cron from 'node-cron'
import path from 'path'
import schema from './lib/schema.js'

const cooldown = new Cooldown(Config.cooldown)
const spam = new Spam({
   RESET_TIMER: Config.cooldown,
   HOLD_TIMER: Config.timeout,
   HOLD_THRESHOLD: Config.hold_threshold,
   PERMANENT_THRESHOLD: Config.permanent_threshold,
   NOTIFY_THRESHOLD: Config.notify_threshold,
   BANNED_THRESHOLD: Config.banned_threshold
})

if (!global.typo) global.typo = new Map()

export default async (client, ctx) => {
   let { store, m, body, prefix, plugins, commands, args, command, text, prefixes, core, system } = ctx
   try {
      if (m.sender && m.sender.endsWith('lid')) m.sender = client.getRealJid(m.sender) || m.sender

      const [groupMetadata, blockList] = await Promise.all([
         m.isGroup ? client.resolveGroupMetadata(m.chat) : Promise.resolve({}),
         client.fetchBlocklist().catch(() => [])
      ])

      if (m.isGroup && groupMetadata?.participants) {
         if (m?.sender?.endsWith('lid')) {
            m.sender = groupMetadata.participants?.find(v => v.lid === m.sender || v.id === m.sender)?.phoneNumber
         }
         if (m?.quoted?.sender?.endsWith('lid')) {
            m.quoted.sender = groupMetadata.participants?.find(v => v.lid === m.quoted.sender || v.id === m.quoted.sender)?.phoneNumber
         }
      }

      schema(m, Config)

      let groupSet = global.db.groups.find(v => v.jid === m.chat)
      let chats = global.db.chats.find(v => v.jid === m.chat)
      let users = global.db.users.find(v => v.jid === m.sender)
      let setting = global.db.setting
      let isOwner = [client.decodeJid(client.user.id).replace(/@.+/, ''), Config.owner, ...setting.owners].map(v => v + '@s.whatsapp.net').includes(m.sender)
      let isPrem = isOwner
      let participants = m.isGroup ? groupMetadata ? client.lidParser(groupMetadata.participants) : [] : []
      const admins = m.isGroup ? client.getAdmin(participants) : []
      const isAdmin = m.isGroup ? admins.includes(m.sender) : false
      const isBotAdmin = m.isGroup ? admins.includes((client.user.id.split`:`[0]) + '@s.whatsapp.net') : false

      if (body && !isNaN(body) && global.typo.has(m.sender)) {
         let session = global.typo.get(m.sender)
         let choice = parseInt(body) - 1
         if (session.commands && session.commands[choice]) {
            let selectedCommand = session.commands[choice]
            clearTimeout(session.timeout)
            command = selectedCommand; prefix = session.prefix; text = session.text || ''; args = session.args || []
            body = prefix + command + (text ? ' ' + text : '')
            if (session.quoted) m.quoted = session.quoted
            ctx.command = command; ctx.prefix = prefix; ctx.body = body; ctx.args = args; ctx.text = text
            if (ctx.core) { ctx.core.prefix = prefix; ctx.core.command = command }
            global.typo.delete(m.sender)
            await client.reply(m.chat, `🚀 Ejecutando *${prefix + command}*...`, m)
         }
      }

      plugins = Object.fromEntries(
         Object.entries(plugins).filter(([dir, _]) => !setting.pluginDisable.includes(path.basename(dir, '.js')))
      )

      const isSpam = spam.detection(client, m, {
         prefix, command, commands, users, cooldown,
         show: 'all',
         banned_times: users?.ban_times,
         exception: isOwner || isPrem
      })

      if (!setting.online) client.sendPresenceUpdate('unavailable', m.chat)
      if (setting.online) { client.sendPresenceUpdate('available', m.chat); client.readMessages([m.key]) }
      if (m.isGroup && !isBotAdmin) groupSet.localonly = false
      if (!setting.multiprefix) setting.noprefix = false
      if (setting.debug && !m.fromMe && isOwner) client.reply(m.chat, Utils.jsonFormat(m), m)
      if (m.isGroup) groupSet.activity = new Date() * 1
      if (users) { users.name = m.pushName; users.lastseen = new Date() * 1 }

      const validLids = new Set(global.db.users.map(item => item.lid).filter(lid => lid !== null))
      global.db.users = global.db.users.filter(item => item.lid !== null || !validLids.has(item.jid))

      if (chats) { chats.chat += 1; chats.lastseen = new Date * 1 }

      if (m.isGroup && !m.isBot && users && users.afk > -1) {
         client.reply(m.chat, `Has vuelto después de estar ausente por : ${Utils.texted('bold', Utils.toTime(new Date - users.afk))}\n\n• ${Utils.texted('bold', 'Razón')}: ${users.afkReason ? users.afkReason : '-'}`, m)
         users.afk = -1; users.afkReason = ''; users.afkObj = {}
      }

      cron.schedule('00 00 * * *', () => {
         setting.lastReset = new Date * 1
         global.db.users.filter(v => v.limit < Config.limit).map(v => v.limit = Config.limit)
         Object.entries(global.db.statistic).map(([_, prop]) => prop.today = 0)
      }, { scheduled: true, timezone: process.env.TZ })

      if (m.isGroup && !m.fromMe) {
         let now = new Date() * 1
         if (!groupSet.member[m.sender]) groupSet.member[m.sender] = { lastseen: now, warning: 0 }
         else groupSet.member[m.sender].lastseen = now
      }

      if (body && !setting.self && core.prefix != setting.onlyprefix && commands.includes(core.command) && !setting.multiprefix && !Config.evaluate_chars.includes(core.command)) {
         return client.reply(m.chat, `🚩 *Prefijo incorrecto!*, este bot usa el prefijo : *[ ${setting.onlyprefix} ]*\n\n➠ ${setting.onlyprefix + core.command} ${text || ''}`, m)
      }

      const matcher = Utils.matcher(command, commands).filter(v => v.accuracy >= 60)
      if (prefix && !commands.includes(command) && matcher.length > 0 && !setting.self) {
         if (!m.isGroup || (m.isGroup && !groupSet.mute)) {
            if (global.typo.has(m.sender)) clearTimeout(global.typo.get(m.sender).timeout)
            let mime = (m.quoted ? m.quoted.mtype : m.mtype)
            let isMedia = /image|video|sticker|audio|document/.test(mime)
            global.typo.set(m.sender, {
               commands: matcher.slice(0, 3).map(v => v.string),
               prefix, text, args, quoted: m.quoted ? m.quoted : (isMedia ? m : null),
               timeout: setTimeout(() => global.typo.delete(m.sender), 180000)
            })
            let caption = `🚩 *Comando no encontrado.* ¿Quisiste decir :\n\n`
            caption += global.typo.get(m.sender).commands.map((v, i) => `*${i + 1}.* ${prefix + v} (${matcher[i].accuracy}%)`).join('\n')
            caption += `\n\n> Responde con el *número* para ejecutar. (Expira en 3 minutos)`
            return client.reply(m.chat, caption, m)
         }
      }

      if (
         body && prefix && commands.includes(command) && setting.multiprefix && setting.prefix.includes(prefix) ||
         body && !prefix && commands.includes(command) && setting.noprefix ||
         body && prefix && commands.includes(command) && !setting.multiprefix && setting.onlyprefix === prefix ||
         body && !prefix && commands.includes(command) && Config.evaluate_chars.includes(command)
      ) {
         if (setting.error.includes(command)) return client.reply(m.chat, Utils.texted('bold', `🚩 Comando _${(prefix ? prefix : '') + command}_ desactivado.`), m)
         if (!m.isGroup && Config.blocks.some(no => m.sender?.startsWith(no))) return client.updateBlockStatus(m.sender, 'block')
         if (commands.includes(command)) { users.hit += 1; users.usebot = new Date() * 1; Utils.hitstat(command, m.sender) }

         for (const [pluginPath, pluginData] of Object.entries(plugins)) {
            const name = path.basename(pluginPath, '.js')
            const cmd = pluginData.run
            if (!cmd.usage) continue
            const turn = cmd.usage instanceof Array ? cmd.usage.includes(command) : cmd.usage == command
            const turn_hidden = cmd.hidden instanceof Array ? cmd.hidden.includes(command) : cmd.hidden == command
            if (!turn && !turn_hidden) continue
            if (m.isBot || m.chat.endsWith('broadcast') || /edit/.test(m.mtype)) continue
            if (setting.self && !isOwner && !m.fromMe) continue
            if (!['me', 'owner', 'exec'].includes(name) && users && (users.banned || new Date - users.ban_temporary < Config.timeout)) {
               client.reply(m.chat, Utils.texted('bold', `⚠️ Estás baneado.`), m); continue
            }
            if (m.isGroup && !['activation', 'groupinfo'].includes(name) && groupSet.mute) continue
            if (cmd.owner && !isOwner) { client.reply(m.chat, global.status.owner, m); continue }
            if (cmd.restrict && !isOwner && text && new RegExp('\\b' + setting.toxic.join('\\b|\\b') + '\\b').test(text.toLowerCase())) {
               client.reply(m.chat, `⚠️ Violaste los *Términos y Condiciones* del bot usando palabras prohibidas.`, m).then(() => { users.banned = true; client.updateBlockStatus(m.sender, 'block') })
               continue
            }
            if (setting.antispam && isSpam && /(BANNED|NOTIFY)/.test(isSpam.state)) {
               client.reply(m.chat, Utils.texted('bold', `⚠️ ${isSpam.msg}`), m); continue
            }
            if (setting.antispam && isSpam && /HOLD/.test(isSpam.state)) continue
            if (cmd.limit && users.limit < 1) {
               client.reply(m.chat, `⚠️ Alcanzaste el límite. Se reiniciará a las 00:00.`, m); continue
            }
            if (cmd.limit && users.limit > 0) {
               const limit = cmd.limit.constructor.name == 'Boolean' ? 1 : cmd.limit
               if (users.limit >= limit) users.limit -= limit
               else { client.reply(m.chat, Utils.texted('bold', `⚠️ No tienes suficiente límite para usar esta función.`), m); continue }
            }
            if (cmd.group && !m.isGroup) { client.reply(m.chat, global.status.group, m); continue }
            else if (cmd.botAdmin && !isBotAdmin) { client.reply(m.chat, global.status.botAdmin, m); continue }
            else if (cmd.admin && !isAdmin) { client.reply(m.chat, global.status.admin, m); continue }
            if (cmd.private && m.isGroup) { client.reply(m.chat, global.status.private, m); continue }
            cmd.async(m, { client, args, text, isPrefix: prefix, prefixes, command, groupMetadata, participants, users, chats, groupSet, setting, isOwner, isAdmin, isBotAdmin, plugins, blockList, Config, ctx, store, system, Utils, Scraper })
            break
         }
      } else {
         for (const [pluginPath, pluginData] of Object.entries(plugins)) {
            const name = path.basename(pluginPath, '.js')
            const event = pluginData.run
            if (event.usage) continue
            if ((m.fromMe && m.isBot) || m.chat.endsWith('broadcast') || /pollUpdate/.test(m.mtype)) continue
            if (!m.isGroup && Config.blocks.some(no => m.sender.startsWith(no))) return client.updateBlockStatus(m.sender, 'block')
            if (setting.self && !['menfess_ev', 'anti_link', 'anti_tagall', 'anti_virtex', 'filter'].includes(event.pluginName) && !isOwner && !m.fromMe) continue
            if (!['anti_link', 'anti_tagall', 'anti_virtex', 'filter'].includes(name) && users && (users.banned || new Date - users.ban_temporary < Config.timeout)) continue
            if (!['anti_link', 'anti_tagall', 'anti_virtex', 'filter'].includes(name) && groupSet && groupSet.mute) continue
            if (setting.antispam && isSpam && /(NOTIFY)/.test(isSpam.state)) { client.reply(m.chat, Utils.texted('bold', `⚠️ ${isSpam.msg}`), m); return }
            if (setting.antispam && isSpam && /HOLD/.test(isSpam.state)) continue
            if (event.error) continue
            if (event.owner && !isOwner) continue
            if (event.group && !m.isGroup) continue
            if (event.botAdmin && !isBotAdmin) continue
            if (event.admin && !isAdmin) continue
            if (event.private && m.isGroup) continue
            if (event.download && body && Utils.socmed(body) && !setting.autodownload && Utils.generateLink(body) && Utils.generateLink(body).some(v => Utils.socmed(v))) continue
            event.async(m, { client, body, prefixes, groupMetadata, participants, users, chats, groupSet, setting, isOwner, isAdmin, isBotAdmin, plugins, blockList, Config, ctx, store, system, Utils, Scraper })
         }
      }
   } catch (e) {
      Utils.printError(e)
   }
}
