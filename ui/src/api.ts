import type {
  AcceptanceResponse,
  ActivityResponse,
  DeliveryResponse,
  DocumentListResponse, ManualView,
  DeliveryUpdate,
  ActionStart,
  ApiError,
  CaseUpdate,
  DataPage,
  DependencyRow,
  DocumentView,
  PlanResponse,
  PlanUpdate,
  EndpointRow,
  EvidenceResponse,
  FileSnippet,
  FindingUpdate,
  FindingView,
  FindingsResponse,
  InboxResponse,
  LicenseUpdate,
  NewObservation,
  NewReviewRequest,
  NotesKind,
  NotesUpdate,
  ObservationUpdate,
  ResultsResponse,
  ReviewItem,
  ReviewStatus,
  SetupRequest,
  SetupResponse,
  StateResponse,
  TableRow,
  ToolsResponse,
  TraceabilityResponse,
} from '../../src/ui/contract';

/** Error de la API con un mensaje que ya dice qué pasó y qué hacer. */
export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** En un 409: el contenido y el etag actuales del archivo. */
    readonly actual?: { current?: unknown; etag?: string },
  ) {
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
    let cuerpo: ApiError | null = null;
    try {
      cuerpo = (await res.json()) as ApiError;
    } catch {
      /* sin cuerpo JSON */
    }
    throw new ApiFailure(cuerpo?.error || `El servidor respondió ${res.status}. Vuelve a intentarlo.`, res.status, cuerpo ? { current: cuerpo.current, etag: cuerpo.etag } : undefined);
  }
  return (await res.json()) as T;
}

const sinComillas = (etag: string | null): string | null => (etag ? etag.replace(/^W\//, '').replace(/^"|"$/g, '') : null);

/** PATCH o POST con If-Match; devuelve el cuerpo y el etag nuevo del archivo. */
async function enviarConEtag<T>(method: 'PATCH' | 'POST', path: string, etag: string | null, cuerpo: unknown): Promise<{ cuerpo: T; etag: string | null }> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'If-Match': etag ? `"${etag}"` : '*' },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    throw new ApiFailure('No se pudo hablar con handover. Revisa que `handover ui` siga abierto en la terminal.', 0);
  }
  if (res.status === 401) throw new ApiFailure('La sesión caducó. Abre de nuevo la dirección que imprimió `handover ui` en la terminal.', 401);
  if (!res.ok) {
    let c: ApiError | null = null;
    try {
      c = (await res.json()) as ApiError;
    } catch {
      /* sin cuerpo JSON */
    }
    throw new ApiFailure(c?.error || `El servidor respondió ${res.status}. Vuelve a intentarlo.`, res.status, c ? { current: c.current, etag: c.etag } : undefined);
  }
  return { cuerpo: (await res.json()) as T, etag: sinComillas(res.headers.get('ETag')) };
}

const patchConEtag = <T,>(path: string, etag: string | null, cuerpo: unknown) => enviarConEtag<T>('PATCH', path, etag, cuerpo);

export const getState = (): Promise<StateResponse> => request('/api/state');
export const getInbox = (): Promise<InboxResponse> => request('/api/inbox');

export function getFile(path: string, line: number, context = 3): Promise<FileSnippet> {
  const q = new URLSearchParams({ path, line: String(line), context: String(context) });
  return request(`/api/file?${q}`);
}

