import { createRoot } from 'react-dom/client';
import './styles.css';
import { tg } from './api';
import App from './App';
import Admin from './Admin';

tg?.ready?.(); tg?.expand?.(); tg?.setHeaderColor?.('#05060f'); tg?.setBackgroundColor?.('#05060f');
const isAdmin = location.pathname.replace(/\/$/, '') === '/admin';
createRoot(document.getElementById('root')!).render(isAdmin ? <Admin /> : <App />);
