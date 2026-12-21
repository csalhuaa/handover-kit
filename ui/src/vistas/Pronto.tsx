import { irA } from '../router';

const TEXTOS: Record<string, { titulo: string; texto: string }> = {
  hallazgos: { titulo: 'Hallazgos y pruebas', texto: 'Aquí verás los hallazgos abiertos y los resultados de las pruebas con su commit.' },
  datos: { titulo: 'Datos y licencias', texto: 'Aquí podrás recorrer las dependencias, el esquema de datos, la API y los hechos extraídos del repositorio.' },
  evidencia: { titulo: 'Evidencia visual', texto: 'Aquí verás las capturas y los diagramas, y cuáles ya no corresponden al commit entregado.' },
  acta: { titulo: 'Aceptación y acta', texto: 'Aquí se registrará la conformidad del cliente y se generará el acta.' },
};

export function Pronto({ vista }: { vista: string }) {
  const t = TEXTOS[vista] ?? { titulo: 'Sección', texto: '' };
  return (
    <main class="hoja" id="contenido" tabIndex={-1}>
      <div class="hoja-int">
        <h1>{t.titulo}</h1>
        <p class="pronto-aviso">Disponible en la siguiente versión.</p>
        <p class="pronto-texto">{t.texto} Mientras tanto, lo que afecta la entrega ya aparece en la bandeja.</p>
        <button class="boton sec" type="button" onClick={() => irA('bandeja')}>Abrir la bandeja</button>
      </div>
    </main>
  );
}
