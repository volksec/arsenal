const TOKEN_KEY = 'pa::auth::token';

function getBaseUrl() {
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    return 'http://localhost:5000';
  }
  return '';
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(method, path, body = undefined, opts = {}) {
  const base = getBaseUrl();
  const url = `${base}${path}`;
  const token = getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers || {}),
  };

  const config = {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    ...opts,
  };

  // Remove our custom headers key from fetch config
  delete config.headers;
  config.headers = headers;

  const res = await fetch(url, config);

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const errData = await res.json();
      errMsg = errData.detail || errData.message || errMsg;
    } catch (_) {
      // ignore parse error
    }
    throw new Error(errMsg);
  }

  // Handle no-content responses
  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }

  return res;
}

// Auth
async function login(username, password) {
  const data = await request('POST', '/api/auth/login', { username, password });
  if (data.access_token) {
    setToken(data.access_token);
  }
  return data;
}

async function me() {
  return request('GET', '/api/auth/me');
}

async function totpVerify(partial_token, totp_code) {
  const data = await request('POST', '/api/auth/totp/verify', { partial_token, totp_code });
  if (data.access_token) setToken(data.access_token);
  return data;
}

async function totpSetup() {
  return request('POST', '/api/auth/totp/setup');
}

async function totpEnable(code) {
  return request('POST', '/api/auth/totp/enable', { code });
}

async function totpDisable() {
  return request('POST', '/api/auth/totp/disable');
}

// Jobs
async function getJobs() {
  return request('GET', '/api/jobs/');
}

async function getCompletedJobs() {
  return request('GET', '/api/jobs/completed');
}

async function deleteCompletedJobs(jobIds = []) {
  return request('DELETE', '/api/jobs/completed', { job_ids: jobIds });
}

async function createJob(target, steps, options = {}) {
  return request('POST', '/api/jobs/', { target, steps, options });
}

async function getJob(id) {
  return request('GET', `/api/jobs/${id}`);
}

async function pauseJob(id) {
  return request('POST', `/api/jobs/${id}/pause`);
}

async function resumeJob(id) {
  return request('POST', `/api/jobs/${id}/resume`);
}

async function cancelJob(id) {
  return request('DELETE', `/api/jobs/${id}`);
}

async function deleteReportTarget(target) {
  return request('DELETE', `/api/reports/${encodeURIComponent(target)}`);
}

// Reports
async function getReportTargets() {
  return request('GET', '/api/reports/');
}

async function getSubdomains(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/subdomains`);
}

async function getHttpx(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/httpx`);
}

async function getNuclei(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/nuclei`);
}

async function getReconDiff(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/diff`);
}

async function getScreenshots(target, page = 1, pageSize = 20) {
  return request(
    'GET',
    `/api/reports/${encodeURIComponent(target)}/screenshots?page=${page}&page_size=${pageSize}`
  );
}

function screenshotUrl(target, filename) {
  const base = getBaseUrl();
  const token = getToken();
  return `${base}/api/reports/${encodeURIComponent(target)}/screenshots/${encodeURIComponent(filename)}${token ? `?token=${token}` : ''}`;
}

async function exportReport(target) {
  const base = getBaseUrl();
  const token = getToken();
  const url = `${base}/api/reports/${encodeURIComponent(target)}/export`;
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Export failed: HTTP ${res.status}`);
  return res;
}

// System
async function getSystemStats() {
  return request('GET', '/api/system/stats');
}

async function getTools() {
  return request('GET', '/api/system/tools');
}

async function installTool(name) {
  return request('POST', `/api/system/tools/${encodeURIComponent(name)}/install`);
}

async function getWordlistInfo(path, previewLines = 20) {
  const qs = new URLSearchParams({ path, preview_lines: previewLines });
  return request('GET', `/api/system/wordlist-info?${qs}`);
}

async function getWordlists() {
  return request('GET', '/api/system/wordlists');
}

async function uploadWordlist(file) {
  const base = getBaseUrl();
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${base}/api/system/wordlists/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

async function deleteWordlist(filename) {
  return request('DELETE', `/api/system/wordlists/${encodeURIComponent(filename)}`);
}

// Logs
async function getLogs(params = {}) {
  const qs = new URLSearchParams();
  if (params.source) qs.set('source', params.source);
  if (params.level) qs.set('level', params.level);
  if (params.search) qs.set('search', params.search);
  if (params.limit != null) qs.set('limit', params.limit);
  if (params.offset != null) qs.set('offset', params.offset);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return request('GET', `/api/logs/${query}`);
}

// Monitors
async function getMonitors() {
  return request('GET', '/api/monitors/');
}

async function addMonitor(data) {
  return request('POST', '/api/monitors/', data);
}

async function deleteMonitor(id) {
  return request('DELETE', `/api/monitors/${id}`);
}

// Audit log
async function getAuditLog(params = {}) {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', params.limit);
  if (params.offset) qs.set('offset', params.offset);
  if (params.action) qs.set('action', params.action);
  if (params.actor) qs.set('actor', params.actor);
  return request('GET', `/api/audit/${qs.toString() ? '?' + qs : ''}`);
}

async function verifyAuditChain() {
  return request('GET', '/api/audit/verify');
}

// Users
async function getUsers() {
  return request('GET', '/api/users/');
}

async function createUser(data) {
  return request('POST', '/api/users/', data);
}

async function updateUser(id, data) {
  return request('PUT', `/api/users/${id}`, data);
}

async function deleteUser(id) {
  return request('DELETE', `/api/users/${id}`);
}

// Settings
async function getSettings() {
  return request('GET', '/api/settings/');
}

async function updateSettings(data) {
  return request('PUT', '/api/settings/', data);
}

// AI Assistant
async function aiStatus() {
  return request('GET', '/api/ai/status');
}

async function getAiConfig() {
  return request('GET', '/api/ai/config');
}

async function updateAiConfig(data) {
  return request('PUT', '/api/ai/config', data);
}

async function aiChat(messages, context = null) {
  return request('POST', '/api/ai/chat', { messages, context });
}

async function aiGenerateReport(findings, target = null, report_type = 'pentest', language = 'pt') {
  return request('POST', '/api/ai/generate-report', { findings, target, report_type, language });
}

async function aiTriage(title, description = '', url = '', scope = 'web') {
  return request('POST', '/api/ai/triage', { title, description, url, scope });
}

// SSL/TLS
async function sslAnalyze(host, port = 443) {
  return request('POST', '/api/ssl/analyze', { host, port });
}

// PDF export
async function pdfStatus() {
  return request('GET', '/api/pdf/status');
}

async function exportReportPDF(title, markdown) {
  const base = getBaseUrl();
  const token = getToken();
  const res = await fetch(`${base}/api/pdf/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ title, markdown }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res;
}

