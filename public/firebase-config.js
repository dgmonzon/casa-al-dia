// Completá con los datos de tu proyecto Firebase (Consola > Configuración del proyecto > Tus apps > App web).
// Estos valores no son secretos: la seguridad la dan las reglas de Firestore (firestore.rules).
// Mientras apiKey empiece con "TU_", la app arranca en modo demo (datos solo en el navegador).
export default {
  firebase: {
    apiKey: 'AIzaSyCpJ6z1RhwWtwT37bPe31SCHzjB8a22XEU',
    authDomain: 'casa-al-dia-3b20d.firebaseapp.com',
    projectId: 'casa-al-dia-3b20d',
    storageBucket: 'casa-al-dia-3b20d.firebasestorage.app',
    messagingSenderId: '1016914871701',
    appId: '1:1016914871701:web:42347c6f7844d8f5c4a29c',
  },
  // Clave pública para notificaciones push: Consola > Configuración del proyecto > Cloud Messaging >
  // Certificados push web > Generar par de claves. Sin ella, la app funciona igual pero sin avisos.
  vapidKey: 'BP7842T01Z95eUDIWMGkUMIw7ZKLrQSctQNUeJ8TrSAWSWTvonLIXnzXjgQPv2hSCNwQav3p-QQIAiRaRv9itNA',
  // Email (en minúsculas) de quien crea el hogar la primera vez. Tiene que coincidir con ADMIN_EMAIL en firestore.rules.
  adminEmail: 'dgmonzon@gmail.com',
  // Identificador del hogar en la base. Dejalo así salvo que quieras varios hogares en el mismo proyecto.
  hogarId: 'casa',
};
