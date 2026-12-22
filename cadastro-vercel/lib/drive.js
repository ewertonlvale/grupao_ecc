// Upload da foto do casal para uma pasta do Google Drive.
//
// Usa OAuth com refresh token da conta dona da pasta (a mesma que roda o
// Apps Script hoje). Conta de serviço não serve aqui: desde 2025 elas não
// têm cota e não conseguem criar arquivos em pastas do "Meu Drive".

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,size';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';

const EXTENSAO = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic' };

let tokenCache = { value: null, expiresAt: 0 };

export function driveConfigurado() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_REFRESH_TOKEN &&
    process.env.DRIVE_PASTA_ID
  );
}

async function accessToken() {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt - 60000) return tokenCache.value;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN
    }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error('Google OAuth: ' + (data.error_description || data.error || res.status));
  }
  tokenCache = { value: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return tokenCache.value;
}

/** "João & Maria" -> "foto_joao_maria_20261220-152233.jpg" */
export function nomeArquivoFoto(nomeCasal, agora = new Date()) {
  const base = String(nomeCasal)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .trim().replace(/\s+/g, '_')
    .substring(0, 50);
  const p = (n) => String(n).padStart(2, '0');
  // Horário de Fortaleza (UTC-3, sem horário de verão)
  const t = new Date(agora.getTime() - 3 * 3600 * 1000);
  const carimbo = `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}-${p(t.getUTCHours())}${p(t.getUTCMinutes())}${p(t.getUTCSeconds())}`;
  return `foto_${base || 'casal'}_${carimbo}.jpg`;
}

/**
 * Envia uma imagem (JPEG, salvo indicação) para a pasta configurada e deixa público para leitura.
 * @returns {Promise<{fileId: string, url: string}>}
 */
export async function enviarFoto(jpegBuffer, nomeArquivo, tipo = 'image/jpeg') {
  const token = await accessToken();
  const boundary = 'ecc' + Math.random().toString(36).slice(2);
  const meta = { name: nomeArquivo.replace(/jpg$/, EXTENSAO[tipo] || 'jpg'), parents: [process.env.DRIVE_PASTA_ID], mimeType: tipo };

  const corpo = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
      `--${boundary}\r\nContent-Type: ${tipo}\r\n\r\n`
    ),
    jpegBuffer,
    Buffer.from(`\r\n--${boundary}--`)
  ]);

  const up = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: corpo,
    signal: AbortSignal.timeout(20000)
  });
  const arquivo = await up.json();
  if (!up.ok || !arquivo.id) {
    throw new Error('Drive upload: ' + (arquivo.error?.message || up.status));
  }

  // Leitura pública (mesmo comportamento do Apps Script). Falha aqui não é fatal.
  try {
    await fetch(`${FILES_URL}/${arquivo.id}/permissions?supportsAllDrives=true`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      signal: AbortSignal.timeout(10000)
    });
  } catch (e) {
    console.warn('Compartilhamento da foto falhou:', e.message);
  }

  return {
    fileId: arquivo.id,
    url: `https://drive.google.com/thumbnail?id=${arquivo.id}&sz=w800`
  };
}

/** Baixa o conteúdo de um arquivo (usado pela arte de aniversário para ler a foto do casal). */
export async function baixarArquivo(fileId) {
  const token = await accessToken();
  const r = await fetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000)
  });
  if (!r.ok) throw new Error('Drive download: HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

/** Manda para a lixeira (usado quando o Odoo falha depois do upload). */
export async function lixeiraFoto(fileId) {
  const token = await accessToken();
  await fetch(`${FILES_URL}/${fileId}?supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
    signal: AbortSignal.timeout(10000)
  });
}
