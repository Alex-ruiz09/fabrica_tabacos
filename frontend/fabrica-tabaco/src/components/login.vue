
<script setup>
import { ref } from 'vue'
import '../assets/login.css'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

// Variables reactivas del formulario
const email = ref('')
const password = ref('')
const errorMessage = ref('')
const isLoading = ref(false)

const router = useRouter()
const authStore = useAuthStore()

const handleLogin = async () => {
  // 1. Limpiar errores previos
  errorMessage.value = ''
  isLoading.value = true

  try {
    // 2. Llamar a la acción de Pinia (que a su vez llama a la API)
    await authStore.login(email.value, password.value)

    // 3. Si el login es exitoso, redirigir al dashboard
    router.push('/')
    
  } catch (error) {
    // 4. Manejo de errores (Credenciales incorrectas, usuario inactivo, etc.)
    if (error.response && error.response.data && error.response.data.error) {
      errorMessage.value = error.response.data.error
    } else {
      errorMessage.value = 'Error al conectar con el servidor. Intenta de nuevo.'
    }
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="flex items-center justify-center min-h-screen bg-gray-100">
    <div class="card w-full max-w-md">
      <h2 class="text-2xl font-bold text-center mb-6 text-tabaco-dark">Iniciar Sesión</h2>
      
      <!-- Mensaje de error -->
      <div v-if="errorMessage" class="bg-red-100 text-red-700 p-3 rounded mb-4 text-sm">
        {{ errorMessage }}
      </div>

      <form @submit.prevent="handleLogin">
        <div class="mb-4">
          <label class="block text-sm font-medium mb-1">Correo Electrónico</label>
          <input 
            v-model="email" 
            type="email" 
            required 
            class="input-field" 
            placeholder="admin@fabrica.com"
          />
        </div>

        <div class="mb-6">
          <label class="block text-sm font-medium mb-1">Contraseña</label>
          <input 
            v-model="password" 
            type="password" 
            required 
            class="input-field" 
            placeholder="••••••••"
          />
        </div>

        <button 
          type="submit" 
          class="btn-primary w-full flex justify-center items-center"
          :disabled="isLoading"
        >
          <span v-if="isLoading">Cargando...</span>
          <span v-else>Ingresar</span>
        </button>
      </form>
    </div>
  </div>
</template>