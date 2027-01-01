// GitHub Actions prek Render API-ja namesti točno tisto Docker sliko, ki jo je build že zgradil in preizkusil.
//
// Job deploy v ci-cd.yml skripto pokliče dvakrat:
// 1. Pred objavo slike v GHCR z --check-config. Skripta preveri obvezne nastavitve, dolžino JWT_SECRET
//    in ali Render sprejme ključ API za izbrani delovni prostor.
// 2. Po objavi slike v GHCR z referenco na sliko po digestu v RENDER_IMAGE. Digest določa točno različico
//    slike, ki jo bo Render namestil.
import { randomBytes } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing from the production configuration`);
  return value;
}

const apiKey = required('RENDER_API_KEY');
const ownerId = required('RENDER_OWNER_ID');
const registryCredentialId = required('RENDER_REGISTRY_CREDENTIAL_ID');
const databaseUrl = required('DATABASE_URL');
const jwtSecret = required('JWT_SECRET');
const name = process.env.RENDER_SERVICE_NAME || 'eventflow-production';

const envVars = Object.entries({
  DATABASE_URL: databaseUrl,
  JWT_SECRET: jwtSecret
}).map(([key, value]) => ({ key, value }));

async function render(path, method = 'GET', body) {
  const response = await fetch(`https://api.render.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) {
    // Render razlog zavrnitve vrne v polju message, zato ga izpišemo v dnevnik.
    const error = await response.json().catch(() => null);
    throw new Error(`Render API ${method} ${path} returned HTTP ${response.status}: ${error?.message || 'no error message'}`);
  }
  return response.json();
}

async function checkConfig() {
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
  await render(`/owners/${ownerId}`);
}

async function startDeploy(imagePath) {
  const query = new URLSearchParams({ ownerId, name });
  const services = await render(`/services?${query}`);
  const existing = services.find(({ service }) => service.name === name)?.service;

  if (existing) {
    const repository = (image) => image?.replace(/@[^/]+$|:[^/]+$/, '');
    if (existing.type !== 'web_service' || repository(existing.imagePath) !== repository(imagePath)) {
      throw new Error(`Render service ${name} (${existing.type}, ${existing.imagePath}) does not match the image ${imagePath}`);
    }
    // Nastavitve storitve se ujemajo s skrivnostmi okolja production tudi po njihovi rotaciji.
    await render(`/services/${existing.id}/env-vars`, 'PUT', envVars);
    const deploy = await render(`/services/${existing.id}/deploys`, 'POST', { imageUrl: imagePath });
    return { service: existing, deployId: deploy.id };
  }

  return render('/services', 'POST', {
    type: 'web_service', name, ownerId, autoDeploy: 'no',
    image: { ownerId, imagePath, registryCredentialId },
    serviceDetails: {
      runtime: 'image',
      plan: process.env.RENDER_PLAN || 'free',
      region: process.env.RENDER_REGION || 'frankfurt',
      healthCheckPath: '/api/db-test'
    },
    envVars
  });
}

async function waitForDeploy(service, deployId) {
  if (!service?.id || !deployId) throw new Error('Render did not return a deploy ID');
  const pending = new Set(['created', 'queued', 'build_in_progress', 'pre_deploy_in_progress', 'update_in_progress']);
  const deadline = Date.now() + 10 * 60 * 1000;

  while (Date.now() < deadline) {
    const { status } = await render(`/services/${service.id}/deploys/${deployId}`);
    if (status === 'live') return;
    if (!pending.has(status)) throw new Error(`Render deploy ${deployId} ended with status ${status}`);
    await delay(10000);
  }

  throw new Error(`Timed out waiting for Render deploy ${deployId}`);
}

async function verifyLogin(url) {
  const response = await fetch(new URL('/api/auth/login', url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `deploy-check-${randomBytes(8).toString('hex')}@example.invalid`,
      password: randomBytes(16).toString('hex')
    }),
    signal: AbortSignal.timeout(30000)
  });
  if (response.status !== 401) throw new Error(`The public login API returned HTTP ${response.status} instead of 401`);
}

if (process.argv.includes('--check-config')) {
  await checkConfig();
} else {
  const { service, deployId } = await startDeploy(required('RENDER_IMAGE'));
  await waitForDeploy(service, deployId);
  const { serviceDetails: { url } } = await render(`/services/${service.id}`);
  const [page, events] = await Promise.all([
    fetch(url, { signal: AbortSignal.timeout(30000) }),
    fetch(new URL('/api/events', url), { signal: AbortSignal.timeout(30000) })
  ]);
  if (!page.ok || !(await page.text()).includes('id="root"')) throw new Error('The public frontend is unavailable');
  if (!events.ok || !Array.isArray((await events.json()).events)) throw new Error('The public events API is unavailable');
  await verifyLogin(url);
  await appendFile(required('GITHUB_OUTPUT'), `url=${url}\n`);
  console.log(`EventFlow is live at ${url}`);
}
