// Completá con los datos de tu proyecto Firebase (Consola > Configuración del proyecto > Tus apps > App web).
// Estos valores no son secretos: la seguridad la dan las reglas de Firestore (firestore.rules).
// Mientras apiKey empiece con "TU_", la app arranca en modo demo (datos solo en el navegador).
export default {
  firebase: {
    apiKey: 'TU_API_KEY',
    authDomain: 'tu-proyecto.firebaseapp.com',
    projectId: 'tu-proyecto',
    storageBucket: 'tu-proyecto.appspot.com',
    messagingSenderId: '000000000000',
    appId: '1:000000000000:web:0000000000000000',
  },
  // Clave pública para notificaciones push: Consola > Configuración del proyecto > Cloud Messaging >
  // Certificados push web > Generar par de claves. Sin ella, la app funciona igual pero sin avisos.
  vapidKey: 'TU_VAPID_KEY',
  // Email (en minúsculas) de quien crea el hogar la primera vez. Tiene que coincidir con ADMIN_EMAIL en firestore.rules.
  adminEmail: 'tu-email@gmail.com',
  // Identificador del hogar en la base. Dejalo así salvo que quieras varios hogares en el mismo proyecto.
  hogarId: 'casa',
};
