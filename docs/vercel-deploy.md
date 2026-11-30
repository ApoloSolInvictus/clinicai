# Deploy en Vercel

Esta Web App se despliega como proyecto Next.js dentro del monorepo. Astra usa la API de OpenAI desde funciones de Vercel. El nodo Docker queda opcional para sincronizacion con sistemas de cada clinica.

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

Las variables de Firebase Auth/Admin y persistencia siguen siendo necesarias para Login y Firestore. Estas variables solo son necesarias si mantienes conectado un nodo local:

- `LOCAL_NODE_URL`: URL publica y segura del nodo local de la clinica, por ejemplo `https://clinic-san-jose.node` cuando hay tunel/proxy TLS. No uses `localhost` en Vercel.
- `LOCAL_NODE_TOKEN`: token compartido para enviar tareas al nodo local.
- `CLINIC_NODE_IDS`: lista separada por comas para publicar clinicas conocidas, por ejemplo `clinic-san-jose,clinic-escazu`.
- `CLINIC_NODE_URL_TEMPLATE`: plantilla general para construir el dominio de cada nodo. Usa `https://{clinicSlug}.nodes.tu-dominio.com` en produccion o `http://{clinicSlug}.node:8787` solo en desarrollo local.
- `CLINIC_NODE_BASE_DOMAIN`: dominio base comercial para nodos por clinica. En OpenClinic usa `node.7openclinic.com`, lo que genera `https://{clinicSlug}.node.7openclinic.com`.
- `CLINIC_NODE_PUBLIC_URL_TEMPLATE`: override publico con prioridad sobre JSON y plantilla local. Util para Vercel, por ejemplo `https://{clinicSlug}.nodes.tu-dominio.com` o un tunel temporal `https://abc.trycloudflare.com`.
- `CLINIC_NODE_CONFIG_JSON`: overrides multi-clinica con URL, nombre o token por Docker local.
- `CLOUDFLARE_ACCESS_CLIENT_ID` y `CLOUDFLARE_ACCESS_CLIENT_SECRET`: Service Token de Cloudflare Access para proteger `*.node.7openclinic.com`.
- `NEXT_PUBLIC_FIREBASE_*`: configuracion web de Firebase Auth.
- `FIREBASE_*`: credenciales de Firebase Admin para verificar tokens.
- `OPENCLINIC_STATE_STORE`: usa `firestore` en produccion para persistir el estado central.
- `OPENCLINIC_STATE_COLLECTION` y `OPENCLINIC_STATE_DOCUMENT`: ubicacion del documento Firestore; por defecto `openclinic/central-state`.

Para una demo rapida, `LOCAL_NODE_URL` puede apuntar a un tunel HTTPS temporal hacia `http://localhost:8787`. Para desarrollo local con archivo hosts, usa `http://clinic-san-jose.node:8787`. Para produccion, usa un dominio publico por clinica, VPN, mTLS, Cloudflare Tunnel, Tailscale Funnel, reverse proxy seguro o un modelo de pull donde el nodo local consulte tareas salientes. Si configuras `clinic-san-jose.node` sin protocolo, la app lo normaliza a `https://clinic-san-jose.node`, lo cual requiere que exista un listener HTTPS en 443.

Para el dominio actual de OpenClinic, configura:

```bash
CLINIC_NODE_BASE_DOMAIN=node.7openclinic.com
```

Si Vercel sigue mostrando `http://clinic-san-jose.node:8787`, revisa `CLINIC_NODE_CONFIG_JSON`: un JSON viejo puede estar sobreescribiendo la plantilla. Para una correccion rapida, define `CLINIC_NODE_PUBLIC_URL_TEMPLATE=https://{clinicSlug}.node.7openclinic.com`; esa variable tiene prioridad.

Puedes validar que Vercel tomo la variable con:

```text
/api/node-config?clinicId=clinic-san-jose
```

Debe mostrar `cloudRuntime: true`, `hasBaseDomain: true` o `hasPublicTemplate: true`, `hasCloudflareAccess: true` y un `nodeUrl` HTTPS publico. Si `nodeUrl` sigue siendo `http://clinic-san-jose.node:8787`, la variable no quedo aplicada al entorno correcto o falta redeploy.

Guia de Firebase: [firebase-auth.md](firebase-auth.md).
Guia Cloudflare/nodos: [cloudflare-node-domain.md](cloudflare-node-domain.md).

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

El nodo local no participa en las ejecuciones de Astra. La llave de OpenAI nunca debe configurarse como variable `NEXT_PUBLIC_*` ni enviarse al navegador.

Vercel Hobby es gratuito dentro de sus limites, pero esta destinado a proyectos personales/no comerciales. Para ofrecer OpenClinic como servicio comercial a clinicas, confirma el plan de Vercel permitido para ese uso. Las llamadas a OpenAI se cobran aparte por uso.

Las instrucciones libres pueden contener texto clinico; la API envia esa instruccion a OpenAI, aunque el contexto estructurado omite nombres, contactos, recetas y notas de pacientes. No uses datos reales hasta que la clinica apruebe el tratamiento por un proveedor externo y revise privacidad, retencion y contratos.

## Persistencia central

La Web App guarda pacientes, medicos, citas, caja, tareas y reportes en Firestore cuando Firebase Admin esta configurado. Antes de publicar, crea Firestore Database en el proyecto Firebase y verifica que Vercel tenga `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` y `OPENCLINIC_STATE_STORE=firestore`.

En desarrollo local sin credenciales Firebase Admin, la app conserva el fallback de memoria para demos rapidas.
