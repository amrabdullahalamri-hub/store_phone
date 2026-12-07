// In-memory auth session tokens (never persisted in localStorage or sessionStorage)
let authToken: string | null = null;
let csrfToken: string | null = null;

export function setAuthSession(token: string | null, csrf: string | null) {
  authToken = token;
  csrfToken = csrf;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    isFormData?: boolean;
  } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {};

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  if (csrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  if (!options.isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    method,
    headers,
    body: options.isFormData
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();

  if (!response.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: string }).error)
        : 'حدث خطأ غير متوقع في الخادم.';
    throw new Error(errMsg);
  }

  return data as T;
}

export async function fetchProtectedImageBlobUrl(path: string): Promise<string> {
  const headers: Record<string, string> = {};
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(path, { headers });
  if (!res.ok) {
    throw new Error('تعذر تحميل الإيصال.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
