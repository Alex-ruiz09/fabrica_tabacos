import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/api/axios';

export const useAuthStore = defineStore('auth', () => {
  // Estado
  const user = ref(null);
  const token = ref(localStorage.getItem('token') || null);

  // Getters
  const isAuthenticated = computed(() => !!token.value);
  const userRole = computed(() => user.value?.rol || null);

  // Acciones
  async function login(email, password) {
    try {
      const response = await api.post('/auth/login', { email, password });
      
      // Guardar token
      token.value = response.data.token;
      localStorage.setItem('token', response.data.token);
      
      // Guardar usuario
      user.value = response.data.usuario;
      
      return response.data;
    } catch (error) {
      throw error;
    }
  }

  async function register(nombre, email, password, rol) {
    const response = await api.post('/auth/signup', { nombre, email, password, rol });
    return response.data;
  }

  function logout() {
    user.value = null;
    token.value = null;
    localStorage.removeItem('token');
  }

  return {
    user,
    token,
    isAuthenticated,
    userRole,
    login,
    register,
    logout,
  };
});