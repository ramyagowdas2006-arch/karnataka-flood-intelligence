/**
 * Karnataka Flood & Seismic Intelligence - Express + Vite Full-Stack Entry Point (Port 3000)
 * Serves the React/Vite frontend and provides /api/* endpoints backed by
 * Python processors + SQLite (backend/disaster_intelligence.db), or proxies to FastAPI
 * when FASTAPI_URL is configured.
 */

import express, { Request, Response, NextFunction } from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { KARNATAKA_DISTRICTS } from './src/data/karnatakaDistricts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const configuredSecret = (process.env.SECRET_KEY || process.env.JWT_SECRET || '').trim();
if (!configuredSecret && process.env.NODE_ENV === 'production') {
  console.warn('[Security] SECRET_KEY env var not set; using ephemeral per-process runtime key.');
}
const JWT_SECRET = configuredSecret || crypto.randomBytes(32).toString('hex');
const JWT_ALGORITHM = (process.env.ALGORITHM || 'HS256') as jwt.Algorithm;
const ACCESS_TOKEN_EXPIRE_MINUTES = Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 30);
const FASTAPI_URL = process.env.FASTAPI_URL || '';
const BRIDGE_SCRIPT = path.join(__dirname, 'backend', 'sqlite_bridge.py');
const hospitalDirectoryCache = new Map<
  string,
  { expiresAt: number; response: Record<string, unknown> }
>();

interface JwtUserPayload {
  sub: string;
  uid: number;
  role: string;
  name: string;
  assigned_district?: string | null;
  is_demo?: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: JwtUserPayload;
}

function runPythonBridge(command: string, payload: Record<string, unknown> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const serialized = JSON.stringify(payload);
    const pythonCommand = process.platform === 'win32' ? 'py' : 'python3';
    const pythonArgs =
      process.platform === 'win32'
        ? ['-3', BRIDGE_SCRIPT, command, '--stdin']
        : [BRIDGE_SCRIPT, command, '--stdin'];
    const child = execFile(
      pythonCommand,
      pythonArgs,
      { cwd: __dirname, timeout: 15000, maxBuffer: 5 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr || error.message));
          return;
        }
        try {
          const parsed = JSON.parse(stdout.trim() || '{}');
          resolve(parsed);
        } catch (parseErr: any) {
          reject(new Error(`Bridge JSON parse failed: ${parseErr.message}`));
        }
      }
    );
    if (child.stdin) {
      child.stdin.write(serialized);
      child.stdin.end();
    }
  });
}

function authenticateJwt(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ detail: 'Missing Bearer JWT token' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] }) as JwtUserPayload;
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ detail: 'Invalid or expired JWT token' });
  }
}

function isStateOperatorRole(role?: string): boolean {
  return role === 'State Operator' || role === 'Administrator' || role === 'Monitoring operator';
}

function requireOperatorOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const role = req.authUser?.role || '';
  if (!isStateOperatorRole(role)) {
    res.status(403).json({ detail: 'Authorized State Operator, Monitoring operator, or Administrator role required.' });
    return;
  }
  next();
}

function requireOperatorOrVolunteer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const role = req.authUser?.role || '';
  if (!isStateOperatorRole(role) && role !== 'District Volunteer') {
    res.status(403).json({ detail: 'Viewer accounts have read-only public access and cannot view private operations or submit reports.' });
    return;
  }
  next();
}

function resolveCanonicalDistrictParam(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
  const aliases: Record<string, string> = {
    davangere: 'Davanagere',
    'bangalore urban': 'Bengaluru Urban',
    'bangalore rural': 'Bengaluru Rural',
    mysore: 'Mysuru',
    belgaum: 'Belagavi',
    bellary: 'Ballari',
    bijapur: 'Vijayapura',
    gulbarga: 'Kalaburagi',
    shimoga: 'Shivamogga',
    tumkur: 'Tumakuru',
    chikmagalur: 'Chikkamagaluru',
    chickballapur: 'Chikkaballapura',
  };
  return aliases[cleaned] || raw.trim();
}

function validateOutboundWebhookUrl(rawUrl: string): { ok: boolean; reason?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return { ok: false, reason: 'Only HTTPS webhook URLs are permitted.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, reason: 'Private or loopback network destinations are blocked (SSRF guard).' };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Malformed webhook URL.' };
  }
}

function getProviderReadiness() {
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const smsConfigured = Boolean(process.env.SMS_API_URL && process.env.SMS_API_KEY);
  const rawWebhook = (process.env.ALERT_WEBHOOK_URL || '').trim();
  const webhookCheck = rawWebhook ? validateOutboundWebhookUrl(rawWebhook) : { ok: false };
  return {
    email: {
      configured: smtpConfigured,
      label: 'Email (SMTP)',
      status: smtpConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: smtpConfigured
        ? `SMTP host configured on server (${process.env.SMTP_PORT || '587'}).`
        : 'Server SMTP_HOST / SMTP_USER / SMTP_PASS credentials are not configured.',
    },
    sms: {
      configured: smsConfigured,
      label: 'SMS Gateway',
      status: smsConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: smsConfigured
        ? 'Server SMS gateway API endpoint and credentials configured.'
        : 'Server SMS_API_URL / SMS_API_KEY credentials are not configured.',
    },
    webhook: {
      configured: Boolean(rawWebhook && webhookCheck.ok),
      label: 'CAP / Official Webhook',
      status: rawWebhook && webhookCheck.ok ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: rawWebhook
        ? webhookCheck.ok
          ? 'Validated HTTPS webhook endpoint configured on server.'
          : `Webhook blocked: ${webhookCheck.reason}`
        : 'Server ALERT_WEBHOOK_URL is not configured.',
    },
  };
}

