export const BACKEND_URL = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_BACKEND_URL)
  || (typeof process !== 'undefined' && process.env && process.env.REACT_APP_BACKEND_URL)
  || 'http://localhost:5001';

export const MEET_BACKEND_URL = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_MEET_BACKEND_URL)
  || (typeof process !== 'undefined' && process.env && process.env.REACT_APP_MEET_BACKEND_URL)
  || BACKEND_URL;