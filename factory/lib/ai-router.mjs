const PROVIDERS = {
  gemini: {
    family: 'google',
    envKey: 'GEMINI_API_KEY',
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
    visionModels: ['gemini-2.5-flash', 'gemini-2.0-flash']
  },
  groq: {
    family: 'open-weights',
    envKey: 'GROQ_API_KEY',
    models: ['llama-3.3-70b-versatile', 'qwen/qwen3-32b', 'llama-3.1-8b-instant'],
    visionModels: []
  },
  openrouter: {
    family: 'aggregator',
    envKey: 'OPENROUTER_API_KEY',
    models: [
      'openrouter/free',
      'meta-llama/llama-3.3-70b-instruct:free',
      'google/gemma-3-27b-it:free'
    ],
    visionModels: ['openrouter/free']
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanModelOutput(raw) {
  let text = String(raw || '').trim();
  // Pašaliname mąstymo žymas, jei modelis jas grąžina (pvz. Qwen)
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
  if (expectJson) {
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
    ?.map((p) => p.text || '')
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('Gemini grąžino tuščią atsakymą');
  }
  return text;
}

async function callOpenAICompatible({ baseUrl, apiKey, model, system, prompt, expectJson, images, maxTokens, temperature, extraHeaders }) {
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

  if (expectJson && (!images || images.length === 0)) {
    body.response_format = { type: 'json_object' };
  }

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
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('Tiekėjas grąžino tuščią atsakymą');
  }
  return text;
}

async function invokeSingle(providerName, model, opts) {
  const apiKey = process.env[PROVIDERS[providerName].envKey]?.trim();
  if (!apiKey) {
    const err = new Error(`Trūksta aplinkos kintamojo ${PROVIDERS[providerName].envKey}`);
    err.status = 401;
    err.isAuthError = true;
    throw err;
  }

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
  const baseOrder = forceProvider
    ? [forceProvider]
    : (ROLE_ORDER[role] || ROLE_ORDER.builder).filter((p) => !excludeProviders.includes(p));

  const errors = [];
  const authErrors = [];

  for (const providerName of baseOrder) {
    const cfg = PROVIDERS[providerName];
    if (!cfg) continue;

    const modelList = images.length > 0 ? cfg.visionModels : cfg.models;
    if (!modelList.length) continue;

    let providerAuthFailed = false;

    for (const model of modelList) {
      if (providerAuthFailed) break;

      try {
        console.log(`[AI Router] Role=${role} -> bandoma ${providerName}/${model}`);
        const rawText = await invokeSingle(providerName, model, {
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
  finalErr.authErrors = authErrors;
  finalErr.allAuthFailed = authErrors.length > 0 && authErrors.length === baseOrder.length;
  throw finalErr;
}
