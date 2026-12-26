import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { ActivityResponse, DocumentListResponse, ManualView, FindingsResponse, InboxItem, PlanResponse, ReviewItem, SetupResponse, StateResponse } from '../../src/ui/contract';
import { ApiFailure, getActivity, getDocuments, getFindings, patchDocument, getInbox, getPlan, getReviews, getState } from './api';
import { suscribir } from './eventos';
import { decisionDe } from './tuyo';

export interface Datos {
  state: StateResponse | null;
  /** Sin los huecos de las plantillas: mientras nadie escriba el documento no son preguntas para la persona. */
  items: InboxItem[];
  /** Respuestas, comentarios y pedidos de cambio de todo el paquete. */
  notas: ReviewItem[];
  notasEtag: string | null;
  /** findings.yaml, para decidir sobre los hallazgos sin salir de la pantalla. */
  hallazgos: FindingsResponse | null;
  /** Cambios recientes en el paquete que no hizo esta interfaz. */
  actividad: ActivityResponse | null;
  /** Hubo cambios hace poco: probablemente el agente sigue trabajando. */
  trabajando: boolean;
  /** Los documentos del manifiesto, también los que quedaron fuera de la entrega. */
  documentos: DocumentListResponse | null;
  /** El último que se dejó fuera, para poder deshacer. */
  ultimoFuera: { type: string; title: string } | null;
  /** Deja un documento fuera de la entrega o lo vuelve a incluir; devuelve el mensaje de error o null. */
  incluir: (type: string, dentro: boolean) => Promise<string | null>;
  /** Cambia la vista de un manual de usuario; devuelve qué hay que repetir, o el error. */
  cambiarVista: (type: string, view: ManualView) => Promise<{ error?: string; aviso?: string }>;
  setup: SetupResponse | null;
  /** Las decisiones de la entrega. */
  plan: PlanResponse | null;
  error: string | null;
  cargando: boolean;
  recargar: () => void;
  /** Marca un pendiente como respondido sin esperar a la siguiente lectura de la bandeja. */
  respondido: (id: string, nota: ReviewItem) => void;
  /** Anota la decisión sobre un hallazgo; reemplaza a la anterior. */
  decidido: (nota: ReviewItem) => void;
}

export const DatosCtx = createContext<Datos>({ state: null, items: [], notas: [], notasEtag: null, hallazgos: null, actividad: null, trabajando: false, documentos: null, ultimoFuera: null, incluir: async () => null, cambiarVista: async () => ({}), setup: null, plan: null, error: null, cargando: true, recargar: () => {}, respondido: () => {}, decidido: () => {} });
export const useDatos = (): Datos => useContext(DatosCtx);

