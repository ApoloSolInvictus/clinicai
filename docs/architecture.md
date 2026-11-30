# Arquitectura OpenClinic con Astra

## Modelo actual

La Web App Next.js valida Firebase Auth, aplica el acceso por clinica y ejecuta las tareas de Astra desde una funcion server-side en Vercel. El nodo Docker es opcional y solo se usa para conectores/sincronizacion local; no se necesita OpenClaw para las automatizaciones web.

## Flujo de tarea

```mermaid
sequenceDiagram
  participant User as Usuario autenticado
  participant App as Web App
  participant API as API Vercel
  participant DB as Firestore
  participant Astra as OpenAI Responses API

  User->>App: Ejecutar tarea
  App->>API: POST /api/tasks + Firebase ID token
  API->>API: Comprueba clinica, minimiza contexto y redacta identificadores
  API->>Astra: Responses API con OPENAI_API_KEY
  Astra-->>API: JSON con resumen, acciones y aprobaciones pendientes
  API->>DB: Persiste tarea y auditoria
  API-->>App: Resultado para revision humana
```

## Seguridad y aprobaciones

- `OPENAI_API_KEY` existe solo en el entorno server-side de Vercel. Nunca uses `NEXT_PUBLIC_OPENAI_API_KEY`.
- El contexto estructurado omite contactos, notas, recetas, texto de reportes y referencias de pago; los identificadores directos conocidos se redactan antes de llamar al modelo.
- Las instrucciones libres se envian a OpenAI para realizar la tarea. La clinica debe revisar privacidad, retencion, contratos y autorizacion antes de usar datos reales de pacientes.
- Astra no aprueba ni firma documentos, envia mensajes o realiza pagos. Esas acciones requieren flujos humanos independientes.

## Integracion local heredada

`services/local-node` y `ops/openclaw-runner` permanecen en el repositorio para pruebas/conectores heredados. No forman parte de las ejecuciones Astra de la Web App.
