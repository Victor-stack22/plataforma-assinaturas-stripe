import axios from 'axios';

export const api = axios.create({
  baseURL: 'http://localhost:3333',
});

// Antes de cada requisição sair para o Back-end, anexa o Token JWT se existir
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('@assinaturas:token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});