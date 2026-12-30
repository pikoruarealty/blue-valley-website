import { paint } from './paint.js';
const all = [...paint()]; postMessage(all, all.map(p => p[2].buffer));
