function getConfig() {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPOSITORY?.trim();
  if (!token || !repo) {
    throw new Error('Trūksta GITHUB_TOKEN arba GITHUB_REPOSITORY kintamųjų');
  }
  return { token, repo };
}

export async function ghRequest(apiPath, { method = 'GET', body } = {}) {
  const { token, repo } = getConfig();
  const url = `https://api.github.com/repos/${repo}${apiPath}`;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000)
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const err = new Error(`GitHub API ${method} ${apiPath} -> HTTP ${res.status}: ${String(text).slice(0, 240)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function ensureLabel(name, color, description = '') {
  try {
    await ghRequest('/labels', {
      method: 'POST',
      body: { name, color, description }
    });
  } catch (err) {
    if (err.status !== 422) {
      console.warn(`[GitHub] Nepavyko sukurti etiketės "${name}": ${err.message}`);
    }
  }
}

export async function createIssue({ title, body, labels = [] }) {
  return ghRequest('/issues', {
    method: 'POST',
    body: { title, body, labels }
  });
}

export async function getIssue(issueNumber) {
  return ghRequest(`/issues/${issueNumber}`);
}

export async function listIssues({ state = 'open', labels = [] } = {}) {
  const params = new URLSearchParams({ state, per_page: '50' });
  if (labels.length > 0) {
    params.set('labels', labels.join(','));
  }
  return ghRequest(`/issues?${params.toString()}`);
}

export async function setIssueLabels(issueNumber, labels) {
  return ghRequest(`/issues/${issueNumber}`, {
    method: 'PATCH',
    body: { labels }
  });
}

export async function createPullRequest({ title, body, head, base = 'main' }) {
  return ghRequest('/pulls', {
    method: 'POST',
    body: { title, body, head, base }
  });
}

export async function commentOnIssue(issueNumber, body) {
  return ghRequest(`/issues/${issueNumber}/comments`, {
    method: 'POST',
    body: { body }
  });
}
