
<script setup>
import { ref } from 'vue'
import '../assets/login.css'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

// Variables reactivas del formulario
const nombre = ref('')
const email = ref('')
const password = ref('')
const rol = ref('bodega')
const errorMessage = ref('')
const successMessage = ref('')
const isLoading = ref(false)
const isRegistering = ref(false)

const router = useRouter()
const authStore = useAuthStore()

const handleSubmit = async () => {
  errorMessage.value = ''
  successMessage.value = ''
  isLoading.value = true

  try {
    if (isRegistering.value) {
      await authStore.register(nombre.value, email.value, password.value, rol.value)
      successMessage.value = 'Cuenta creada. Ya puedes iniciar sesión con tu correo y contraseña.'
      isRegistering.value = false
      password.value = ''
      return
    }

    await authStore.login(email.value, password.value)
    router.push('/')
    
  } catch (error) {
    if (error.response && error.response.data && error.response.data.error) {
      errorMessage.value = error.response.data.error
    } else {
      errorMessage.value = 'Error al conectar con el servidor. Intenta de nuevo.'
    }
  } finally {
    isLoading.value = false
  }
}

const toggleMode = () => {
  isRegistering.value = !isRegistering.value
  errorMessage.value = ''
  successMessage.value = ''
  password.value = ''
}
</script>

<template>
  <div class="flex items-center justify-center min-h-screen bg-gray-100">
    <div class="login-card w-full max-w-md">
      <h2 class="text-2xl font-bold text-center mb-6 text-tabaco-dark">
        {{ isRegistering ? 'Crear cuenta' : 'Iniciar Sesión' }}
      </h2>
      
      <div v-if="errorMessage" class="bg-red-100 text-red-700 p-3 rounded mb-4 text-sm">
        {{ errorMessage }}
      </div>
      <div v-if="successMessage" class="bg-green-100 text-green-700 p-3 rounded mb-4 text-sm">
        {{ successMessage }}
      </div>

      <form @submit.prevent="handleSubmit">
        <div v-if="isRegistering" class="mb-4">
          <label class="block text-sm font-medium mb-1" for="nombre">Nombre</label>
          <input
            id="nombre"
            v-model="nombre"
            type="text"
            required
            maxlength="120"
            autocomplete="name"
            class="input-field"
            placeholder="Tu nombre"
          />
        </div>

        <div v-if="isRegistering" class="mb-4">
          <label class="block text-sm font-medium mb-1" for="rol">Tipo de usuario</label>
          <select
            id="rol"
            v-model="rol"
            required
            class="input-field"
          >
            <option value="bodega">Bodega</option>
            <option value="produccion">Producción</option>
          </select>
        </div>

        <div class="mb-4">
          <label class="block text-sm font-medium mb-1" for="email">Correo Electrónico</label>
          <input 
            id="email"
            v-model="email" 
            type="email" 
            required 
            maxlength="255"
            autocomplete="email"
            class="input-field" 
            placeholder="tu@correo.com"
          />
        </div>

        <div class="mb-6">
          <label class="block text-sm font-medium mb-1" for="password">Contraseña</label>
          <input 
            id="password"
            v-model="password" 
            type="password" 
            required 
            :minlength="isRegistering ? 6 : undefined"
            :autocomplete="isRegistering ? 'new-password' : 'current-password'"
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
          <span v-else>{{ isRegistering ? 'Crear cuenta' : 'Ingresar' }}</span>
        </button>
      </form>

      <p class="account-toggle">
        {{ isRegistering ? '¿Ya tienes una cuenta?' : '¿No tienes una cuenta?' }}
        <button type="button" class="text-button" @click="toggleMode">
          {{ isRegistering ? 'Inicia sesión' : 'Regístrate' }}
        </button>
      </p>
    </div>
  </div>
</template>