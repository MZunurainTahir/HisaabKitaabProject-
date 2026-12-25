import crypto from 'node:crypto';
import { invalid } from '../errors.js';

const TTL_MS = 5 * 60 * 1000;

function signPayload(payloadB64, secret) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

function hashAnswer(answer, nonce, secret) {
  return crypto.createHmac('sha256', secret).update(`${nonce}:${String(answer).trim()}`).digest('hex');
}

/**
 * Generates an SVG math CAPTCHA challenge signed with HMAC-SHA256.
 * Used automatically when Turnstile/hCaptcha keys aren't configured (and as a resilient fallback).
 */
export function generateSvgCaptcha(config) {
  const ops = ['+', '-'];
  const op = ops[crypto.randomInt(0, ops.length)];
  let a = crypto.randomInt(6, 29);
  let b = crypto.randomInt(2, 19);
  if (op === '-' && b > a) [a, b] = [b, a];
  const answer = op === '+' ? a + b : a - b;
  const expr = `${a} ${op} ${b} = ?`;

  const nonce = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + TTL_MS;
  const payload = { nonce, exp, h: hashAnswer(answer, nonce, config.captchaSecret) };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = signPayload(payloadB64, config.captchaSecret);
  const token = `${payloadB64}.${sig}`;

  // Build distorted, readable SVG challenge
  const chars = expr.split('');
  const textEls = chars.map((ch, idx) => {
    const x = 16 + idx * 19 + crypto.randomInt(-2, 3);
    const y = 34 + crypto.randomInt(-4, 5);
    const rot = crypto.randomInt(-14, 15);
    const colors = ['#0f766e', '#0369a1', '#1d4ed8', '#047857', '#334155'];
    const fill = colors[idx % colors.length];
    return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="monospace" font-size="22" font-weight="700" fill="${fill}">${ch === '&' ? '&amp;' : ch}</text>`;
  }).join('');

  const noiseLines = Array.from({ length: 4 }, () => {
    const x1 = crypto.randomInt(4, 30);
    const y1 = crypto.randomInt(6, 48);
    const x2 = crypto.randomInt(160, 216);
    const y2 = crypto.randomInt(6, 48);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="3,3" opacity="0.65" />`;
  }).join('');

  const dots = Array.from({ length: 14 }, () => {
    const cx = crypto.randomInt(8, 212);
    const cy = crypto.randomInt(6, 48);
    return `<circle cx="${cx}" cy="${cy}" r="1.4" fill="#64748b" opacity="0.45" />`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 54" width="220" height="54" role="img" aria-label="Security math challenge"><rect width="220" height="54" rx="8" fill="#f1f5f9"/>${noiseLines}${dots}${textEls}</svg>`;

  return {
    mode: config.captchaProvider === 'turnstile' || config.captchaProvider === 'hcaptcha' ? config.captchaProvider : 'svg',
    siteKey: config.captchaSiteKey || null,
    token,
    svg
  };
}

/**
 * Verifies either an external Turnstile/hCaptcha token or our HMAC-signed SVG challenge.
 * Enforces single-use nonces via repo.consumeCaptchaNonce.
 */
export async function verifyCaptcha({ captchaToken, captchaAnswer, remoteIp, config, repo }) {
  if (!captchaToken || typeof captchaToken !== 'string') {
    throw invalid('Please complete the security CAPTCHA verification.', 'captcha');
  }

  // External Turnstile or hCaptcha verification when explicitly configured and token isn't an SVG HMAC token
  if ((config.captchaProvider === 'turnstile' || config.captchaProvider === 'hcaptcha') && config.captchaSecret && !captchaToken.includes('.')) {
    const endpoint = config.captchaProvider === 'turnstile'
      ? 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
      : 'https://hcaptcha.com/siteverify';
    const body = new URLSearchParams({ secret: config.captchaSecret, response: captchaToken });
    if (remoteIp) body.set('remoteip', remoteIp);
    const resp = await fetch(endpoint, { method: 'POST', body });
    const data = await resp.json().catch(() => ({ success: false }));
    if (!data.success) {
      throw invalid('CAPTCHA verification failed. Please try again.', 'captcha');
    }
    return true;
  }

  // Cryptographic HMAC SVG challenge verification
  const parts = captchaToken.split('.');
  if (parts.length !== 2) throw invalid('Invalid CAPTCHA challenge token. Refresh and try again.', 'captcha');
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64, config.captchaSecret);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw invalid('Invalid CAPTCHA signature. Refresh and try again.', 'captcha');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw invalid('Malformed CAPTCHA challenge. Refresh and try again.', 'captcha');
  }

  if (!payload.nonce || !payload.exp || !payload.h || Date.now() > payload.exp) {
    throw invalid('CAPTCHA challenge expired. Please refresh and try again.', 'captcha');
  }
  if (captchaAnswer === undefined || captchaAnswer === null || String(captchaAnswer).trim() === '') {
    throw invalid('Please solve the CAPTCHA math challenge.', 'captcha');
  }

  const actualHash = hashAnswer(captchaAnswer, payload.nonce, config.captchaSecret);
  const aBuf = Buffer.from(actualHash, 'hex');
  const bBuf = Buffer.from(payload.h, 'hex');
  if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
    throw invalid('Incorrect CAPTCHA answer. Please try again.', 'captcha');
  }

  // Single-use nonce replay prevention
  if (repo?.consumeCaptchaNonce) {
    const fresh = await repo.consumeCaptchaNonce(payload.nonce, new Date(payload.exp));
    if (!fresh) {
      throw invalid('This CAPTCHA challenge was already used. Please refresh for a new one.', 'captcha');
    }
  }
  return true;
}
