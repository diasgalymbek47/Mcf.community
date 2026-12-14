import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/jira.css';
import { App } from './App';
import { loadFrontendConfigFromFile } from './settings/runtimeSettings';

async function bootstrap() {
  await loadFrontendConfigFromFile();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
