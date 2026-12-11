import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    cachedConfig = {
      projectId: parsed.projectId || process.env.FIREBASE_PROJECT_ID || '',
      apiKey: parsed.apiKey || '',
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
    };
    return cachedConfig;
  } catch {
    cachedConfig = {
      projectId: process.env.FIREBASE_PROJECT_ID || '',
      apiKey: '',
      firestoreDatabaseId: '(default)',
    };
    return cachedConfig;
  }
}

function baseDocumentsUrl(): string {
  const cfg = getFirebaseAppletConfig();
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents`;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('integerValue' in v) return Number(v.integerValue ?? 0);
  if ('doubleValue' in v) return Number(v.doubleValue ?? 0);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] } | undefined)?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields;
    if (!fields) return {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

export function encodeFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export async function getFirestoreDocRest(
  collectionPath: string,
  docId: string,
  idToken?: string
): Promise<Record<string, unknown> | null> {
  const cfg = getFirebaseAppletConfig();
  if (!cfg.projectId) return null;

  const url = `${baseDocumentsUrl()}/${collectionPath}/${encodeURIComponent(docId)}${
    !idToken && cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : ''
  }`;

  const headers: Record<string, string> = {};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  try {
    const resp = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (resp.status === 404 || resp.status === 403 || !resp.ok) {
      return null;
    }
    const json = (await resp.json()) as { fields?: Record<string, unknown> };
    if (!json.fields) return null;
    const decoded: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(json.fields)) {
      decoded[k] = decodeFirestoreValue(v);
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function upsertFirestoreDocWithServerTimeRest(
  collectionPath: string,
  docId: string,
  fields: Record<string, unknown>,
  serverTimestampFields: string[],
  idToken: string
): Promise<boolean> {
  const cfg = getFirebaseAppletConfig();
  if (!cfg.projectId || !idToken) return false;

  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId || '(default)'}/documents/${collectionPath}/${docId}`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents:commit`;

  const encodedFields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && !serverTimestampFields.includes(k)) {
      encodedFields[k] = encodeFirestoreValue(v);
    }
  }

  const fieldTransforms = serverTimestampFields.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME',
  }));

  try {
    const resp = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: encodedFields,
            },
            ...(fieldTransforms.length > 0
              ? { updateTransforms: fieldTransforms }
              : {}),
          },
        ],
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}
