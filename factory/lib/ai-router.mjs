import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REGISTRY_PATH = path.resolve(__dirname, '../models-registry.json');

const PROVIDERS = {
  gemini: {
    family: 'google',
    envKey: 'GEMINI_API_KEY',
    fallbackModels: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    fallbackVisionModels: ['gemini-3.6-flash', 'gemini-3.5-flash-lite']
  },
  groq: {
    family: 'open-weights',
    envKey: 'GROQ_API_KEY',
    fallbackModels: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
    fallbackVisionModels: []
  },
  openrouter: {
    family: 'aggregator',
    envKey: 'OPENROUTER_API_KEY',
    fallbackModels: ['openrouter/free'],
    fallbackVisionModels: ['openrouter/free']
  }
};

const ROLE_ORDER = {
  designer: ['gemini', 'openrouter', 'groq'],
  skeptic: ['groq', 'openrouter', 'gemini'],
  builder: ['gemini', 'openrouter', 'groq'],
  reviewer: ['groq', 'openrouter', 'gemini'],
  vision: ['gemini', 'openrouter'],
  doctor: ['gemini', 'openrouter', 'groq']
};

const discoveredCache = new Map();
const failedInSession = new Set();
let registry = loadRegistry();
let registryDirty = false;

export function clearSessionFailures() {
  failedInSession.clear();
  console.log('[AI Router] Išvalyta laikina modelių blokada (po pauzės).');
}

function loadRegistry() {
  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
      return {
        updatedAt: parsed.updatedAt || null,
        text: parsed.text || {},
        vision: parsed.vision || {}
      };
    }
  } catch (err) {
    console.warn(`[AI Router] Nepavyko perskaityti models-registry.json: ${err.message}`);
  }
  return { updatedAt: null, text: {}, vision: {} };
}

function recordWorkingModel(providerName, needsVision, model) {
  const mode = needsVision ? 'vision' : 'text';
  if (!registry[mode]) registry[mode] = {};
  const prev = Array.isArray(registry[mode][providerName]) ? registry[mode][providerName] : [];
  if (prev[0] === model) return;

  registry[mode][providerName] = [model, ...prev.filter((m) => m !== model)].slice(0, 4);
  registry.updatedAt = new Date().toISOString();
  registryDirty = true;
}

export function saveModelRegistry() {
  if (!registryDirty && fs.existsSync(REGISTRY_PATH)) {
    return false;
  }
  registry.updatedAt = new Date().toISOString();
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(registry, null, 2) + '\n', 'utf8');
  registryDirty = false;
  console.log('[AI Router] Atnaujintas factory/models-registry.json');
  return true;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanModelOutput(raw) {
  let text = String(raw || '').trim();
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return text;
}

function parseJsonStrict(raw) {
  const cleaned = cleanModelOutput(raw);
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;

  try {
    return JSON.parse(candidate);
  } catch {
    const startObj = candidate.indexOf('{');
    const endObj = candidate.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      return JSON.parse(candidate.slice(startObj, endObj + 1));
    }
    const startArr = candidate.indexOf('[');
    const endArr = candidate.lastIndexOf(']');
    if (startArr !== -1 && endArr > startArr) {
      return JSON.parse(candidate.slice(startArr, endArr + 1));
    }
    throw new Error('Modelis grąžino nekorektišką JSON formatą');
  }
}

function scoreGeminiModel(id) {
  let score = 0;
  if (/flash-lite/i.test(id)) score += 60;
  else if (/flash/i.test(id)) score += 50;
  else if (/pro/i.test(id)) score += 20;
  const ver = id.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (ver) {
    score += Number(ver[1]) * 10 + Number(ver[2] || 0) * 2;
  }
  if (/3\.6-flash/i.test(id)) score += 15;
  if (/preview|exp/i.test(id)) score -= 10;
  return score;
}

function scoreGroqModel(id) {
  let score = 0;
  if (/gpt-oss|qwen|llama|deepseek|kimi|mistral|gemma/i.test(id)) score += 40;
  if (/120b|70b|maverick/i.test(id)) score += 30;
  else if (/32b|27b|scout|20b/i.test(id)) score += 25;
  else if (/8b|instant/i.test(id)) score += 15;
  if (/compound/i.test(id)) score -= 15;
  return score;
}

function scoreOpenRouterModel(m) {
  const id = m.id || '';
  let score = 0;
  if (/nemotron|qwen|llama|deepseek|mistral|gemma|glm|kimi/i.test(id)) score += 30;
  if (/coder|instruct|super|70b|72b|120b|32b|27b/i.test(id)) score += 20;
  if ((m.context_length || 0) >= 32000) score += 10;
  if (/thinking|r1|reasoning/i.test(id)) score -= 5;
  return score;
}

