import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  authDomain?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.join(__dirname, 'firebase-applet-config.json');
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseConfig();
const hasProvisionedProject =
  Boolean(firebaseConfig.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id';

const adminApp = hasProvisionedProject
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId })
  : null;

const ADMIN_EMAILS = new Set([
  'dineshkrishnapradeep@gmail.com',
  '22b21a4235@kietgroup.com',
]);

interface NominatimAddress {
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  village?: string;
  town?: string;
  city?: string;
  county?: string;
  state_district?: string;
  postcode?: string;
}

interface NominatimItem {
  place_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  address?: NominatimAddress;
}

interface PostcodeLookupResult {
  postcode: string;
  latitude: number;
  longitude: number;
  admin_district?: string;
  admin_ward?: string;
  parish?: string;
  region?: string;
}

function mapNominatimPlace(item: NominatimItem) {
  const addr = item.address || {};
  const city =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.county ||
    addr.state_district ||
    'United Kingdom';
  const primaryName =
    item.name ||
    addr.neighbourhood ||
    addr.suburb ||
    addr.quarter ||
    addr.road ||
    addr.postcode ||
    city;
  const areaParts = [
    addr.road && addr.road !== primaryName ? addr.road : '',
    addr.suburb && addr.suburb !== primaryName ? addr.suburb : '',
    addr.county && addr.county !== city ? addr.county : '',
    addr.postcode || '',
  ].filter(Boolean);
  const fallbackArea = item.display_name
    .split(',')
    .slice(1, 4)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');

  return {
    id: `osm-${item.place_id}`,
    name: primaryName,
    area: areaParts.length > 0 ? areaParts.join(', ') : fallbackArea || 'United Kingdom',
    city,
    postcode: addr.postcode,
    lat: Number.parseFloat(item.lat),
    lng: Number.parseFloat(item.lon),
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ZifilyServiceMarketplace/1.0 (https://zifily.app)',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'zifily-backend',
      projectId: firebaseConfig.projectId || null,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || '(default)',
      authReady: Boolean(adminApp),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/auth/session', async (req, res) => {
    if (!adminApp) {
      res.status(503).json({ valid: false, error: 'Firebase project is not configured.' });
      return;
    }
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const bodyToken =
      typeof (req.body as { idToken?: unknown } | undefined)?.idToken === 'string'
        ? String((req.body as { idToken: string }).idToken).trim()
        : '';
    const idToken = bearerToken || bodyToken;

    if (!idToken) {
      res.status(401).json({ valid: false, error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const decoded = await getAuth(adminApp).verifyIdToken(idToken);
      const email = typeof decoded.email === 'string' ? decoded.email.toLowerCase() : '';
      const emailVerified = Boolean(decoded.email_verified);
      const signInProvider = decoded.firebase?.sign_in_provider || 'password';
      const isVerifiedOrGoogle = emailVerified || signInProvider === 'google.com';

      res.json({
        valid: true,
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified,
        signInProvider,
        isVerifiedOrGoogle,
        isAdmin: emailVerified && ADMIN_EMAILS.has(email),
      });
    } catch {
      res.status(401).json({ valid: false, error: 'Invalid or expired Firebase ID token.' });
    }
  });

  app.get('/api/places/search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQuery.length < 2 || rawQuery.length > 120) {
      res.json({ results: [] });
      return;
    }

    const compactPostcode = rawQuery.replace(/\s+/g, '').toUpperCase();
    const looksLikeUkPostcode = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compactPostcode);

    const [postcodeRes, nominatimRes] = await Promise.all([
      looksLikeUkPostcode
        ? fetchJsonWithTimeout<{ status: number; result?: PostcodeLookupResult }>(
            `https://api.postcodes.io/postcodes/${encodeURIComponent(compactPostcode)}`
          )
        : Promise.resolve(null),
      fetchJsonWithTimeout<NominatimItem[]>(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=gb&limit=10&q=${encodeURIComponent(
          rawQuery
        )}`
      ),
    ]);

    const results: Array<{
      id: string;
      name: string;
      area: string;
      city: string;
      postcode?: string;
      lat: number;
      lng: number;
    }> = [];

    if (postcodeRes?.status === 200 && postcodeRes.result) {
      const pc = postcodeRes.result;
      const city = pc.admin_district || pc.region || 'United Kingdom';
      const ward = pc.admin_ward || pc.parish || pc.postcode;
      results.push({
        id: `ukpc-${pc.postcode.replace(/\s+/g, '')}`,
        name: `${pc.postcode} · ${ward}`,
        area: [pc.parish, pc.admin_ward, pc.region].filter(Boolean).join(', ') || city,
        city,
        postcode: pc.postcode,
        lat: pc.latitude,
        lng: pc.longitude,
      });
    }

    if (Array.isArray(nominatimRes)) {
      for (const item of nominatimRes) {
        const mapped = mapNominatimPlace(item);
        if (Number.isFinite(mapped.lat) && Number.isFinite(mapped.lng)) {
          results.push(mapped);
        }
      }
    }

    res.json({ results: results.slice(0, 12) });
  });

  app.get('/api/places/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ result: null, error: 'Invalid coordinates.' });
      return;
    }

    const item = await fetchJsonWithTimeout<NominatimItem>(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}`
    );

    if (!item || !item.address) {
      res.json({ result: null });
      return;
    }

    const mapped = mapNominatimPlace(item);
    res.json({
      result: {
        ...mapped,
        id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
        lat,
        lng,
      },
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Zifily server running on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Zifily server:', err);
  process.exit(1);
});
