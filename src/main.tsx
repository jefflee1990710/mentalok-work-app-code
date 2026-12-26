/** @module workcode/main */
import {createRoot} from 'react-dom/client';
import {App} from './App.js';
import '@mentalok.io/app-sdk/theme.css';
import './style.css';

createRoot(document.getElementById('root')!).render(<App/>);
