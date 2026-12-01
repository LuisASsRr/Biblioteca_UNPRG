export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function checkedResponse(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (typeof init?.body === 'string') headers.set('Content-Type', 'application/json');

  const response = await fetch(`/api${path}`, { ...init, headers, credentials: 'same-origin' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const details = Array.isArray(body?.detail)
      ? body.detail.map((item: { loc?: unknown[]; msg?: string }) => [item.loc?.at(-1), item.msg].filter(Boolean).join(': ')).filter(Boolean)
      : [];
    const message = typeof body?.detail === 'string' ? body.detail : details[0] ?? 'La solicitud no se pudo completar.';
    throw new ApiError(response.status, message);
  }
  return response;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await checkedResponse(path, init);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function requestFile(path: string) {
  return (await checkedResponse(path)).blob();
}
