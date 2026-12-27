const PROVIDERS = {
  gemini: {
    family: 'google',
    envKey: 'GEMINI_API_KEY',
    fallbackModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    fallbackVisionModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite']
  },
  groq: {
    family: 'open-weights',
    envKey: 'GROQ_API_KEY',
    fallbackModels: [],
    fallbackVisionModels: []
  },
  openrouter: {
    family: 'aggregator',
    envKey: 'OPENROUTER_API_KEY',
    fallbackModels: ['openrouter/free'],
    fallbackVisionModels: ['openrouter/free']
  }
};

// Skirtingos tiekėjų eilės užtikrina kryžminę patikrą tarp skirtingų modelių šeimų
const ROLE_ORDER = {
  designer: ['gemini', 'openrouter', 'groq'],
  skeptic: ['groq', 'openrouter', 'gemini'],
  builder: ['gemini', 'openrouter', 'groq'],
  reviewer: ['groq', 'openrouter', 'gemini'],
  vision: ['gemini', 'openrouter'],
  doctor: ['gemini', 'openrouter', 'groq']
};

const modelCache = new Map();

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
  const ver = id.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (ver) {
    score += Number(ver[1]) * 100 + Number(ver[2] || 0) * 10;
  }
  if (/flash-lite/i.test(id)) score += 35;
  else if (/flash/i.test(id)) score += 45;
  else if (/pro/i.test(id)) score += 20;
  if (/latest/i.test(id)) score += 5;
  if (/preview|exp/i.test(id)) score -= 5;
  return score;
}

function scoreGroqModel(id) {
  let score = 0;
  if (/llama-4|llama-3\.3|llama-3\.1|qwen|deepseek|gpt-oss|kimi|mistral|gemma/i.test(id)) score += 40;
  if (/120b|70b|maverick/i.test(id)) score += 30;
  else if (/32b|27b|scout|20b/i.test(id)) score += 25;
  else if (/8b|instant/i.test(id)) score += 15;
  if (/versatile|instruct/i.test(id)) score += 10;
  if (/compound/i.test(id)) score -= 15;
  return score;
}

function scoreOpenRouterModel(m) {
  const id = m.id || '';
  let score = 0;
  if (/qwen|llama|deepseek|mistral|gemma|nemotron|glm|kimi/i.test(id)) score += 30;
  if (/coder|instruct|70b|72b|120b|32b|27b/i.test(id)) score += 20;
  if ((m.context_length || 0) >= 32000) score += 10;
  if (/thinking|r1|reasoning/i.test(id)) score -= 5;
  return score;
}

async function discoverModels(providerName, apiKey, needsVision) {
  const cacheKey = `${providerName}:${needsVision ? 'vision' : 'text'}`;
  if (modelCache.has(cacheKey)) {
    return modelCache.get(cacheKey);
  }

  const cfg = PROVIDERS[providerName];
  let discovered = [];

  try {
    if (providerName === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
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
          .filter((id) => !/embed|imagen|veo|tts|audio|live|aqa|robotics|computer-use|deep-research|lyria|-image/i.test(id))
          .sort((a, b) => scoreGeminiModel(b) - scoreGeminiModel(a))
          .slice(0, 6);
      }
    } else if (providerName === 'groq') {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15000)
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
          .filter((id) => id && !/whisper|tts|guard|safeguard|orpheus|playai|audio|speech|transcribe|moderation|embed/i.test(id))
          .filter((id) => (!needsVision ? true : /vision|scout|maverick|llama-4/i.test(id)))
          .sort((a, b) => scoreGroqModel(b) - scoreGroqModel(a))
          .slice(0, 6);
      }
    } else if (providerName === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15000)
      });
      if (res.ok) {
        const data = await res.json();
        discovered = (data.data || [])
          .filter((m) => String(m.id || '').endsWith(':free'))
          .filter((m) => (!needsVision ? true : Array.isArray(m.architecture?.input_modalities) && m.architecture.input_modalities.includes('image')))
          .sort((a, b) => scoreOpenRouterModel(b) - scoreOpenRouterModel(a))
          .map((m) => m.id)
          .slice(0, 6);
      }
    }
  } catch (err) {
    if (err.isAuthError) throw err;
    console.warn(`[AI Router] Nepavyko automatiškai gauti ${providerName} modelių sąrašo: ${err.message}`);
  }

  const fallbacks = needsVision ? cfg.fallbackVisionModels : cfg.fallbackModels;
  const combined = [...new Set([...discovered, ...fallbacks])];

  console.log(`[AI Router] ${providerName} rasti modeliai (${needsVision ? 'vision' : 'text'}): ${combined.join(', ') || '(nėra)'}`);
  modelCache.set(cacheKey, combined);
  return combined;
}

async function callGemini({ apiKey, model, system, prompt, expectJson, images, maxTokens, temperature }) {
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
    signal: AbortSignal.timeout(60000)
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

async function callOpenAICompatible({ baseUrl, apiKey, model, system, prompt, images, maxTokens, temperature, extraHeaders }) {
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

  const body = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens
  };

  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...(extraHeaders || {})
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const msg = data?.choices?.[0]?.message;
  const text = typeof msg?.content === 'string' ? msg.content.trim() : '';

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
      baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey,
      model,
      ...opts
    });
  }
  if (providerName === 'openrouter') {
    return callOpenAICompatible({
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
  forceProvider = null,
  excludeProviders = []
}) {
  const needsVision = Array.isArray(images) && images.length > 0;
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

    let modelList = [];
    try {
      modelList = await discoverModels(providerName, apiKey, needsVision);
    } catch (err) {
      if (err.isAuthError) {
        errors.push(`${providerName}: ${err.message}`);
        authErrors.push({ provider: providerName, status: err.status || 401, message: err.message });
        continue;
      }
    }

    if (!modelList.length) {
      errors.push(`${providerName}: nerasta jokių aktyvių modelių`);
      continue;
    }

    let providerAuthFailed = false;

    for (const model of modelList) {
      if (providerAuthFailed) break;

      try {
        console.log(`[AI Router] Role=${role} -> bandoma ${providerName}/${model}`);
        const rawText = await invokeSingle(providerName, apiKey, model, {
          system,
          prompt,
          expectJson,
          images,
          maxTokens,
          temperature
        });

        const text = cleanModelOutput(rawText);
        const json = expectJson ? parseJsonStrict(text) : null;

        console.log(`[AI Router] Pavyko: ${providerName}/${model}`);
        return {
          provider: providerName,
          family: cfg.family,
          model,
          text,
          json
        };
      } catch (err) {
        const status = err.status || 0;
        const msg = `${providerName}/${model}: ${err.message}`;
        console.warn(`[AI Router] Nepavyko (${status || 'ERR'}): ${msg}`);
        errors.push(msg);

        if (status === 401 || status === 403 || err.isAuthError) {
          authErrors.push({ provider: providerName, status, message: err.message });
          providerAuthFailed = true;
          continue;
        }

        if (status === 429 || status >= 500) {
          await sleep(1500);
          continue;
        }
      }
    }
  }

  const finalErr = new Error(`Visi DI tiekėjai nepavyko (role=${role}):\n- ${errors.join('\n- ')}`);
  finalErr.details = errors;
  finalErr.authErrors = authErrors;
  finalErr.allAuthFailed = authErrors.length > 0 && authErrors.length === baseOrder.length;
  throw finalErr;
}
