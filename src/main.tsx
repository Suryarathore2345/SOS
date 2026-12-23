import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ThemeProvider } from './lib/theme';
import { CurrentTripProvider } from './lib/currentTrip';

createRoot(document.getElementById('root')!).render(
  <StrictMode><ThemeProvider><CurrentTripProvider><App /></CurrentTripProvider></ThemeProvider></StrictMode>,
);