// OCR
async function ocrStatus() {
  return request('GET', '/api/ocr/status');
}

async function ocrExtract(image_b64, lang = 'por+eng') {
  return request('POST', '/api/ocr/extract', { image_b64, lang });
}

// Integrations (Notion / Jira / Slack)
async function integrationsStatus() {
  return request('GET', '/api/integrations/status');
}

async function exportToNotion(data) {
  return request('POST', '/api/integrations/notion/export', data);
}

async function exportToJira(data) {
  return request('POST', '/api/integrations/jira/export', data);
}

async function exportToSlack(data) {
  return request('POST', '/api/integrations/slack/export', data);
}

async function getIntegrationsConfig() {
  return request('GET', '/api/integrations/config');
}

async function updateIntegrationsConfig(data) {
  return request('PUT', '/api/integrations/config', data);
}

// Bug Programs (HackerOne / Bugcrowd)
async function programsStatus() {
  return request('GET', '/api/programs/status');
}

async function getHackerOnePrograms() {
  return request('GET', '/api/programs/hackerone');
}

async function getBugcrowdPrograms() {
  return request('GET', '/api/programs/bugcrowd');
}

async function getProgramsConfig() {
  return request('GET', '/api/programs/config');
}

async function updateProgramsConfig(data) {
  return request('PUT', '/api/programs/config', data);
}

// Sessions
async function getSessions() {
  return request('GET', '/api/auth/sessions');
}

async function revokeSession(jti) {
  return request('DELETE', `/api/auth/sessions/${encodeURIComponent(jti)}`);
}

async function revokeAllSessions() {
  return request('DELETE', '/api/auth/sessions');
}

// Notifications
async function getNotificationsConfig() {
  return request('GET', '/api/notifications/config');
}

async function updateNotificationsConfig(data) {
  return request('PUT', '/api/notifications/config', data);
}

async function testNotifications() {
  return request('POST', '/api/notifications/test');
}

// DOCX export
async function docxStatus() {
  return request('GET', '/api/docx/status');
}

async function exportReportDocx(data) {
  const base = getBaseUrl();
  const token = getToken();
  const res = await fetch(`${base}/api/docx/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res;
}

// Nuclei Custom Templates
async function getNucleiTemplates() {
  return request('GET', '/api/nuclei-templates/');
}

async function uploadNucleiTemplate(file) {
  const base = getBaseUrl();
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${base}/api/nuclei-templates/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

async function deleteNucleiTemplate(filename) {
  return request('DELETE', `/api/nuclei-templates/${encodeURIComponent(filename)}`);
}

async function getNucleiTemplateContent(filename) {
  return request('GET', `/api/nuclei-templates/${encodeURIComponent(filename)}/content`);
}

// SysReptor
async function sysreptorStatus() {
  return request('GET', '/api/sysreptor/status');
}

async function getSysreptorConfig() {
  return request('GET', '/api/sysreptor/config');
}

async function updateSysreptorConfig(data) {
  return request('PUT', '/api/sysreptor/config', data);
}

async function getSysreptorProjects() {
  return request('GET', '/api/sysreptor/projects');
}

async function getSysreptorTemplates() {
  return request('GET', '/api/sysreptor/templates');
}

async function sysreptorImportJson(data) {
  return request('POST', '/api/sysreptor/import/json', data);
}

async function asnLookup(target) {
  return request('POST', '/api/asn/lookup', { target });
}

async function aiAnalyzeDiff(target, diff, language = 'pt') {
  return request('POST', '/api/ai/analyze-diff', { target, diff, language });
}

async function aiExecutiveSummary(findings, target, language = 'pt', company = '') {
  return request('POST', '/api/ai/executive-summary', { findings, target, language, company });
}

async function createGithubIssue(title, body, severity, labels) {
  return request('POST', '/api/integrations/github/issue', { title, body, severity, labels });
}

async function getTakeover(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/takeover`);
}

