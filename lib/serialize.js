const getContent = msg => {
   const c = msg.message
   if (!c) return { text: '', mtype: '', mentions: [], contextInfo: {} }
   let text = '', mtype = '', mentions = [], contextInfo = {}
   for (const [type, val] of Object.entries(c)) {
      if (val) {
         mtype = type
         text = val.text || val.caption || val.content?.toString() || ''
         mentions = val.contextInfo?.mentionedJid || []
         contextInfo = val.contextInfo || {}
         break
      }
   }
   return { text, mtype, mentions, contextInfo }
}

const getQuoted = (msg, ctxInfo) => {
   if (!ctxInfo?.quotedMessage) return null
   const q = { key: {}, message: ctxInfo.quotedMessage }
   q.key.remoteJid = ctxInfo.remoteJid || msg.key.remoteJid
   q.key.fromMe = ctxInfo.participant === msg.key.participant
   q.key.id = ctxInfo.stanzaId || ''
   q.key.participant = ctxInfo.participant || ''
   q.sender = ctxInfo.participant || msg.key.remoteJid
   const { text, mtype } = getContent(q)
   q.body = text
   q.mtype = mtype
   return q
}

export default (raw, userJid) => {
   const msg = raw.key ? raw : { key: { remoteJid: '', fromMe: false, id: '', participant: '' }, message: {} }
   const { text, mtype, mentions, contextInfo } = getContent(msg)
   const chat = msg.key.remoteJid || ''
   const isGroup = chat.endsWith('@g.us')
   const participant = msg.key.participant || (isGroup ? null : chat)
   const sender = msg.key.fromMe ? (userJid || chat) : (participant || chat)

   return {
      key: msg.key,
      message: msg.message,
      pushName: msg.pushName || '',
      messageTimestamp: msg.messageTimestamp,
      isBot: /BAE|^3EB0/.test(msg.key?.id || ''),
      fromMe: msg.key?.fromMe || false,
      chat,
      sender: sender?.replace(/:\d+/, ''),
      isGroup,
      body: text,
      mtype,
      mentions,
      quoted: getQuoted(msg, contextInfo),
      contextInfo,
      messageContext: msg.message
   }
}
