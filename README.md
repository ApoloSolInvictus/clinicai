# Lux Aeterna Clinical AI

OpenClinic es una Web App Next.js para Vercel con Astra GPT mediante la API de OpenAI. El nodo Docker por clinica queda opcional para conectores y sincronizacion local.

## Arquitectura

- `apps/web`: dashboard central, API de tareas, reportes y funciones server-side para Vercel.
- `apps/web/lib/astra.ts`: cliente server-side de la Responses API; usa `OPENAI_API_KEY` y `OPENAI_MODEL`.
- `services/local-node`: servicio Docker opcional por cliente/clinica para conectores y eventos locales.
- `ops/openclaw-runner`: integracion local heredada; no participa en las ejecuciones de Astra.
- `docker-compose.yml`: levanta el nodo local para probar el flujo antes de publicar en GitHub o Vercel.

## Probar localmente

```bash
npm install
npm run dev
```

La Web App queda normalmente en `http://localhost:3000` o `http://localhost:3001` si el puerto 3000 esta ocupado. El nodo local queda en `http://localhost:8787`.

Si tienes Docker instalado:

```bash
docker compose up --build local-node
npm run dev:web
```

## Variables

Copia `.env.example` a `.env.local` para la Web App o a `.env` para Compose segun el entorno.

Para Vercel configura `OPENAI_API_KEY` como secreto y, opcionalmente, `OPENAI_MODEL=gpt-6.2-astra`. No uses `NEXT_PUBLIC_OPENAI_API_KEY`. Las tareas de la Web App se procesan desde Vercel con la Responses API y `store: false`.

Para desarrollo local con alias `.node`, `CLINIC_NODE_URL_TEMPLATE` puede usar `http://{clinicSlug}.node:8787`; cada clinica nueva hereda su URL desde el id, por ejemplo `clinic-san-jose` queda en `http://clinic-san-jose.node:8787`. En Vercel o produccion, configura `CLINIC_NODE_BASE_DOMAIN=node.7openclinic.com` para que cada perfil use `https://{clinicSlug}.node.7openclinic.com`. `CLINIC_NODE_CONFIG_JSON` queda solo para overrides por clinica, como tokens, nombres o URLs especiales.

## Flujo Astra

1. La Web App central crea una tarea de automatizacion.
2. `/api/tasks` valida la sesion Firebase y el acceso a la clinica.
3. Vercel prepara contexto operativo acotado y redacta identificadores directos antes de llamar a Astra.
4. Astra devuelve JSON con resumen, acciones, alertas y siguiente paso; la API persiste la tarea en Firestore.
5. Ningun correo, WhatsApp, receta, aprobacion medica o pago se ejecuta sin el flujo humano correspondiente.

## Automatizaciones Astra

Las plantillas de la Web App se procesan con instrucciones del lado del servidor para:

- `agenda`: audita citas, conflictos, horarios medicos y recordatorios.
- `correos`: prepara borradores Email/WhatsApp para revision humana.
- `contabilidad`: prepara cierres diario, semanal o mensual en colones, con gastos, facturas y honorarios medicos.
- `historial`: prepara reportes, recetas e indicaciones bloqueando envio hasta firma medica.
- `gestion-local`: revisa personal, turnos, inventario y alertas internas.
- `sync`: compacta eventos locales para sincronizacion central.

## Modulos operativos

La version con login incluye `Dashboard`, `Agenda`, `Pacientes`, `Medicos`, `Caja`, `Reportes`, `Automatizaciones` y `Configuracion`. Cada modulo lee datos filtrados por clinica y las plantillas envian tareas a Astra en Vercel.

## Produccion

La API de OpenAI se factura por uso aunque el sitio se aloje en un plan gratuito. El nodo local solo es necesario si se activan integraciones locales; Astra funciona desde Vercel.

Las instrucciones libres pueden incluir texto clinico y se envian a OpenAI para generar el borrador solicitado. Antes de usar datos reales de pacientes, la clinica debe aprobar el uso de un proveedor externo y revisar sus requisitos de privacidad, retencion y contratos. El sistema no envia correos, WhatsApp, recetas, aprobaciones medicas ni pagos por Astra.

Guia de deploy: [docs/vercel-deploy.md](docs/vercel-deploy.md).
Guia de Firebase Auth: [docs/firebase-auth.md](docs/firebase-auth.md).
Guia Cloudflare/nodos: [docs/cloudflare-node-domain.md](docs/cloudflare-node-domain.md).