async function getJsSecrets(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/js-secrets`);
}

async function getCloudAssets(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/cloud-assets`);
}

async function getOllamaModels() {
  return request('GET', '/api/ai/models');
}

async function getNmapPorts(target) {
  return request('GET', `/api/reports/${encodeURIComponent(target)}/nmap-ports`);
}

async function graphqlIntrospect(url, authHeader = '', extraHeaders = {}) {
  return request('POST', '/api/tools/graphql-introspect', { url, auth_header: authHeader, headers: extraHeaders });
}

async function defectdojoExport(findings, engagement_name = 'PentestArsenal Import', product_id = '') {
  return request('POST', '/api/integrations/defectdojo/export', { findings, engagement_name, product_id: product_id || undefined })
}

async function splunkPush(findings, source = 'pentest-arsenal') {
  return request('POST', '/api/integrations/splunk/push', { findings, source })
}

async function elasticPush(findings, source = 'pentest-arsenal') {
  return request('POST', '/api/integrations/elastic/push', { findings, source })
}

async function exportAuditLog(format = 'json') {
  const base = getBaseUrl();
  const token = getToken();
  const res = await fetch(`${base}/api/audit/export?format=${format}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

async function sysreptorImportPull(project_id) {
  return request('POST', '/api/sysreptor/import/pull', { project_id });
}

async function sysreptorExportJson(data) {
  return request('POST', '/api/sysreptor/export/json', data);
}

async function sysreptorExportZip(data) {
  const base = getBaseUrl();
  const token = getToken();
  const res = await fetch(`${base}/api/sysreptor/export/zip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

async function sysreptorExportPush(data) {
  return request('POST', '/api/sysreptor/export/push', data);
}

async function sysreptorSync(data) {
  return request('POST', '/api/sysreptor/sync', data);
}

async function httpReplay(raw_request, base_url = '', follow_redirects = false, timeout_s = 15) {
  return request('POST', '/api/tools/http-replay', { raw_request, base_url, follow_redirects, timeout_s });
}

async function whoisLookup(query) {
  return request('POST', '/api/tools/whois', { query });
}

export const api = {
  setToken,
  clearToken,
  getToken,
  request,
  login,
  me,
  totpVerify,
  totpSetup,
  totpEnable,
  totpDisable,
  getJobs,
  getCompletedJobs,
  deleteCompletedJobs,
  deleteReportTarget,
  createJob,
  getJob,
  pauseJob,
  resumeJob,
  cancelJob,
  getReportTargets,
  getSubdomains,
  getHttpx,
  getNuclei,
  getReconDiff,
  getScreenshots,
  screenshotUrl,
  exportReport,
  getSystemStats,
  getTools,
  installTool,
  getWordlistInfo,
  getWordlists,
  uploadWordlist,
  deleteWordlist,
  getLogs,
  getMonitors,
  addMonitor,
  deleteMonitor,
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  getSettings,
  updateSettings,
  aiStatus,
  getAiConfig,
  updateAiConfig,
  aiChat,
  aiGenerateReport,
  aiTriage,
  sslAnalyze,
  pdfStatus,
  exportReportPDF,
  ocrStatus,
  ocrExtract,
  integrationsStatus,
  exportToNotion,
  exportToJira,
  exportToSlack,
  getIntegrationsConfig,
  updateIntegrationsConfig,
  programsStatus,
  getHackerOnePrograms,
  getBugcrowdPrograms,
  getProgramsConfig,
  updateProgramsConfig,
  getSessions,
  revokeSession,
  revokeAllSessions,
  getNotificationsConfig,
  updateNotificationsConfig,
  testNotifications,
  getAuditLog,
  verifyAuditChain,
  docxStatus,
  exportReportDocx,
  getNucleiTemplates,
  uploadNucleiTemplate,
  deleteNucleiTemplate,
  getNucleiTemplateContent,
  sysreptorStatus,
  getSysreptorConfig,
  updateSysreptorConfig,
  getSysreptorProjects,
  getSysreptorTemplates,
  sysreptorImportJson,
  sysreptorImportPull,
  sysreptorExportJson,
  sysreptorExportZip,
  sysreptorExportPush,
  sysreptorSync,
  asnLookup,
  aiAnalyzeDiff,
  aiExecutiveSummary,
  getTakeover,
  getJsSecrets,
  getCloudAssets,
  createGithubIssue,
  getOllamaModels,
  getNmapPorts,
  graphqlIntrospect,
  exportAuditLog,
  defectdojoExport,
  splunkPush,
  elasticPush,
  httpReplay,
  whoisLookup,
};
