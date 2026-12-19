// Firebase Cloud Functions: konektor ClimbPhone dla Claude (serwer MCP).
// Adres po wdrożeniu: https://europe-central2-climbphone-93114.cloudfunctions.net/mcp
// Sekrety (ustawia użytkownik, nie trafiają do repozytorium):
//   MCP_TOKEN – token, który Claude wysyła w nagłówku Authorization: Bearer …
//   MCP_UID   – uid konta Google w Firebase (Authentication → Users), czyje dane udostępniamy.
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { handle } from './server.js';
import { firestoreStore } from './store.js';

const MCP_TOKEN = defineSecret('MCP_TOKEN');
const MCP_UID = defineSecret('MCP_UID');

initializeApp();
let store = null;

export const mcp = onRequest({
  region: 'europe-central2',
  secrets: [MCP_TOKEN, MCP_UID],
  memory: '256MiB',
  maxInstances: 2,
  timeoutSeconds: 60,
  cors: false,
}, async (req, res) => {
  store ||= firestoreStore(getFirestore(), FieldValue, MCP_UID.value());
  await handle(req, res, { store, token: MCP_TOKEN.value() });
});
