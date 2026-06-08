export const models = {
   users: {
      lid: null,
      afk: -1,
      afkReason: '',
      afkObj: {},
      banned: false,
      ban_temporary: 0,
      ban_times: 0,
      lastseen: 0,
      usebot: 0,
      hit: 0,
      limit: 25,
      warning: 0,
      example: []
   },
   groups: {
      activity: 0,
      antidelete: true,
      antilink: false,
      antivirtex: false,
      filter: false,
      left: false,
      localonly: false,
      mute: false,
      viewonce: true,
      autosticker: true,
      member: {},
      text_left: '',
      text_welcome: '',
      welcome: true
   },
   chats: {
      chat: 0,
      lastchat: 0,
      lastseen: 0
   },
   setting: {
      autobackup: false,
      autodownload: true,
      antispam: true,
      debug: false,
      error: [],
      hidden: [],
      pluginDisable: [],
      receiver: [],
      groupmode: false,
      sk_pack: 'Sticker por',
      sk_author: '© LuBot',
      self: false,
      noprefix: false,
      multiprefix: true,
      prefix: ['.', '#', '!', '/'],
      toxic: [],
      online: true,
      onlyprefix: '+',
      owners: [],
      lastReset: Date.now(),
      msg: 'Hola +tag 🪸\nSoy un sistema automatizado (Bot de WhatsApp).\n\n◦ *Módulo* : +module\n◦ *Base de datos* : +db\n◦ *Librería* : Baileys +version\n\nSi encuentras un error, contacta al propietario.',
      style: 4,
      cover: 'https://imgkub.com/images/2025/09/24/image0fe254c6cbb0910a.jpg',
      link: 'https://chat.whatsapp.com/D4OaImtQwH48CtlR0yt4Ff'
   }
}

export const structure = { users: [], chats: [], groups: [], instance: [], statistic: {}, sticker: {}, setting: {} }

export const initModels = () => {
   if (!global.db) global.db = { users: [], groups: [], chats: [], setting: {}, statistic: {}, sticker: {}, instance: [] }
   if (!global.db.setting || !global.db.setting.online) {
      global.db.setting = { ...models.setting }
   }
}
