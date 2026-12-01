# Firebase Auth por clinica

La Web App usa Firebase Auth para iniciar sesion y Firebase Admin para verificar cada request del backend. El cliente obtiene un ID token y las APIs de Next.js lo validan antes de consultar o modificar datos de la clinica.

## 1. Crear Firebase

1. Crea un proyecto en Firebase.
2. En Authentication, habilita `Email/Password`.
3. En Firestore Database, crea una base en modo produccion para persistir pacientes, medicos, citas, caja y reportes.
4. Crea una Web App dentro del proyecto.
5. Copia la configuracion web a las variables `NEXT_PUBLIC_FIREBASE_*`.

## 2. Variables en Vercel

Cliente:

```bash
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

Servidor:

```bash
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
FIREBASE_DEFAULT_CLINIC_ID=clinic-san-jose
```

La `FIREBASE_PRIVATE_KEY` debe quedar en una sola variable. Si viene con saltos de linea escapados, usa `\n`.

Persistencia:

```bash
OPENCLINIC_STATE_STORE=firestore
OPENCLINIC_STATE_COLLECTION=openclinic
OPENCLINIC_STATE_DOCUMENT=central-state
```

La app guarda el estado central en Firestore usando Firebase Admin. Si las credenciales `FIREBASE_*` no existen, desarrollo local cae a memoria; en produccion, configura Firestore para que los registros nuevos no se pierdan entre reinicios o redeploys.

## 3. Registro de clinicas

Configura `OPENCLINIC_CLINIC_IDS` con IDs separados por comas. Para personalizar los nombres y regiones, usa `OPENCLINIC_CLINICS_JSON`:

```json
{
  "clinic-san-jose": { "name": "Clinica San Jose", "region": "Costa Rica" },
  "clinic-escazu": { "name": "Clinica Escazu", "region": "Costa Rica" }
}
```

## 4. Claims de usuario

Cada usuario necesita claims para saber que clinicas puede ver:

```json
{
  "role": "clinic-admin",
  "clinicIds": ["clinic-san-jose"],
  "allClinics": false
}
```

Para un usuario con acceso a todo:

```json
{
  "role": "platform-admin",
  "clinicIds": ["clinic-san-jose", "clinic-escazu"],
  "allClinics": true
}
```

Puedes asignarlos con:

```bash
npm run firebase:claims --workspace apps/web -- usuario@clinica.com clinic-san-jose clinic-admin
npm run firebase:claims --workspace apps/web -- admin@infiniti-ia.com clinic-san-jose,clinic-escazu platform-admin
```

El usuario debe cerrar sesion y volver a entrar para recibir claims nuevos.

## 5. Modo local

Para pruebas sin Firebase, puedes activar temporalmente:

```bash
FIREBASE_AUTH_DISABLED=true
NEXT_PUBLIC_FIREBASE_AUTH_DISABLED=true
```

No uses esa variable en produccion.
