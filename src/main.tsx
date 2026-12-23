import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ThemeProvider } from './lib/theme';
import { AuthProvider } from './lib/auth';
import { CurrentTripProvider } from './lib/currentTrip';

createRoot(document.getElementById('root')!).render(
  <StrictMode><ThemeProvider><AuthProvider><CurrentTripProvider><App /></CurrentTripProvider></AuthProvider></ThemeProvider></StrictMode>,
);
