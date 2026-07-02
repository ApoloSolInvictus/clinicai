import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const demoUsers = [
  ["1@7openclinic.com", "clinic-admin"],
  ["2@7openclinic.com", "medico"],
  ["3@7openclinic.com", "cajera"],
  ["4@7openclinic.com", "contador"],
  ["5@7openclinic.com", "recepcion"]
];

const clinicIds = (process.argv[2] ?? "clinic-san-jose")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;

if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
  console.error("Faltan FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL o FIREBASE_PRIVATE_KEY.");
  process.exit(1);
}

if (!getApps().length) {
  initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
    })
  });
}

const auth = getAuth();
const results = [];

for (const [email, role] of demoUsers) {
  const user = await auth.getUserByEmail(email);
  const allClinics = role === "platform-admin" || role === "super-admin";
  await auth.setCustomUserClaims(user.uid, { role, clinicIds, allClinics });
  results.push({ uid: user.uid, email, role, clinicIds, allClinics });
}

console.log(JSON.stringify(results, null, 2));
