import { Utils } from '@neoxr/wb'

export default {
   greeting: (time) => {
      const hour = new Date(time).getHours()
      if (hour < 12) return 'Buenos días'
      if (hour < 18) return 'Buenas tardes'
      return 'Buenas noches'
   },
   example: (text) => {
      return `Ejemplo : ${text}`
   }
}