/** Estado y bandeja, con recarga cuando el servidor avisa de cambios en el paquete (GET /api/events). */
export function useCargaDatos(setup: SetupResponse | null): Datos {
  const [state, setState] = useState<StateResponse | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [revision, setRevision] = useState<{ items: ReviewItem[]; etag: string | null }>({ items: [], etag: null });
  const [error, setError] = useState<string | null>(null);
  const [hallazgos, setHallazgos] = useState<FindingsResponse | null>(null);
  const [actividad, setActividad] = useState<ActivityResponse | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [documentos, setDocumentos] = useState<DocumentListResponse | null>(null);
  const [ultimoFuera, setUltimoFuera] = useState<{ type: string; title: string } | null>(null);
  const [cargando, setCargando] = useState(true);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const pedido = useRef({ state: 0, inbox: 0 });

  // Una sola lectura para todas las pantallas. El estado (el sello) y la bandeja llegan por separado: el sello no espera a la bandeja.
  const recargar = useCallback(() => {
    const falla = (e: unknown): string => (e instanceof ApiFailure ? e.message : 'No se pudo leer el expediente. Vuelve a intentarlo.');
    const n = ++pedido.current.state;
    getState()
      .then((s) => {
        if (n !== pedido.current.state) return; // llegó una respuesta más nueva
        setState(s);
        setError(null);
      })
      .catch((e: unknown) => {
        if (n === pedido.current.state) setError(falla(e));
      })
      .finally(() => {
        if (n === pedido.current.state) setCargando(false);
      });
    const m = ++pedido.current.inbox;
    getInbox()
      .then((i) => {
        if (m === pedido.current.inbox) setItems(i.items);
      })
      .catch((e: unknown) => {
        if (m === pedido.current.inbox) setError(falla(e));
      });
    getReviews()
      .then((r) => {
        if (m === pedido.current.inbox) setRevision(r);
      })
      .catch(() => {}); // el aviso de error ya sale de la bandeja
    getPlan()
      .then((p) => {
        if (m === pedido.current.inbox) setPlan(p);
      })
      .catch(() => {});
    getDocuments()
      .then((d) => {
        if (m === pedido.current.inbox) setDocumentos(d);
      })
      .catch(() => {});
    getFindings()
      .then((f) => {
        if (m === pedido.current.inbox) setHallazgos(f);
      })
      .catch(() => {}); // un findings.yaml inválido ya lo marca la revisión
  }, []);

  const leerActividad = useCallback(() => {
    getActivity()
      .then((a) => {
        setActividad(a);
        setAhora(Date.now());
      })
      .catch(() => {});
  }, []);

  // El paso del tiempo apaga el aviso de actividad; no se vuelve a preguntar al servidor.
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    recargar();
    leerActividad();
    return suscribir((msg) => {
      if (msg.type !== 'action' || msg.state === 'finished') leerActividad();
      if (msg.type === 'reconexion' || (msg.type === 'action' && msg.state === 'finished')) recargar();
      else if (msg.type === 'changed' && msg.areas.some((a) => a === 'state' || a === 'inbox' || a === 'review' || a === 'findings' || a === 'acceptance')) recargar();
    });
  }, [recargar, leerActividad]);

  const incluir = useCallback(
    async (type: string, dentro: boolean): Promise<string | null> => {
      try {
        const actual = documentos ?? (await getDocuments());
        const r = await patchDocument(type, actual.etag, { included: dentro });
        setDocumentos(r.cuerpo);
        setUltimoFuera(dentro ? null : { type, title: r.cuerpo.documents.find((d) => d.type === type)?.title ?? type });
        recargar();
        return null;
      } catch (e) {
        if (e instanceof ApiFailure && e.status === 409) {
          setDocumentos(e.actual?.current as DocumentListResponse);
          return 'handover.yaml cambió mientras tanto. No se hizo el cambio; vuelve a intentarlo.';
        }
        return e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.';
      }
    },
    [documentos, recargar],
  );

  const cambiarVista = useCallback(
    async (type: string, view: ManualView): Promise<{ error?: string; aviso?: string }> => {
      try {
        const actual = documentos ?? (await getDocuments());
        const r = await patchDocument(type, actual.etag, { view });
        setDocumentos(r.cuerpo);
        recargar();
        return { aviso: r.cuerpo.change?.message };
      } catch (e) {
        if (e instanceof ApiFailure && e.status === 409) {
          setDocumentos(e.actual?.current as DocumentListResponse);
          return { error: 'handover.yaml cambió mientras tanto. No se hizo el cambio; vuelve a intentarlo.' };
        }
        return { error: e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.' };
      }
    },
    [documentos, recargar],
  );

  const decidido = useCallback((nota: ReviewItem) => {
    setRevision((r) => ({ ...r, items: [...r.items.filter((n) => n.id !== nota.id).map((n) => (n.target.finding === nota.target.finding && n.status === 'open' ? { ...n, status: 'dismissed' as const } : n)), nota] }));
  }, []);

  const respondido = useCallback((id: string, nota: ReviewItem) => {
    setItems((x) => x.map((i) => (i.id === id ? { ...i, reviewId: nota.id } : i)));
    setRevision((r) => (r.items.some((n) => n.id === nota.id) ? r : { ...r, items: [...r.items, nota] }));
  }, []);

  const plantillas = new Set(state?.folios.filter((f) => f.content === 'template').map((f) => f.type));
  // Los huecos de un documento sin escribir no son pendientes sueltos: lo que falta es escribirlo.
  // Lo que quedó fuera de la entrega desaparece enseguida, sin esperar a que se recalcule el estado.
  const fuera = new Set(documentos?.documents.filter((d) => !d.included).map((d) => d.type));
  const entregado = state && fuera.size ? { ...state, folios: state.folios.filter((f) => !fuera.has(f.type)) } : state;
  const visibles = items.filter((i) => !i.document || (!plantillas.has(i.document) && !fuera.has(i.document)));

  // Un hallazgo que ya no está abierto deja de ser pendiente; si aprobaste que lo corrija el agente, pasa a ser suyo.
  const repartidos = visibles.flatMap((i): InboxItem[] => {
    if (!i.finding) return [i];
    const f = hallazgos?.findings.find((x) => x.id === i.finding);
    if (f && f.status !== 'open') return [];
    const decision = decisionDe(revision.items, i.finding)?.decision;
    return [decision ? { ...i, decision, ...(decision === 'agent' ? { owner: 'agent' as const } : {}) } : i];
  });
  const trabajando = !!actividad?.at && ahora - new Date(actividad.at).getTime() < actividad.windowMs;

  const notas = fuera.size ? revision.items.filter((n) => !n.target.document || !fuera.has(n.target.document)) : revision.items;

  return { state: entregado, plan, documentos, ultimoFuera, incluir, cambiarVista, items: repartidos, hallazgos, actividad, trabajando, decidido, respondido, notas, notasEtag: revision.etag, setup, error, cargando, recargar };
}