async function discoverModels(providerName, apiKey, needsVision) {
  const cacheKey = `${providerName}:${needsVision ? 'vision' : 'text'}`;
  if (discoveredCache.has(cacheKey)) {
    return discoveredCache.get(cacheKey);
  }

  const cfg = PROVIDERS[providerName];
  let discovered = [];

  try {
    if (providerName === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (res.status === 401 || res.status === 403) {
        const err = new Error(`Gemini auth klaida (HTTP ${res.status})`);
        err.status = res.status;
        err.isAuthError = true;
        throw err;
      }
      if (res.ok) {
        const data = await res.json();
        discovered = (data.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((id) => /^gemini-/i.test(id))
          .filter((id) => !/embed|imagen|veo|tts|audio|live|aqa|robotics|computer-use|deep-research|lyria|-image|argon|carbon|neon|helium|hydrogen/i.test(id))
          .sort((a, b) => scoreGeminiModel(b) - scoreGeminiModel(a))
          .slice(0, 4);
      }
    } else if (providerName === 'groq') {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(12000)
      });
      if (res.status === 401 || res.status === 403) {
        const err = new Error(`Groq auth klaida (HTTP ${res.status})`);
        err.status = res.status;
        err.isAuthError = true;
        throw err;
      }
      if (res.ok) {
        const data = await res.json();
        discovered = (data.data || [])
          .filter((m) => m.active !== false)
          .map((m) => String(m.id || ''))
          .filter((id) => id && !id.startsWith('~'))
          .filter((id) => !/whisper|tts|guard|safeguard|orpheus|playai|audio|speech|transcribe|moderation|embed/i.test(id))
          .filter((id) => (!needsVision ? true : /vision|scout|maverick|llama-4/i.test(id)))
          .sort((a, b) => scoreGroqModel(b) - scoreGroqModel(a))
          .slice(0, 4);
      }
    } else if (providerName === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(12000)
      });
      if (res.ok) {
        const data = await res.json();
        discovered = (data.data || [])
          .filter((m) => {
            const id = String(m.id || '');
            return id.endsWith(':free') && !id.startsWith('~');
          })
          .filter((m) => (!needsVision ? true : Array.isArray(m.architecture?.input_modalities) && m.architecture.input_modalities.includes('image')))
          .sort((a, b) => scoreOpenRouterModel(b) - scoreOpenRouterModel(a))
          .map((m) => m.id)
          .slice(0, 4);
      }
    }
  } catch (err) {
    if (err.isAuthError) throw err;
    console.warn(`[AI Router] Nepavyko gauti ${providerName} modelių sąrašo: ${err.message}`);
  }

  const fallbacks = needsVision ? cfg.fallbackVisionModels : cfg.fallbackModels;
  const combined = [...new Set([...discovered, ...fallbacks])];
  console.log(`[AI Router] ${providerName} gyva paieška (${needsVision ? 'vision' : 'text'}): ${combined.join(', ') || '(nėra)'}`);
  discoveredCache.set(cacheKey, combined);
  return combined;
}

async function callGemini({ apiKey, model, system, prompt, expectJson, images, maxTokens, temperature, timeoutMs }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts = [{ text: prompt }];
  for (const img of images || []) {
    parts.push({
      inline_data: {
        mime_type: img.mimeType || 'image/png',
        data: img.base64
      }
    });
  }

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens
    }
  };

  if (system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }
  if (expectJson && model.startsWith('gemini-')) {
    body.generationConfig.responseMimeType = 'application/json';
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 240)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    ?.map((p) => p.text || '')
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('Gemini grąžino tuščią atsakymą');
  }
  return text;
}

function extractMessageText(msg) {
  if (!msg) return '';
  if (typeof msg.content === 'string' && msg.content.trim()) {
    return msg.content.trim();
  }
  if (Array.isArray(msg.content)) {
    const joined = msg.content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('\n')
      .trim();
    if (joined) return joined;
  }
  return '';
}

async function callOpenAICompatible({
  providerName,
  baseUrl,
  apiKey,
  model,
  system,
  prompt,
  images,
  maxTokens,
  temperature,
  extraHeaders,
  timeoutMs
}) {
  const messages = [];
  if (system) {
    messages.push({ role: 'system', content: system });
  }

  if (images && images.length > 0) {
    const content = [{ type: 'text', text: prompt }];
    for (const img of images) {
      content.push({
        type: 'image_url',
        image_url: { url: `data:${img.mimeType || 'image/png'};base64,${img.base64}` }
      });
    }
    messages.push({ role: 'user', content });
  } else {
    messages.push({ role: 'user', content: prompt });
  }

  // Pritaikome tokenų ir mąstymo parametrus pagal tiekėjo ribas
  let effectiveMaxTokens = maxTokens;
  const body = {
    model,
    messages,
    temperature,
    max_tokens: effectiveMaxTokens
  };

  if (providerName === 'groq') {
    if (/qwen/i.test(model)) {
      body.max_tokens = Math.min(effectiveMaxTokens, 800);
    } else if (/gpt-oss/i.test(model)) {
      body.max_tokens = Math.min(Math.max(effectiveMaxTokens, 1200), 1800);
      body.reasoning_effort = 'low';
    }
  } else if (providerName === 'openrouter') {
    body.max_tokens = Math.max(effectiveMaxTokens, 1600);
    body.reasoning = { effort: 'low' };
  }

  const doPost = async (payload) =>
    fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(extraHeaders || {})
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    });

  let res = await doPost(body);

  // Jei konkretus modelis nepalaiko reasoning parametro, pakartojame be jo
  if (res.status === 400 && (body.reasoning_effort || body.reasoning)) {
    const retryBody = { ...body };
    delete retryBody.reasoning_effort;
    delete retryBody.reasoning;
    res = await doPost(retryBody);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const msg = data?.choices?.[0]?.message;
  const text = extractMessageText(msg);

  if (!text) {
    throw new Error('Tiekėjas grąžino tuščią atsakymą');
  }
  return text;
}

