import { theme } from './themes.js';
document.documentElement.dataset.theme = theme();
if (document.documentElement.dataset.theme === 'atlas') {
  await import('./atlas/Atlas.jsx');
} else {
  await import('./classic.jsx');
}