async function createServerApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  // Optional proxy to external FastAPI server if FASTAPI_URL is explicitly configured
  if (FASTAPI_URL) {
    app.use('/api', async (req: Request, res: Response) => {
      try {
        const target = `${FASTAPI_URL.replace(/\/$/, '')}/api${req.url}`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (req.headers.authorization) {
          headers.Authorization = req.headers.authorization;
        }
        const upstream = await fetch(target, {
          method: req.method,
          headers,
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body),
        });
        const text = await upstream.text();
        res.status(upstream.status).type('application/json').send(text);
      } catch (err: any) {
        res.status(502).json({ detail: `FastAPI proxy error: ${err.message}` });
      }
    });
  } else {
    // Health endpoint
    app.get('/api/health', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('health');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ status: 'error', detail: err.message });
      }
    });

    // JWT Auth: Login
    app.post('/api/auth/login', async (req: Request, res: Response) => {
      try {
        const result = await runPythonBridge('auth_login', req.body || {});
        if (result.error) {
          res.status(result.status_code || 401).json({ detail: result.error });
          return;
        }
        const user = result.user;
        const token = jwt.sign(
          {
            sub: user.email,
            uid: user.id,
            role: user.role,
            name: user.full_name,
            assigned_district: user.assigned_district || null,
            is_demo: Boolean(user.is_demo),
          },
          JWT_SECRET,
          { algorithm: JWT_ALGORITHM, expiresIn: ACCESS_TOKEN_EXPIRE_MINUTES * 60 }
        );
        res.json({
          access_token: token,
          token_type: 'bearer',
          expires_in: ACCESS_TOKEN_EXPIRE_MINUTES * 60,
          user,
        });
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // JWT Auth: Register
    app.post('/api/auth/register', async (req: Request, res: Response) => {
      try {
        const result = await runPythonBridge('auth_register', req.body || {});
        if (result.error) {
          res.status(result.status_code || 400).json({ detail: result.error });
          return;
        }
        const user = result.user;
        const token = jwt.sign(
          {
            sub: user.email,
            uid: user.id,
            role: user.role,
            name: user.full_name,
            assigned_district: user.assigned_district || null,
            is_demo: Boolean(user.is_demo),
          },
          JWT_SECRET,
          { algorithm: JWT_ALGORITHM, expiresIn: ACCESS_TOKEN_EXPIRE_MINUTES * 60 }
        );
        res.status(201).json({
          access_token: token,
          token_type: 'bearer',
          expires_in: ACCESS_TOKEN_EXPIRE_MINUTES * 60,
          user,
        });
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // JWT Auth: Me
    app.get('/api/auth/me', authenticateJwt, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const result = await runPythonBridge('auth_me', { email: req.authUser?.sub });
        if (result.error) {
          res.status(result.status_code || 404).json({ detail: result.error });
          return;
        }
        res.json(result.user);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // Telemetry endpoints
    app.get('/api/telemetry/rainfall', async (req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('telemetry_rainfall', {
          district: typeof req.query.district === 'string' ? req.query.district : undefined,
        });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.get('/api/telemetry/rivers', async (req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('telemetry_rivers', {
          district: typeof req.query.district === 'string' ? req.query.district : undefined,
        });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // Reservoir summary endpoint
    app.get('/api/reservoirs/summary', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('reservoirs_summary');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // Weather Open-Meteo endpoints
    app.get('/api/weather/live', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('weather_live');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/weather/sync', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('weather_sync');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // USGS Earthquake SQLite endpoints
    app.get('/api/earthquakes/recent', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('earthquakes_recent');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/earthquakes/sync', async (req: Request, res: Response) => {
      try {
        const radiusKm = Number(req.query.radius_km || req.body?.radius_km || 750);
        const minMag = Number(req.query.min_magnitude || req.body?.min_magnitude || 1.5);
        const data = await runPythonBridge('earthquakes_sync', {
          radius_km: radiusKm,
          min_magnitude: minMag,
        });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // Hydrological Risk Logs (GET public, POST JWT-protected)
    app.get('/api/risk-logs', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('risk_logs_list');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/risk-logs', authenticateJwt, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const evaluatedBy = `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role || 'Operator'})`;
        const data = await runPythonBridge('risk_logs_create', {
          ...(req.body || {}),
          evaluated_by: evaluatedBy,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // Smart Alert & Public Notification System endpoints
    app.get('/api/alerts', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('alerts_list');
        res.json({ ...data, providers: getProviderReadiness() });
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.get('/api/alerts/providers', (_req: Request, res: Response) => {
      res.json(getProviderReadiness());
    });

    app.post('/api/alerts', async (req: Request, res: Response) => {
      try {
        const candidates = Array.isArray(req.body?.candidates)
          ? req.body.candidates
          : req.body
          ? [req.body]
          : [];
        const actor = String(req.body?.actor || 'Alert Engine');
        const data = await runPythonBridge('alerts_create_candidates', { candidates, actor });
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/alerts/:id/verify', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const actor = `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`;
        const data = await runPythonBridge('alerts_verify', {
          id,
          decision: req.body?.decision || 'APPROVE',
          note: req.body?.note || '',
          actor,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/alerts/:id/resolve', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const actor = `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`;
        const data = await runPythonBridge('alerts_resolve', {
          id,
          note: req.body?.note || '',
          actor,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/alerts/:id/dispatch', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const testSimulation = Boolean(req.body?.test_simulation);
        const actor = `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`;
        const found = await runPythonBridge('alerts_get', { id });
        if (found.error || !found.alert) {
          res.status(found.status_code || 404).json({ detail: found.error || 'Alert not found' });
          return;
        }
        const alert = found.alert;

        if (alert.verification_status !== 'VERIFIED_APPROVED') {
          res.status(409).json({
            detail: 'Human-in-the-loop verification required: alert must be VERIFIED_APPROVED before dispatch.',
          });
          return;
        }

        // Simulation dry-run path (safe verification test without external delivery)
        if (testSimulation || alert.is_simulated_test) {
          const updated = await runPythonBridge('alerts_record_dispatch', {
            id,
            delivery_status: 'SIMULATED_TEST',
            actor,
            details: 'Executed safe simulated dry-run dispatch packet (no external SMS/Email/Webhook sent).',
          });
          res.json({
            status: 'SIMULATED_TEST',
            message: 'Simulated dry-run completed. No real SMS, email, or public emergency broadcast was sent.',
            alert: updated.alert,
          });
          return;
        }

        // Prevent live emergency broadcast of historical/stale observations
        if (alert.freshness_status === 'HISTORICAL' || alert.freshness_status === 'DELAYED') {
          res.status(409).json({
            detail: `Live public dispatch blocked because observation freshness is ${alert.freshness_status}. Run a Simulated Dry-Run Test instead, or connect live sensor streams.`,
          });
          return;
        }

        // Real configured CAP/Webhook delivery check (never fake delivery)
        const providers = getProviderReadiness();
        const webhookUrl = (process.env.ALERT_WEBHOOK_URL || '').trim();
        if (providers.webhook.configured && webhookUrl) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 5000);
            const webhookRes = await fetch(webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                identifier: alert.alert_code,
                sender: 'karnataka-disaster-intelligence',
                status: 'Actual',
                msgType: 'Alert',
                scope: 'Public',
                info: {
                  category: alert.category,
                  event: `${alert.category} ${alert.severity}`,
                  severity: alert.severity,
                  areaDesc: `${alert.district} - ${alert.location}`,
                  description: alert.observation_summary,
                  instruction: alert.safety_guidance,
                  source: alert.data_source,
                  sent: alert.event_timestamp,
                },
              }),
            });
            clearTimeout(timer);

            if (webhookRes.ok) {
              const updated = await runPythonBridge('alerts_record_dispatch', {
                id,
                delivery_status: 'DISPATCHED',
                actor,
                details: `Delivered CAP JSON packet to configured HTTPS webhook (HTTP ${webhookRes.status}).`,
              });
              res.json({
                status: 'DISPATCHED',
                message: `Alert packet delivered to configured HTTPS CAP webhook (HTTP ${webhookRes.status}).`,
                alert: updated.alert,
              });
              return;
            }
            const updated = await runPythonBridge('alerts_record_dispatch', {
              id,
              delivery_status: 'FAILED',
              actor,
              details: `Configured webhook returned HTTP ${webhookRes.status}.`,
            });
            res.status(502).json({
              status: 'FAILED',
              detail: `Webhook delivery failed with HTTP ${webhookRes.status}.`,
              alert: updated.alert,
            });
            return;
          } catch (err: any) {
            const updated = await runPythonBridge('alerts_record_dispatch', {
              id,
              delivery_status: 'FAILED',
              actor,
              details: `Webhook request error: ${err.message}`,
            });
            res.status(502).json({
              status: 'FAILED',
              detail: `Webhook request failed: ${err.message}`,
              alert: updated.alert,
            });
            return;
          }
        }

        // Honest unconfigured provider outcome (never claim sent)
        const updated = await runPythonBridge('alerts_record_dispatch', {
          id,
          delivery_status: 'PROVIDER_UNCONFIGURED',
          actor,
          details: 'Dispatch requested after verification, but no server Email (SMTP), SMS Gateway, or HTTPS Webhook credentials are configured.',
        });
        res.json({
          status: 'PROVIDER_UNCONFIGURED',
          message: 'Verified alert queued, but live public delivery was NOT sent because server Email/SMS/Webhook credentials are not configured.',
          alert: updated.alert,
        });
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.get('/api/alerts/subscriptions', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('subscriptions_list');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/alerts/subscriptions', async (req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('subscriptions_create', req.body || {});
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.delete('/api/alerts/subscriptions/:id', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('subscriptions_remove', { id: Number(req.params.id) });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.get('/api/alerts/authorities', async (_req: Request, res: Response) => {
      try {
        const data = await runPythonBridge('authorities_list');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/alerts/authorities', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('authorities_create', req.body || {});
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.delete('/api/alerts/authorities/:id', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('authorities_remove', { id: Number(req.params.id) });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/alerts/thresholds', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const actor = `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`;
        const data = await runPythonBridge('thresholds_save', {
          config: req.body?.config || req.body,
          actor,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // =========================================================================
    // STATE DISASTER OPERATIONS, 31-DISTRICT VOLUNTEER MANAGEMENT, SAFE MAP,
    // INCIDENT WORKFLOW & AFTER-DISASTER RECOVERY ENDPOINTS (Strict Server RBAC)
    // =========================================================================

    // 1. State Operator 31-District Overview (State Operator only)
    app.get('/api/ops/overview', authenticateJwt, requireOperatorOrAdmin, async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('ops_overview');
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 2. Update District Operational Status & Volunteer Need Flag (State Operator only)
    app.patch('/api/ops/districts/:district/status', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('ops_district_status_update', {
          ...(req.body || {}),
          district: decodeURIComponent(req.params.district),
          actor: `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 3. Volunteers Roster & Assignments (State Operator = all; Volunteer = assigned district only)
    app.get('/api/ops/volunteers', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        let districtFilter = typeof req.query.district === 'string' ? req.query.district : undefined;
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district) {
            res.status(403).json({ detail: 'Volunteer account has no assigned district.' });
            return;
          }
          if (districtFilter && resolveCanonicalDistrictParam(districtFilter).toLowerCase() !== user.assigned_district.toLowerCase()) {
            res.status(403).json({ detail: `District isolation enforced: authorized only for ${user.assigned_district}.` });
            return;
          }
          districtFilter = user.assigned_district;
        }
        const data = await runPythonBridge('ops_volunteers_list', { district: districtFilter });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/ops/volunteers', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('ops_volunteers_create', {
          ...(req.body || {}),
          actor: `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.patch('/api/ops/volunteers/:id', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const volId = Number(req.params.id);
        const listRes = await runPythonBridge('ops_volunteers_list', {});
        const targetVol = (listRes.volunteers || []).find((v: any) => v.id === volId);
        if (!targetVol) {
          res.status(404).json({ detail: 'Volunteer not found.' });
          return;
        }

        // District Volunteers may only update their own assigned district's availability/location-sharing
        let sanitizedBody = req.body || {};
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district || targetVol.district.toLowerCase() !== user.assigned_district.toLowerCase()) {
            res.status(403).json({ detail: `Cannot modify volunteers outside ${user.assigned_district || 'your assigned district'}.` });
            return;
          }
          sanitizedBody = {
            availability_status: req.body?.availability_status,
            location_sharing_enabled: req.body?.location_sharing_enabled,
            shared_lat: req.body?.shared_lat,
            shared_lng: req.body?.shared_lng,
          };
        }

        const data = await runPythonBridge('ops_volunteers_update', {
          ...sanitizedBody,
          id: volId,
          actor: `${user.name || user.sub} (${user.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 4. Scoped District Volunteer Dashboard (Enforces strict single-district isolation for Volunteers)
    app.get('/api/ops/volunteer/dashboard/:district', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const requestedDistrict = resolveCanonicalDistrictParam(decodeURIComponent(req.params.district));
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district || requestedDistrict.toLowerCase() !== user.assigned_district.toLowerCase()) {
            res.status(403).json({
              detail: `Access Denied: Your District Volunteer login is restricted strictly to ${user.assigned_district || 'your assigned district'}. Cross-district access to ${requestedDistrict} is blocked.`,
            });
            return;
          }
        }
        const data = await runPythonBridge('ops_volunteer_dashboard', { district: requestedDistrict });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 5. Emergency Incident Management & 10-Step Workflow
    app.get('/api/ops/incidents', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        let districtFilter = typeof req.query.district === 'string' ? req.query.district : undefined;
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district) {
            res.status(403).json({ detail: 'No assigned district for this volunteer account.' });
            return;
          }
          if (districtFilter && resolveCanonicalDistrictParam(districtFilter).toLowerCase() !== user.assigned_district.toLowerCase()) {
            res.status(403).json({ detail: `Access Denied: Cannot view incidents for ${districtFilter}.` });
            return;
          }
          districtFilter = user.assigned_district;
        }
        const data = await runPythonBridge('ops_incidents_list', { district: districtFilter });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/ops/incidents', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        let district = String(req.body?.district || '');
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district) {
            res.status(403).json({ detail: 'Volunteer account has no assigned district.' });
            return;
          }
          if (district && resolveCanonicalDistrictParam(district).toLowerCase() !== user.assigned_district.toLowerCase()) {
            res.status(403).json({ detail: `Volunteers can only submit incident reports for ${user.assigned_district}.` });
            return;
          }
          district = user.assigned_district;
        }
        const data = await runPythonBridge('ops_incidents_create', {
          ...(req.body || {}),
          district,
          reported_by: user.name || user.sub,
          reporter_role: user.role,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.patch('/api/ops/incidents/:id', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const incId = Number(req.params.id);
        const listRes = await runPythonBridge('ops_incidents_list', {});
        const existing = (listRes.incidents || []).find((i: any) => i.id === incId);
        if (!existing) {
          res.status(404).json({ detail: 'Incident not found.' });
          return;
        }

        let payload = { ...(req.body || {}) };
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district || existing.district.toLowerCase() !== user.assigned_district.toLowerCase()) {
            res.status(403).json({ detail: `Cross-district incident update blocked. Authorized district: ${user.assigned_district}.` });
            return;
          }
          // Volunteers cannot self-verify or mark incident final Resolved (Steps 2 & 10 belong to State Operator)
          if (payload.verification_status === 'Verified' || payload.response_status === 'Resolved') {
            res.status(403).json({ detail: 'Only the State Operator can verify or mark incidents as Resolved.' });
            return;
          }
          payload = {
            people_needing_assistance: payload.people_needing_assistance,
            response_status: ['Assessment Underway', 'Evacuation & Relief'].includes(payload.response_status)
              ? payload.response_status
              : undefined,
            workflow_step: [6, 8, 9].includes(Number(payload.workflow_step)) ? Number(payload.workflow_step) : undefined,
            note: payload.note,
            action: payload.action || 'VOLUNTEER_FIELD_UPDATE',
          };
        }

        const data = await runPythonBridge('ops_incidents_update', {
          ...payload,
          id: incId,
          actor_name: user.name || user.sub,
          actor_role: user.role,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 6. Volunteer Tasks
    app.get('/api/ops/tasks', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const district = user.role === 'District Volunteer'
          ? user.assigned_district || '__NONE__'
          : typeof req.query.district === 'string' ? req.query.district : undefined;
        const data = await runPythonBridge('ops_tasks_list', { district });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/ops/tasks', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('ops_tasks_create', {
          ...(req.body || {}),
          actor: `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.patch('/api/ops/tasks/:id', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const taskId = Number(req.params.id);
        const listRes = await runPythonBridge('ops_tasks_list', {});
        const existing = (listRes.tasks || []).find((t: any) => t.id === taskId);
        if (!existing) {
          res.status(404).json({ detail: 'Task not found.' });
          return;
        }
        if (user.role === 'District Volunteer' && (!user.assigned_district || existing.district.toLowerCase() !== user.assigned_district.toLowerCase())) {
          res.status(403).json({ detail: 'Cannot update tasks belonging to another district.' });
          return;
        }
        const data = await runPythonBridge('ops_tasks_update', {
          ...(req.body || {}),
          id: taskId,
        });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 7. Internal Communication (Operator <-> District Volunteers)
    app.get('/api/ops/messages', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const district = user.role === 'District Volunteer'
          ? user.assigned_district || '__NONE__'
          : typeof req.query.district === 'string' ? req.query.district : undefined;
        const data = await runPythonBridge('ops_messages_list', { district });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/ops/messages', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        let district = String(req.body?.district || '');
        let recipientScope = String(req.body?.recipient_scope || 'District Volunteers');
        let messageType = String(req.body?.message_type || 'Emergency Instruction');
        if (user.role === 'District Volunteer') {
          if (!user.assigned_district) {
            res.status(403).json({ detail: 'Volunteer account has no assigned district.' });
            return;
          }
          district = user.assigned_district;
          recipientScope = 'State Operator';
          if (!['Assistance Request', 'Incident Update'].includes(messageType)) {
            messageType = 'Assistance Request';
          }
        }
        const data = await runPythonBridge('ops_messages_create', {
          ...(req.body || {}),
          district,
          recipient_scope: recipientScope,
          message_type: messageType,
          sender_name: user.name || user.sub,
          sender_role: user.role,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/ops/messages/:id/ack', authenticateJwt, requireOperatorOrVolunteer, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const user = req.authUser!;
        const msgId = Number(req.params.id);
        const listRes = await runPythonBridge('ops_messages_list', {});
        const existing = (listRes.messages || []).find((m: any) => m.id === msgId);
        if (!existing) {
          res.status(404).json({ detail: 'Message not found.' });
          return;
        }
        if (existing.message_type === 'SIMULATED DISASTER ALERT' && user.role !== 'District Volunteer') {
          res.status(403).json({ detail: 'Only the assigned district volunteer can acknowledge a simulated disaster alert.' });
          return;
        }
        if (
          user.role === 'District Volunteer' &&
          existing.district.toLowerCase() !== (user.assigned_district || '').toLowerCase() &&
          existing.recipient_scope !== 'All Districts Broadcast'
        ) {
          res.status(403).json({ detail: 'Cannot acknowledge messages outside your assigned district.' });
          return;
        }
        const data = await runPythonBridge('ops_messages_ack', {
          id: msgId,
          action: req.body?.action || 'ack',
          actor: `${user.name || user.sub} (${user.role})`,
        });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 8. Karnataka Safe Map (Public Viewer sees approved/verified + labeled DEMO only; Operator manages)
    app.get('/api/safe-map/features', async (req: Request, res: Response) => {
      try {
        let authRole = 'Viewer';
        let assignedDistrict: string | null = null;
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
          try {
            const decoded = jwt.verify(authHeader.slice('Bearer '.length).trim(), JWT_SECRET, {
              algorithms: [JWT_ALGORITHM],
            }) as JwtUserPayload;
            authRole = decoded.role || 'Viewer';
            assignedDistrict = decoded.assigned_district || null;
          } catch {
            authRole = 'Viewer';
          }
        }

        let district = typeof req.query.district === 'string' ? req.query.district : undefined;
        if (authRole === 'District Volunteer' && assignedDistrict) {
          if (district && district !== 'All districts' && resolveCanonicalDistrictParam(district).toLowerCase() !== assignedDistrict.toLowerCase()) {
            res.status(403).json({ detail: `Volunteer Safe Map view is scoped to ${assignedDistrict}.` });
            return;
          }
          district = assignedDistrict;
        }

        const isPriv = isStateOperatorRole(authRole) || authRole === 'District Volunteer';
        const data = await runPythonBridge('safe_map_list', {
          district,
          include_unverified: isStateOperatorRole(authRole),
          include_volunteer_locations: isPriv,
        });
        res.json({ ...data, viewer_role: authRole });
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.get('/api/hospitals', async (req: Request, res: Response) => {
      const requestedDistrict = typeof req.query.district === 'string' ? req.query.district.trim() : '';
      if (!requestedDistrict || requestedDistrict.length > 80) {
        res.status(400).json({ detail: 'A valid Karnataka district is required.' });
        return;
      }

      const district = resolveCanonicalDistrictParam(requestedDistrict);
      const matchedDistrict = KARNATAKA_DISTRICTS.find(
        (entry) => entry.name.toLowerCase() === district.toLowerCase()
      );
      if (!matchedDistrict) {
        res.status(400).json({ detail: 'Select one of the 31 Karnataka districts.' });
        return;
      }
      const latitude = Number(req.query.latitude);
      const longitude = Number(req.query.longitude);
      const hasCoordinates =
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= 11.5 &&
        latitude <= 18.5 &&
        longitude >= 73.5 &&
        longitude <= 78.8;
      const cacheKey = `${district.toLowerCase()}:${hasCoordinates ? `${latitude.toFixed(2)},${longitude.toFixed(2)}` : 'district'}`;
      const cached = hospitalDirectoryCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.response);
        return;
      }

      try {
        const search = new URL('https://photon.komoot.io/api/');
        search.searchParams.set('q', `hospital ${district} Karnataka India`);
        search.searchParams.set('limit', '50');
        search.searchParams.set('lang', 'en');
        if (hasCoordinates) {
          search.searchParams.set('lat', latitude.toString());
          search.searchParams.set('lon', longitude.toString());
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        let response: globalThis.Response;
        let payload: {
          features?: Array<{
            geometry?: { coordinates?: unknown };
            properties?: Record<string, unknown>;
          }>;
        };
        try {
          response = await fetch(search, {
            headers: { 'User-Agent': 'KarnatakaDisasterIntelligence/1.0' },
            signal: controller.signal,
          });
          if (!response.ok) {
            throw new Error(`Hospital directory returned HTTP ${response.status}.`);
          }
          payload = (await response.json()) as typeof payload;
        } finally {
          clearTimeout(timeout);
        }
        const hospitals = (payload.features || [])
          .map((feature) => {
            const properties = feature.properties || {};
            const coordinates = feature.geometry?.coordinates;
            const longitudeValue = Array.isArray(coordinates) ? Number(coordinates[0]) : NaN;
            const latitudeValue = Array.isArray(coordinates) ? Number(coordinates[1]) : NaN;
            const osmType = String(properties.osm_type || '');
            const osmId = String(properties.osm_id || '');
            const name = typeof properties.name === 'string' ? properties.name.trim() : '';
            const address = [
              properties.street,
              properties.district,
              properties.city,
              properties.county,
              properties.postcode,
            ]
              .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
              .filter((part, index, parts) => parts.indexOf(part) === index)
              .join(', ');

            if (
              properties.osm_value !== 'hospital' ||
              properties.state !== 'Karnataka' ||
              properties.country !== 'India' ||
              !name ||
              !osmType ||
              !osmId ||
              !Number.isFinite(latitudeValue) ||
              !Number.isFinite(longitudeValue) ||
              latitudeValue < 11.5 ||
              latitudeValue > 18.5 ||
              longitudeValue < 73.5 ||
              longitudeValue > 78.8
            ) {
              return null;
            }

            const osmPath = osmType === 'N' ? 'node' : osmType === 'W' ? 'way' : osmType === 'R' ? 'relation' : '';
            return {
              id: `${osmType}-${osmId}`,
              name,
              address,
              latitude: latitudeValue,
              longitude: longitudeValue,
              osm_url: osmPath ? `https://www.openstreetmap.org/${osmPath}/${osmId}` : null,
            };
          })
          .filter((hospital): hospital is NonNullable<typeof hospital> => hospital !== null);

        const result = {
          district,
          source: 'OpenStreetMap via Photon',
          attribution: '© OpenStreetMap contributors',
          fetched_at: new Date().toISOString(),
          hospitals: hospitals.filter(
            (hospital, index, all) =>
              all.findIndex(
                (other) =>
                  other.name.toLowerCase() === hospital.name.toLowerCase() &&
                  Math.abs(other.latitude - hospital.latitude) < 0.0001 &&
                  Math.abs(other.longitude - hospital.longitude) < 0.0001
              ) === index
          ),
        };
        hospitalDirectoryCache.set(cacheKey, { response: result, expiresAt: Date.now() + 60 * 60 * 1000 });
        if (hospitalDirectoryCache.size > 100) {
          const oldestKey = hospitalDirectoryCache.keys().next().value;
          if (oldestKey) hospitalDirectoryCache.delete(oldestKey);
        }
        res.json(result);
      } catch (err: any) {
        res.status(502).json({
          detail: `Hospital directory lookup failed: ${err.name === 'AbortError' ? 'the source timed out' : err.message}`,
        });
      }
    });

    app.post('/api/safe-map/features', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('safe_map_create', {
          ...(req.body || {}),
          actor: `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.patch('/api/safe-map/features/:id', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('safe_map_update', {
          ...(req.body || {}),
          id: Number(req.params.id),
          actor: `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.delete('/api/safe-map/features/:id', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('safe_map_delete', { id: Number(req.params.id) });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    // 9. After-Disaster Recovery & Reports (State Operator only)
    app.get('/api/ops/recovery', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const district = typeof req.query.district === 'string' ? req.query.district : undefined;
        const data = await runPythonBridge('ops_recovery_list', { district });
        res.json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });

    app.post('/api/ops/recovery', authenticateJwt, requireOperatorOrAdmin, async (req: AuthenticatedRequest, res: Response) => {
      try {
        const data = await runPythonBridge('ops_recovery_create', {
          ...(req.body || {}),
          actor: `${req.authUser?.name || req.authUser?.sub} (${req.authUser?.role})`,
        });
        if (data.error) {
          res.status(data.status_code || 400).json({ detail: data.error });
          return;
        }
        res.status(201).json(data);
      } catch (err: any) {
        res.status(500).json({ detail: err.message });
      }
    });
  }

  // Live Disaster & Flood News endpoint (works regardless of FASTAPI_URL mode)
  const decodeXmlText = (input: string): string => {
    const withoutCdata = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
    return withoutCdata
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const extractXmlTag = (block: string, tag: string): string => {
    const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = block.match(new RegExp(`<${escapedTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escapedTag}>`, 'i'));
    return match ? decodeXmlText(match[1]) : '';
  };

  const safeHttpUrl = (raw: string): string => {
    try {
      const parsed = new URL(raw.trim());
      if (parsed.hostname.endsWith('bing.com') && parsed.searchParams.get('url')) {
        const inner = new URL(parsed.searchParams.get('url')!);
        if (inner.protocol === 'https:' || inner.protocol === 'http:') {
          return inner.toString();
        }
      }
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
    } catch {
      return '';
    }
  };

  app.get('/api/news/live', async (req: Request, res: Response) => {
    const topicParam = typeof req.query.topic === 'string' ? req.query.topic.toLowerCase() : 'all';
    const topic = ['all', 'flood', 'earthquake'].includes(topicParam) ? topicParam : 'all';
    const fetchedAtIst = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;

    const queryByTopic: Record<string, string> = {
      all: 'Karnataka rain weather flood',
      flood: 'Karnataka flood rain',
      earthquake: 'Karnataka earthquake tremor landslide',
    };

    const parseRssItems = (xml: string, prefix: string) => {
      const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
      return itemMatches
        .map((itemBlock, idx) => {
          const rawTitle = extractXmlTag(itemBlock, 'title');
          const sourceName =
            extractXmlTag(itemBlock, 'News:Source') || extractXmlTag(itemBlock, 'source') || 'News Report';
          const link = safeHttpUrl(extractXmlTag(itemBlock, 'link'));
          const pubDateRaw = extractXmlTag(itemBlock, 'pubDate');
          const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
          const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

          const cleanTitle =
            sourceName && rawTitle.endsWith(` - ${sourceName}`)
              ? rawTitle.slice(0, -(` - ${sourceName}`.length)).trim()
              : rawTitle;

          return {
            id: `${prefix}-${idx}-${validDate ? validDate.getTime() : Date.now()}`,
            title: cleanTitle,
            source: sourceName,
            url: link,
            published_at_utc: validDate ? validDate.toISOString() : pubDateRaw,
            published_at_ist: validDate
              ? `${validDate.toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })} IST`
              : pubDateRaw || 'Timestamp unavailable',
            sortMs: validDate ? validDate.getTime() : 0,
          };
        })
        .filter((a) => a.title && a.url)
        .sort((a, b) => b.sortMs - a.sortMs)
        .slice(0, 12)
        .map(({ sortMs: _ignored, ...rest }) => rest);
    };

    // Primary: Bing News RSS (low-latency real-time regional news search)
    const bingRssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
      queryByTopic[topic]
    )}&format=rss`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(bingRssUrl, { signal: controller.signal });
      clearTimeout(timer);

      if (upstream.ok) {
        const xml = await upstream.text();
        const articles = parseRssItems(xml, 'bing');
        if (articles.length > 0) {
          res.json({
            status: 'LIVE',
            topic,
            feed_source: 'Live India Disaster News RSS (Karnataka Query)',
            fetched_at_ist: fetchedAtIst,
            count: articles.length,
            articles,
          });
          return;
        }
      }
    } catch {
      // Fall through to secondary Google News RSS check
    }

    // Secondary: Google News India RSS
    const googleRssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      queryByTopic[topic]
    )}&hl=en-IN&gl=IN&ceid=IN:en`;

    try {
      const gController = new AbortController();
      const gTimer = setTimeout(() => gController.abort(), 4000);
      const gRes = await fetch(googleRssUrl, {
        signal: gController.signal,
        headers: {
          'User-Agent': 'KarnatakaDisasterIntelligence/1.0 (+https://ksndmc.org)',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
      });
      clearTimeout(gTimer);
      if (gRes.ok) {
        const xml = await gRes.text();
        const articles = parseRssItems(xml, 'gnews');
        if (articles.length > 0) {
          res.json({
            status: 'LIVE',
            topic,
            feed_source: 'Google News India RSS',
            fetched_at_ist: fetchedAtIst,
            count: articles.length,
            articles,
          });
          return;
        }
      }
    } catch {
      // Fall through to ReliefWeb secondary check
    }

    // Tertiary authentic live disaster report API (UN OCHA ReliefWeb)
    try {
      const rwController = new AbortController();
      const rwTimer = setTimeout(() => rwController.abort(), 5000);
      const rwUrl =
        'https://api.reliefweb.int/v1/reports?appname=rwint-user-0' +
        '&filter[field]=country&filter[value]=India&limit=10' +
        '&fields[include][]=title&fields[include][]=url&fields[include][]=date.created&fields[include][]=source.name';
      const rwRes = await fetch(rwUrl, { signal: rwController.signal });
      clearTimeout(rwTimer);
      if (rwRes.ok) {
        const rwJson: any = await rwRes.json();
        const rows: any[] = Array.isArray(rwJson?.data) ? rwJson.data : [];
        const articles = rows
          .map((row: any, idx: number) => {
            const fields = row?.fields || {};
            const created = fields?.date?.created ? new Date(fields.date.created) : null;
            const validDate = created && !Number.isNaN(created.getTime()) ? created : null;
            const src = Array.isArray(fields?.source) && fields.source[0]?.name ? String(fields.source[0].name) : 'ReliefWeb';
            const link = safeHttpUrl(String(fields?.url || ''));
            return {
              id: `rw-${row?.id || idx}`,
              title: String(fields?.title || '').trim(),
              source: src,
              url: link,
              published_at_utc: validDate ? validDate.toISOString() : '',
              published_at_ist: validDate
                ? `${validDate.toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })} IST`
                : 'Timestamp unavailable',
            };
          })
          .filter((a) => a.title && a.url);

        if (articles.length > 0) {
          res.json({
            status: 'LIVE',
            topic,
            feed_source: 'ReliefWeb Disaster Situation Feed (India)',
            fetched_at_ist: fetchedAtIst,
            count: articles.length,
            articles,
          });
          return;
        }
      }
    } catch {
      // Honest UNAVAILABLE response below
    }

    res.json({
      status: 'UNAVAILABLE',
      topic,
      feed_source: 'Google News India RSS / ReliefWeb API',
      fetched_at_ist: fetchedAtIst,
      count: 0,
      message: 'Live news feed is currently unreachable from the server network. Official historical records remain available below.',
      articles: [],
    });
  });

  // Explicit JSON 404 handler for unknown API routes (never return SPA HTML on missing /api endpoints)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ detail: 'API endpoint not found' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Initialize SQLite database cleanly on startup
  runPythonBridge('health')
    .then((info) => {
      console.log('[Backend] SQLite database ready:', info?.database, info?.counts);
    })
    .catch((err) => {
      console.warn('[Backend] Initial SQLite bridge warmup warning:', err.message);
    });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Karnataka Disaster Intelligence full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

createServerApp();
