import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles/app.css';
import './styles/tailwind.css';
import './styles/workspace.css';
import './shared/ui/exchange-picker.css';
import App from './app/App';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
