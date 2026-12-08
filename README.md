# Casa al día: tareas del hogar en familia

App web estática (HTML + JavaScript, **sin paso de build**) para Netlify, con **Firebase Authentication (Google)**, **Cloud Firestore** y **notificaciones push** (Firebase Cloud Messaging + una función programada de Netlify). Se puede instalar en el celular como una app.
Mientras `firebase-config.js` tenga los valores de ejemplo, la app arranca en **modo demo**: datos de ejemplo guardados en el navegador y un selector para hacerse pasar por distintas personas de la familia.

## Qué hace

- **Tareas ordinarias**: se repiten cada X días contando desde la última vez que se hicieron.
- **Tareas extraordinarias**: se programan para una fecha. Al hacerlas elegís la próxima vez, o queda sin fecha.
- **Una vez por día como máximo**: una tarea hecha hoy no se puede volver a marcar hasta mañana.
- **Hoy**: la lista del día. Cada tarea se puede marcar como *Hecha* (eligiendo 70/80/90/100 % con caritas), *Posponer* (1, 2, 3, 7 u otra cantidad de días) o *Cancelar* (si es ordinaria pasa al siguiente ciclo; si es extraordinaria, a una nueva fecha obligatoria).
- **Arrastre automático**: si nadie decide nada, la tarea pasa sola al día siguiente. Queda registrada como postergación "automática" y suma al contador "Pospuesta N×" de la tarea.
- **Registro de autoría**: cada acción (hecha, pospuesta, cancelada, creada, editada, reprogramada, archivada) guarda quién la hizo y cuándo.
- **Puntos**: cada tarea tiene un valor. El puntaje es `valor × % de completitud` (por ejemplo, 25 pts al 80 % = 20).
- **Agenda**: un día puntual o los próximos 3/7/14/30 días. Las repeticiones futuras se marcan como estimadas.
- **Panel**: por defecto muestra los últimos 7 días, con rango libre. Incluye hechas, completitud promedio, postergaciones (manuales y automáticas), canceladas, puntaje por persona, una tabla por tarea (cuántas veces, %, quién, postergada, cancelada) y el registro completo filtrable.
- **Deshacer**: después de cada acción aparece un botón para revertirla, que dura 8 segundos en pantalla. Las reglas permiten borrar el evento hasta 15 minutos después.
- **Familia**: perfil (nombre y color) y lista de miembros. Quien administra suma o quita personas por email.
- **Notificaciones push**: cada persona las activa en cada dispositivo y elige qué recibir: resumen de la mañana con las tareas del día (a la hora que quiera), recordatorio de la noche con lo que quedó sin decidir y resumen del domingo con quién sumó más puntos. Hay un botón para enviar una prueba.
- **Extras**: responsable sugerido por tarea, notas, archivar sin perder historial, ideas precargadas para empezar y funcionamiento offline para leer (caché de Firestore).

## Por qué Firestore (y en un proyecto nuevo)

- **Varios usuarios en tiempo real**: si alguien marca una tarea, el resto la ve actualizada al instante.
- **Concurrencia resuelta de verdad**: cada cambio es una **transacción** que relee la tarea, verifica que su número de revisión (`rev`) sea el que la persona estaba viendo y escribe la tarea y su evento juntos, en forma atómica. Si dos personas tocan la misma tarea a la vez, gana una y la otra ve el aviso *"Alguien acaba de actualizar esta tarea…"*. Además, las **reglas del servidor** exigen `rev = rev anterior + 1`, así que ni siquiera un cliente modificado puede pisar un cambio ajeno.
- **Reglas de seguridad**: solo pueden leer o escribir los emails que están en la lista del hogar.
- **Costo**: para una familia, el plan gratuito (Spark) sobra.
- **Proyecto separado del de tus cuentas**: las reglas de Firestore son únicas por proyecto. Abrir este proyecto a tu familia no debe tener ninguna posibilidad de exponer tus datos financieros. Si igual querés usar el mismo proyecto, tenés que **fusionar** estas reglas con las existentes (no reemplazarlas) y conviene usar otra base con nombre propio.

## Puesta en marcha (unos 15 minutos)

1. **Crear el proyecto**: en <https://console.firebase.google.com>, *Agregar proyecto* (por ejemplo `casa-al-dia`). Analytics no hace falta.
2. **Activar el login**: *Authentication > Comenzar > Método de acceso > Google > Habilitar*.
3. **Crear la base**: *Firestore Database > Crear base de datos*, en **modo producción**, ubicación `southamerica-east1` (São Paulo).
4. **Cargar las reglas**: *Firestore > Reglas*. Pegá el contenido de `firestore.rules`, reemplazá `ADMIN_EMAIL` por tu email en minúsculas y tocá *Publicar*.
5. **Registrar la app web**: *Configuración del proyecto > Tus apps > Web (</>)*. Copiá el objeto `firebaseConfig` en `firebase-config.js` y poné tu email en `adminEmail`.
6. **Publicar en Netlify desde Git**: subí la carpeta a un repo (GitHub, por ejemplo) y en Netlify elegí *Add new site > Import an existing project*. `netlify.toml` ya indica todo: publica `public/` y arma las funciones de `netlify/functions`.
   > **No uses "arrastrar y soltar"**: ese método publica solo la página, sin las funciones que mandan las notificaciones. La otra opción es Netlify CLI: `npm i -g netlify-cli`, después `netlify deploy --prod`.
