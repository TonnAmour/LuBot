import { Utils, NeoxrApi } from '@neoxr/wb'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const pkg = require('../package.json')

global.Api = new NeoxrApi('https://api.neoxr.my.id/api', process.env.API_KEY)

global.header = `LuBot v${pkg.version}`
global.footer = `ʟᴜʙᴏᴛ — ʜɪɢʜʟʏ ᴏᴘᴛɪᴍɪᴢᴇᴅ ᴡᴀʙᴏᴛ ッ`

global.status = Object.freeze({
   invalid: Utils.Styles('URL inválida'),
   wrong: Utils.Styles('Formato incorrecto.'),
   fail: Utils.Styles('No se pudo obtener metadatos'),
   error: Utils.Styles('Ocurrió un error'),
   errorF: Utils.Styles('Lo siento, esta función tiene un error.'),
   auth: Utils.Styles('No tienes permiso para usar esta función, contacta al propietario primero.'),
   owner: Utils.Styles('Este comando es solo para el propietario.'),
   group: Utils.Styles('Este comando solo funciona en grupos.'),
   botAdmin: Utils.Styles('Este comando funcionará cuando yo sea admin.'),
   admin: Utils.Styles('Este comando es solo para administradores del grupo.'),
   private: Utils.Styles('Usa este comando en chat privado.'),
})
