# OpenClinic

Aplicacion clinica multi-clinica con Next.js, Firebase Auth/Firestore y Astra GPT via OpenAI Responses API en Vercel. Las ejecuciones de la Web App son completamente centralizadas.

## Desarrollo

```bash
npm install
npm run dev
```

Para ejecutar tareas con Astra en desarrollo, configura `OPENAI_API_KEY` en `apps/web/.env.local`. No guardes la llave en el repositorio ni uses un nombre `NEXT_PUBLIC_*`.

## Configuracion

- `OPENAI_API_KEY`: llave privada para las funciones server-side.
- `OPENAI_MODEL`: modelo opcional; predeterminado `gpt-6.2-astra`.
- `NEXT_PUBLIC_FIREBASE_*` y `FIREBASE_*`: autenticacion, Firestore y Storage.

El registro publico admite cuentas de clinica (sujetas a aprobacion de plataforma) y pacientes. Los pacientes acceden unicamente a expedientes vinculados por invitacion aceptada, con correo verificado y documento coincidente. El catalogo de clinicas registradas se persiste en Firestore.

## Flujo Astra

1. `/api/tasks` valida Firebase y el acceso del usuario a la clinica.
2. Vercel prepara el contexto de la tarea y llama a la Responses API usando la llave del servidor.
3. Astra devuelve un resultado estructurado para revision dentro de OpenClinic.
4. Los documentos medicos requieren aprobacion humana; Astra no envia recetas, correos, WhatsApp ni pagos por si sola.

Las instrucciones libres pueden incluir texto clinico y se envian a OpenAI. Antes de usar datos reales, cada clinica debe aprobar el proveedor y revisar privacidad, retencion y contratos. Las llamadas de OpenAI se cobran por uso.

Guia de deploy: [docs/vercel-deploy.md](docs/vercel-deploy.md).
Guia de Firebase Auth: [docs/firebase-auth.md](docs/firebase-auth.md).
