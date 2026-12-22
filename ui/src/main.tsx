import '@fontsource-variable/instrument-sans/wdth.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import { render } from 'preact';
import { App } from './App';
import { aplicarTema, leerPreferencia } from './preferencias';
import './estilos.css';

aplicarTema(leerPreferencia('tema', 'sistema')); // antes de pintar, para que no parpadee
render(<App />, document.getElementById('app')!);
