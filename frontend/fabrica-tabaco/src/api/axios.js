import axios from 'axios';

// Creamos una instancia de Axios con la URL base de tu backend
const api = axios.create({
  baseURL: 'http://localhost:3000/api', // Asegúrate de que este sea el puerto de tu backend
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor para añadir el token JWT automáticamente
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export default api;