import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@/styles/global.css';
import App from '@/App';

// o site foi atualizado com a página aberta: os pedaços antigos não existem mais
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('cabide:reload'));
  if (Date.now() - last < 30_000) return; // já tentou agora há pouco: deixa o erro aparecer
  event.preventDefault();
  sessionStorage.setItem('cabide:reload', String(Date.now()));
  location.reload();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