export function postReview(body: NewReviewRequest): Promise<ReviewItem> {
  return request('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

/** Notas de revisión de un documento, o de todo el paquete, con el etag de review.yaml. */
export const getReviews = (documento?: string): Promise<{ items: ReviewItem[]; etag: string | null }> =>
  request(`/api/review${documento ? `?document=${encodeURIComponent(documento)}` : ''}`);

export const patchReview = (id: string, etag: string | null, status: ReviewStatus) =>
  patchConEtag<ReviewItem>(`/api/review/${encodeURIComponent(id)}`, etag, { status });

export const getSetup = (): Promise<SetupResponse> => request('/api/setup');
export const postSetup = (cuerpo: SetupRequest): Promise<SetupResponse> =>
  request('/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });

/** El mismo archivo, como descarga. */
export const descarga = (url: string): string => `${url}&download=1`;

export function postAction(name: string, args: string[]): Promise<ActionStart> {
  return request('/api/actions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, args }) });
}

export const getFindings = (): Promise<FindingsResponse> => request('/api/findings');
export const getResults = (): Promise<ResultsResponse> => request('/api/results');
export const getEvidence = (): Promise<EvidenceResponse> => request('/api/evidence');
export const getDocument = (tipo: string): Promise<DocumentView> => request(`/api/documents/${encodeURIComponent(tipo)}`);

export const patchFinding = (id: string, etag: string | null, cambios: FindingUpdate) =>
  patchConEtag<FindingView>(`/api/findings/${encodeURIComponent(id)}`, etag, cambios);

export interface FiltroDatos {
  q: string;
  attention: boolean;
  page: number;
}

export function getData(kind: 'dependencies', f: FiltroDatos): Promise<DataPage<DependencyRow>>;
export function getData(kind: 'schema', f: FiltroDatos): Promise<DataPage<TableRow>>;
export function getData(kind: 'api', f: FiltroDatos): Promise<DataPage<EndpointRow>>;
export function getData(kind: NotesKind, f: FiltroDatos): Promise<DataPage<DependencyRow | TableRow | EndpointRow>> {
  const q = new URLSearchParams({ page: String(f.page) });
  if (f.q.trim()) q.set('q', f.q.trim());
  if (f.attention) q.set('attention', '1');
  return request(`/api/data/${kind}?${q}`);
}

export const patchNotes = (kind: NotesKind, etag: string | null, cambio: NotesUpdate) =>
  patchConEtag<unknown>(`/api/notes/${kind}`, etag, cambio);

export const patchLicense = (etag: string | null, cambio: LicenseUpdate) =>
  patchConEtag<LicenseUpdate>('/api/notes/dependencies', etag, cambio);

export const getActivity = (): Promise<ActivityResponse> => request('/api/activity');
export const getDelivery = (): Promise<DeliveryResponse> => request('/api/delivery');
export const patchDelivery = (etag: string, cambios: DeliveryUpdate) => patchConEtag<DeliveryResponse>('/api/delivery', etag, cambios);

export const getPlan = (): Promise<PlanResponse> => request('/api/plan');
export const patchPlan = (etag: string, cambio: PlanUpdate) => patchConEtag<PlanResponse>('/api/plan', etag, cambio);

export const getDocuments = (): Promise<DocumentListResponse> => request('/api/documents');
export const patchDocument = (type: string, etag: string, cambio: { included: boolean } | { view: ManualView }) =>
  patchConEtag<DocumentListResponse>(`/api/documents/${encodeURIComponent(type)}`, etag, cambio);

export const getTools = (refresh = false): Promise<ToolsResponse> => request(`/api/tools${refresh ? '?refresh=1' : ''}`);

export const getAcceptance = (): Promise<AcceptanceResponse> => request('/api/acceptance');
export const getTraceability = (): Promise<TraceabilityResponse> => request('/api/acceptance/traceability');

export const patchCase = (id: string, etag: string | null, cambios: CaseUpdate) =>
  patchConEtag<AcceptanceResponse>(`/api/acceptance/cases/${encodeURIComponent(id)}`, etag, cambios);

export const postObservation = (etag: string | null, nueva: NewObservation) =>
  enviarConEtag<AcceptanceResponse>('POST', '/api/acceptance/observations', etag, nueva);

export const patchObservation = (id: string, etag: string | null, cambios: ObservationUpdate) =>
  patchConEtag<AcceptanceResponse>(`/api/acceptance/observations/${encodeURIComponent(id)}`, etag, cambios);