7. **Autorizar el dominio**: *Authentication > Configuración > Dominios autorizados > Agregar dominio* con `tu-sitio.netlify.app` (y tu dominio propio si tenés).
8. **Primera entrada**: entrá con tu cuenta. Como sos el admin configurado, la app crea el hogar. En **Familia** agregá el email de Google de cada integrante, que después entra con su cuenta.

### Activar las notificaciones push

9. **Clave web push**: *Configuración del proyecto > Cloud Messaging > Certificados push web > Generar par de claves*. Copiá la clave en `vapidKey` de `public/firebase-config.js`.
10. **Credencial de servidor para la función**: *Configuración del proyecto > Cuentas de servicio > Generar nueva clave privada*. Se descarga un JSON: **guardalo en un lugar seguro y no lo subas al repo**. En Netlify, *Site configuration > Environment variables*, cargá:

    | Variable | Valor |
    |---|---|
    | `FIREBASE_PROJECT_ID` | `project_id` del JSON |
    | `FIREBASE_CLIENT_EMAIL` | `client_email` del JSON |
    | `FIREBASE_PRIVATE_KEY` | `private_key` del JSON, completa (con `-----BEGIN PRIVATE KEY-----`) |
    | `HOGAR_TZ` | opcional; por defecto `America/Argentina/Buenos_Aires` |
    | `HOGAR_ID` | opcional; por defecto `casa` (igual que `hogarId`) |

11. **Volver a publicar** (un push al repo, o *Deploys > Trigger deploy*). En *Logs > Functions* deberías ver `avisos` como función programada cada hora.
12. **Cada integrante**, en *Familia > Notificaciones*: *Activar en este dispositivo*, elegir horarios y tocar *Enviar prueba*.
    - **Android**: funciona en Chrome. Conviene instalar la app (menú > *Agregar a pantalla principal*).
    - **iPhone (iOS 16.4 o posterior)**: primero hay que instalarla. En Safari, *Compartir > Agregar a inicio*, abrirla desde ese ícono y activar los avisos ahí. Desde Safari sin instalar no se pueden recibir push.
    - **Computadora**: Chrome, Edge o Firefox con el sitio abierto alguna vez.

Todo esto funciona con Firebase en el plan gratuito: Cloud Messaging no tiene costo y la tarea programada corre en Netlify, no en Cloud Functions. Una función por hora entra de sobra en el plan gratuito de Netlify.

> Si el login con Google falla en iPhone (Safari bloquea cookies de terceros), usá la opción comentada al final de `netlify.toml`: proxy de `/__/auth/*` y `authDomain` igual a tu dominio de Netlify.

## Estructura

| Archivo | Para qué |
|---|---|
| `public/index.html` | Estructura y estilos |
| `public/app.js` | Interfaz: vistas Hoy, Agenda, Tareas, Panel y Familia |
| `public/logic.js` | Reglas de planificación y estadísticas, sin dependencias (también la usa la función) |
| `public/store-firebase.js` | Acceso a Firebase: login, escuchas en tiempo real, transacciones y alta de dispositivos para push |
| `public/store-demo.js` | Misma interfaz en memoria, para el modo demo |
| `public/firebase-config.js` | Tu configuración |
| `public/sw.js` | Service worker: muestra las notificaciones y abre la app al tocarlas |
| `public/manifest.webmanifest` e íconos | Para instalarla como app en el celular |
| `netlify/functions/avisos.mjs` | Función programada (cada hora): manda los avisos que tocan en esa hora |
| `netlify/functions/prueba.mjs` | `POST /api/prueba`: manda una notificación de prueba a quien la pide |
| `netlify/lib/` | Conexión con Firebase Admin y armado de los textos de los avisos |
| `firestore.rules` | Seguridad y control de concurrencia en el servidor |
| `test/` | Pruebas: `npm test` (o `node test/logic.test.mjs` y `node test/avisos.test.mjs`) |

### Modelo de datos

```
hogares/{casa}                 { nombre, admins: [email], miembros: [email] }
hogares/{casa}/tareas/{id}     { nombre, tipo: 'ord'|'ext', cada, valor, proxima, ultima, ultimaPor,
                                 posp, activa, resp, nota, rev, creadoPor, creadoTs }
hogares/{casa}/eventos/{id}    { tipo, tareaId, nombre, por, fecha, ts, pct?, puntos?, dias?, desde?, hasta? }
hogares/{casa}/usuarios/{uid}  { nombre, email, color, avisos: { manana, horaManana, noche, horaNoche, semanal } }
hogares/{casa}/tokens/{token}  { uid, creado, ua }         ← un documento por dispositivo con avisos activos
hogares/{casa}/sistema/avisos  { ultimaHora }              ← solo la función: evita mandar dos veces en la misma hora
```

Los eventos son el historial: un documento por acción, así dos acciones simultáneas nunca se pisan. El panel se calcula a partir de ellos. Las fechas se guardan como texto local `AAAA-MM-DD`.

## Ideas para seguir

- **Rachas y bonus**: un extra de puntos por hacer una tarea el día que tocaba, sin posponerla.
- **Rotación automática** del responsable entre integrantes.
- **Aviso cuando te asignan una tarea**, o cuando una tarea lleva varios días postergada.
- **Exportar** el registro a CSV.
