# Deploy en Vercel

OpenClinic se despliega como proyecto Next.js dentro del monorepo. Astra llama a OpenAI desde funciones server-side de Vercel.

## Configuracion recomendada en Vercel

- Framework Preset: `Next.js`
- Root Directory: `apps/web`
- Install Command: automatico de Vercel o `npm install`
- Build Command: automatico de Vercel o `npm run build`
- Output Directory: automatico (`.next`)

## Variables de entorno

Configura la variable de Astra en `Production` y en `Preview` si vas a probar previews:

- `OPENAI_API_KEY`: llave privada de OpenAI. Debe estar disponible solo en el servidor; no uses prefijos `NEXT_PUBLIC_`.
- `OPENAI_MODEL`: opcional; por defecto `gpt-6.2-astra`.

- `OPENCLINIC_CLINIC_IDS` y `OPENCLINIC_CLINICS_JSON`: opcionales para sedes iniciales/demo; las nuevas solicitudes de clínica y sedes aprobadas se guardan en Firestore.
- `NEXT_PUBLIC_FIREBASE_*`: configuracion web de Firebase Auth.
- `FIREBASE_*`: credenciales de Firebase Admin para verificar tokens.
- `OPENCLINIC_STATE_STORE`: usa `firestore` en produccion para persistir el estado central.
- `OPENCLINIC_STATE_COLLECTION` y `OPENCLINIC_STATE_DOCUMENT`: ubicacion del documento Firestore; por defecto `openclinic/central-state`.

Guia de Firebase: [firebase-auth.md](firebase-auth.md).

Para activar registro publico, habilita Email/Password y Google en Firebase Authentication y agrega el dominio publicado a Authorized domains. Las solicitudes de clínica requieren aprobación de `platform-admin`; los pacientes verifican su correo y solo reciben acceso a cada expediente después de aceptar una invitación.

## Comandos CLI

Desde la raiz del monorepo:

```bash
npm install
npm run build
npm i -g vercel
vercel login
vercel link --repo
vercel env pull apps/web/.env.local
vercel --cwd apps/web
vercel --cwd apps/web --prod
```

Si Vercel pregunta por directorio, selecciona `apps/web`.

## Flujo Astra despues del deploy

1. Usuario entra al dominio de Vercel.
2. La API central valida Firebase y crea una tarea en `/api/tasks`.
3. La funcion de Vercel envia contexto limitado a la Responses API de OpenAI usando `OPENAI_API_KEY`.
4. Astra devuelve un resumen estructurado; la Web App guarda trazabilidad en Firestore.
5. Los reportes medicos y comunicaciones siguen requiriendo aprobacion humana.

La llave de OpenAI nunca debe configurarse como variable `NEXT_PUBLIC_*` ni enviarse al navegador.

Vercel Hobby es gratuito dentro de sus limites, pero esta destinado a proyectos personales/no comerciales. Para ofrecer OpenClinic como servicio comercial a clinicas, confirma el plan de Vercel permitido para ese uso. Las llamadas a OpenAI se cobran aparte por uso.

Las instrucciones libres pueden contener texto clinico; la API envia esa instruccion a OpenAI, aunque el contexto estructurado omite nombres, contactos, recetas y notas de pacientes. No uses datos reales hasta que la clinica apruebe el tratamiento por un proveedor externo y revise privacidad, retencion y contratos.

## Persistencia central

La Web App guarda pacientes, medicos, citas, caja, tareas y reportes en Firestore cuando Firebase Admin esta configurado. Antes de publicar, crea Firestore Database en el proyecto Firebase y verifica que Vercel tenga `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` y `OPENCLINIC_STATE_STORE=firestore`.

En desarrollo sin credenciales Firebase Admin, la app conserva el fallback de memoria para demos rapidas.
