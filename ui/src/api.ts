import type { ApiError, InboxResponse, StateResponse, FileSnippet, NewReviewRequest, ReviewItem, ActionStart } from '../../src/ui/contract';

/** Error de la API con un mensaje que ya dice qué pasó y qué hacer. */
export class ApiFailure extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init });
  } catch {
    throw new ApiFailure('No se pudo hablar con handover. Revisa que `handover ui` siga abierto en la terminal.', 0);
  }
  if (res.status === 401) {
    throw new ApiFailure('La sesión caducó. Abre de nuevo la dirección que imprimió `handover ui` en la terminal.', 401);
  }
  if (!res.ok) {
    let detalle = '';
    try {
      detalle = ((await res.json()) as ApiError).error;
    } catch {
      /* sin cuerpo JSON */
    }
    throw new ApiFailure(detalle || `El servidor respondió ${res.status}. Vuelve a intentarlo.`, res.status);
  }
  return (await res.json()) as T;
}

export const getState = (): Promise<StateResponse> => request('/api/state');
export const getInbox = (): Promise<InboxResponse> => request('/api/inbox');

export function getFile(path: string, line: number, context = 3): Promise<FileSnippet> {
  const q = new URLSearchParams({ path, line: String(line), context: String(context) });
  return request(`/api/file?${q}`);
}

export function postReview(body: NewReviewRequest): Promise<ReviewItem> {
  return request('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

export function postAction(name: string, args: string[]): Promise<ActionStart> {
  return request('/api/actions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, args }) });
}