async function invokeSingle(providerName, apiKey, model, opts) {
  if (providerName === 'gemini') {
    return callGemini({ apiKey, model, ...opts });
  }
  if (providerName === 'groq') {
    return callOpenAICompatible({
      providerName,
      baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey,
      model,
      ...opts
    });
  }
  if (providerName === 'openrouter') {
    return callOpenAICompatible({
      providerName,
      baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey,
      model,
      extraHeaders: {
        'HTTP-Referer': 'https://github.com/Freizeros/ai-game-factory',
        'X-Title': 'AI Game Factory'
      },
      ...opts
    });
  }
  throw new Error(`Nežinomas tiekėjas: ${providerName}`);
}

export async function callAI({
  role = 'builder',
  system = '',
  prompt,
  expectJson = false,
  images = [],
  maxTokens = 4096,
  temperature = 0.3,
  timeoutMs = 30000,
  forceProvider = null,
  excludeProviders = []
}) {
  const needsVision = Array.isArray(images) && images.length > 0;
  const mode = needsVision ? 'vision' : 'text';
  const baseOrder = forceProvider
    ? [forceProvider]
    : (ROLE_ORDER[role] || ROLE_ORDER.builder).filter((p) => !excludeProviders.includes(p));

  const errors = [];
  const authErrors = [];

  for (const providerName of baseOrder) {
    const cfg = PROVIDERS[providerName];
    if (!cfg) continue;

    const apiKey = process.env[cfg.envKey]?.trim();
    if (!apiKey) {
      const msg = `Trūksta aplinkos kintamojo ${cfg.envKey}`;
      errors.push(`${providerName}: ${msg}`);
      authErrors.push({ provider: providerName, status: 401, message: msg });
      continue;
    }

    const triedHere = new Set();
    let providerAuthFailed = false;

    const tryList = async (models) => {
      for (const model of models) {
        if (providerAuthFailed) return null;
        const key = `${providerName}:${model}`;
        if (triedHere.has(model) || failedInSession.has(key)) continue;
        triedHere.add(model);

        try {
          console.log(`[AI Router] Role=${role} -> bandoma ${providerName}/${model}`);
          const rawText = await invokeSingle(providerName, apiKey, model, {
            system,
            prompt,
            expectJson,
            images,
            maxTokens,
            temperature,
            timeoutMs
          });

          const text = cleanModelOutput(rawText);
          const json = expectJson ? parseJsonStrict(text) : null;

          recordWorkingModel(providerName, needsVision, model);
          console.log(`[AI Router] Pavyko: ${providerName}/${model}`);
          return { provider: providerName, family: cfg.family, model, text, json };
        } catch (err) {
          const status = err.status || 0;
          const isTimeout = err.name === 'TimeoutError' || /timeout|aborted/i.test(err.message);
          const msg = `${providerName}/${model}: ${err.message}`;
          console.warn(`[AI Router] Nepavyko (${status || (isTimeout ? 'TIMEOUT' : 'ERR')}): ${msg}`);
          errors.push(msg);

          if (status === 401 || status === 403 || err.isAuthError) {
            authErrors.push({ provider: providerName, status, message: err.message });
            providerAuthFailed = true;
            return null;
          }

          if (status === 404 || status === 429 || status >= 500 || isTimeout) {
            failedInSession.add(key);
          }

          if (status === 429 || status >= 500) {
            await sleep(500);
          }
        }
      }
      return null;
    };

    const cachedModels = registry[mode]?.[providerName] || [];
    const fastHit = await tryList(cachedModels);
    if (fastHit) return fastHit;
    if (providerAuthFailed) continue;

    try {
      const liveModels = await discoverModels(providerName, apiKey, needsVision);
      const liveHit = await tryList(liveModels);
      if (liveHit) return liveHit;
    } catch (err) {
      if (err.isAuthError) {
        errors.push(`${providerName}: ${err.message}`);
        authErrors.push({ provider: providerName, status: err.status || 401, message: err.message });
      }
    }
  }

  const finalErr = new Error(`Visi DI tiekėjai nepavyko (role=${role}):\n- ${errors.join('\n- ')}`);
  finalErr.details = errors;
  finalErr.authErrors = authErrors;
  finalErr.allAuthFailed = authErrors.length > 0 && authErrors.length === baseOrder.length;
  throw finalErr;
}
