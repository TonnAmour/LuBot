export default (body, prefixes) => {
   let prefix = '', command = '', text = '', args = []

   if (!body || typeof body !== 'string') return { prefix, command, text, args }

   const bodyTrim = body.trim()
   const matchedPrefix = prefixes?.find(p => bodyTrim.startsWith(p))

   if (matchedPrefix) {
      prefix = matchedPrefix
      const afterPrefix = bodyTrim.slice(prefix.length).trim()
      const parts = afterPrefix.split(/\s+/)
      command = parts[0] || ''
      args = parts.slice(1)
      text = args.join(' ')
   } else if (bodyTrim.startsWith('=>') || bodyTrim.startsWith('~>') || bodyTrim.startsWith('<') || bodyTrim.startsWith('>') || bodyTrim.startsWith('$')) {
      command = bodyTrim.split(/\s+/)[0]
      args = bodyTrim.slice(command.length).trim().split(/\s+/).filter(Boolean)
      text = args.join(' ')
   } else {
      const parts = bodyTrim.split(/\s+/)
      command = parts[0] || ''
      args = parts.slice(1)
      text = args.join(' ')
   }

   return { prefix, command, text, args }
}
