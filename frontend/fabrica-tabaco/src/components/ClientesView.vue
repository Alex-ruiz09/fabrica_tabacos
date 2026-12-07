<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/clientes.css'

const authStore = useAuthStore()
const router = useRouter()
const clients = ref([])
const searchTerm = ref('')
const currentPage = ref(1)
const loading = ref(true)
const saving = ref(false)
const deactivating = ref(false)
const loadError = ref('')
const formError = ref('')
const deactivationError = ref('')
const pageSize = 8
const editingClientId = ref(null)
const formOpen = ref(false)
const clientToDeactivate = ref(null)
const deactivationDialog = ref(null)

const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}
const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const canManageClients = computed(() => ['admin', 'bodega'].includes(authStore.userRole))
const canDeactivateClients = computed(() => authStore.userRole === 'admin')
const normalizedSearch = computed(() => searchTerm.value.trim().toLocaleLowerCase('es'))

const filteredClients = computed(() => clients.value.filter((client) => {
  const searchableFields = [
    client.nombre,
    client.tipo_documento,
    client.numero_documento,
    client.telefono,
    client.email,
    client.direccion,
  ]
  return searchableFields.some((field) =>
    String(field || '').toLocaleLowerCase('es').includes(normalizedSearch.value),
  )
}))

const totalPages = computed(() => Math.max(1, Math.ceil(filteredClients.value.length / pageSize)))
const visibleClients = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredClients.value.slice(start, start + pageSize)
})

const clientForm = ref(emptyClientForm())

function emptyClientForm() {
  return {
    nombre: '',
    tipo_documento: 'CC',
    numero_documento: '',
    telefono: '',
    email: '',
    direccion: '',
  }
}

watch(searchTerm, () => {
  currentPage.value = 1
})

watch(totalPages, (pages) => {
  if (currentPage.value > pages) currentPage.value = pages
})

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(date)
}

function setNumericField(field, event) {
  const value = event.target.value.replace(/\D/g, '')
  event.target.value = value
  clientForm.value[field] = value
}

async function loadClients() {
  loading.value = true
  loadError.value = ''

  const [clientsResult, profileResult] = await Promise.allSettled([
    api.get('/clientes'),
    api.get('/auth/profile'),
  ])

  if (clientsResult.status === 'fulfilled') {
    clients.value = clientsResult.value.data
  } else {
    console.error('Error al cargar los clientes:', clientsResult.reason)
    loadError.value = 'No se pudieron cargar los clientes. Comprueba la conexión e inténtalo de nuevo.'
  }

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    console.error('Error al cargar el perfil del usuario:', profileResult.reason)
  }

  loading.value = false
}

function startCreate() {
  editingClientId.value = null
  clientForm.value = emptyClientForm()
  formError.value = ''
  formOpen.value = true
}

function startEdit(client) {
  editingClientId.value = client.id
  clientForm.value = {
    ...emptyClientForm(),
    ...Object.fromEntries(
      Object.keys(emptyClientForm()).map((field) => [field, client[field] || '']),
    ),
  }
  formError.value = ''
  formOpen.value = true
}

function closeForm() {
  formOpen.value = false
  editingClientId.value = null
  clientForm.value = emptyClientForm()
  formError.value = ''
}

async function saveClient() {
  saving.value = true
  formError.value = ''
  try {
    const request = editingClientId.value
      ? api.put(`/clientes/${editingClientId.value}`, clientForm.value)
      : api.post('/clientes', clientForm.value)
    await request
    closeForm()
    await loadClients()
  } catch (error) {
    console.error('Error al guardar el cliente:', error)
    formError.value = error.response?.data?.error || 'No se pudo guardar el cliente.'
  } finally {
    saving.value = false
  }
}

async function requestClientDeactivation(client) {
  clientToDeactivate.value = client
  deactivationError.value = ''
  await nextTick()
  deactivationDialog.value?.showModal()
}

function handleDeactivationCancel(event) {
  if (deactivating.value) event.preventDefault()
}

function handleDeactivationClose() {
  clientToDeactivate.value = null
  deactivationError.value = ''
}

async function deactivateClient() {
  if (!clientToDeactivate.value || deactivating.value) return

  deactivating.value = true
  deactivationError.value = ''
  try {
    await api.delete(`/clientes/${clientToDeactivate.value.id}`)
    deactivationDialog.value?.close()
    await loadClients()
  } catch (error) {
    console.error('Error al desactivar el cliente:', error)
    deactivationError.value = error.response?.data?.error || 'No se pudo desactivar el cliente.'
  } finally {
    deactivating.value = false
  }
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadClients)
</script>

<template>
  <div class="clientes-view">
    <aside class="clientes-sidebar">
      <RouterLink class="clientes-brand" to="/" aria-label="Bribón, ir al dashboard">
        <span aria-hidden="true">✥</span>
        <span class="clientes-brand-name">Bribón</span>
        <span aria-hidden="true">✥</span>
        <small>✦ REPÚBLICA DE COLOMBIA ✦</small>
      </RouterLink>

      <nav class="clientes-navigation" aria-label="Navegación principal">
        <RouterLink class="clientes-nav-item" to="/">
          <span aria-hidden="true">⌂</span><span>Dashboard</span>
        </RouterLink>
        <RouterLink class="clientes-nav-item" to="/ventas">
          <span aria-hidden="true">🛒</span><span>Ventas</span>
        </RouterLink>
        <RouterLink class="clientes-nav-item active" to="/clientes" aria-current="page">
          <span aria-hidden="true">♙</span><span>Clientes</span>
        </RouterLink>
        <RouterLink class="clientes-nav-item" to="/productos">
          <span aria-hidden="true">▣</span><span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="clientes-nav-item" to="/produccion">
          <span aria-hidden="true">♜</span><span>Producción</span>
        </RouterLink>
        <RouterLink class="clientes-nav-item" to="/materias-primas">
          <span aria-hidden="true">◒</span><span>Materias primas</span>
        </RouterLink>
        <RouterLink class="clientes-nav-item" to="/proveedores">
          <span aria-hidden="true">♧</span><span>Proveedores</span>
        </RouterLink>
      </nav>

      <div class="clientes-sidebar-motto" aria-hidden="true">
        <div>❧</div>
        <p>Tradición<br>en cada hoja</p>
      </div>
    </aside>

    <main class="clientes-main">
      <header class="clientes-topbar">
        <div>
          <h1>Clientes</h1>
          <p>Consulta y administra el directorio de clientes.</p>
        </div>
        <div class="clientes-user">
          <div class="clientes-avatar" aria-hidden="true">{{ userInitial }}</div>
          <div class="clientes-user-info">
            <strong>{{ userName }}</strong>
            <small>{{ userRoleLabel }}</small>
          </div>
          <button class="clientes-secondary" type="button" @click="handleLogout">Cerrar sesión</button>
        </div>
      </header>

      <section class="clientes-content">
        <div class="clientes-toolbar">
          <div>
            <h2>Directorio de clientes</h2>
            <p>{{ clients.length }} clientes activos</p>
          </div>
          <div class="clientes-toolbar-actions">
            <button class="clientes-secondary" type="button" :disabled="loading" @click="loadClients">
              {{ loading ? 'Actualizando…' : 'Actualizar' }}
            </button>
            <button v-if="canManageClients" class="clientes-primary" type="button" @click="startCreate">
              Nuevo cliente
            </button>
          </div>
        </div>

        <div v-if="loadError" class="clientes-alert" role="alert">
          <span>{{ loadError }}</span>
          <button class="clientes-secondary" type="button" @click="loadClients">Reintentar</button>
        </div>

        <form v-if="formOpen && canManageClients" class="clientes-panel clientes-form" @submit.prevent="saveClient">
          <div class="clientes-panel-heading">
            <div>
              <h2>{{ editingClientId ? 'Editar cliente' : 'Registrar cliente' }}</h2>
              <p>Completa los datos de identificación y contacto.</p>
            </div>
          </div>
          <div class="clientes-form-grid">
            <label>Nombre completo o razón social *
              <input v-model.trim="clientForm.nombre" required maxlength="100" autocomplete="name">
            </label>
            <label>Tipo de documento *
              <select v-model="clientForm.tipo_documento" required>
                <option value="CC">Cédula de ciudadanía (CC)</option>
                <option value="CE">Cédula de extranjería (CE)</option>
                <option value="NIT">NIT</option>
                <option value="RUC">RUC</option>
              </select>
            </label>
            <label>Número de documento *
              <small id="client-document-hint" class="clientes-field-hint">
                Solo números, sin puntos, espacios ni guiones.
              </small>
              <input
                :value="clientForm.numero_documento"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                title="Ingresa solo números."
                aria-describedby="client-document-hint"
                required
                maxlength="50"
                @input="setNumericField('numero_documento', $event)"
              >
            </label>
            <label>Teléfono
              <small id="client-phone-hint" class="clientes-field-hint">
                Solo números, sin el signo + ni espacios.
              </small>
              <input
                :value="clientForm.telefono"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                title="Ingresa solo números."
                aria-describedby="client-phone-hint"
                maxlength="20"
                autocomplete="tel"
                @input="setNumericField('telefono', $event)"
              >
            </label>
            <label>Correo electrónico
              <input v-model.trim="clientForm.email" type="email" maxlength="100" autocomplete="email">
            </label>
            <label>Dirección
              <input v-model.trim="clientForm.direccion" maxlength="500" autocomplete="street-address">
            </label>
          </div>
          <p v-if="formError" class="clientes-inline-error" role="alert">{{ formError }}</p>
          <div class="clientes-form-actions">
            <button class="clientes-secondary" type="button" @click="closeForm">Cancelar</button>
            <button class="clientes-primary" type="submit" :disabled="saving">
              {{ saving ? 'Guardando…' : 'Guardar cliente' }}
            </button>
          </div>
        </form>

        <label class="clientes-search">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="searchTerm"
            type="search"
            aria-label="Buscar clientes"
            placeholder="Buscar por nombre, documento, teléfono o correo…"
          >
        </label>

        <section class="clientes-panel">
          <div class="clientes-panel-heading">
            <div>
              <h2>Clientes registrados</h2>
              <p>{{ filteredClients.length }} resultados</p>
            </div>
            <span class="clientes-count">{{ filteredClients.length }}</span>
          </div>

          <div v-if="loading && !clients.length" class="clientes-empty">Cargando clientes…</div>
          <div v-else-if="visibleClients.length" class="clientes-table-scroll">
            <table class="clientes-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Documento</th>
                  <th>Contacto</th>
                  <th>Dirección</th>
                  <th>Registro</th>
                  <th v-if="canManageClients">Acciones</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="client in visibleClients" :key="client.id">
                  <td><strong>{{ client.nombre }}</strong></td>
                  <td>{{ client.tipo_documento }} {{ client.numero_documento }}</td>
                  <td>
                    <span>{{ client.telefono || 'Sin teléfono' }}</span>
                    <small>{{ client.email || 'Sin correo' }}</small>
                  </td>
                  <td>{{ client.direccion || '—' }}</td>
                  <td>{{ formatDate(client.created_at) }}</td>
                  <td v-if="canManageClients" class="clientes-row-actions">
                    <button class="clientes-secondary" type="button" @click="startEdit(client)">Editar</button>
                    <button
                      v-if="canDeactivateClients"
                      class="clientes-danger"
                      type="button"
                      @click="requestClientDeactivation(client)"
                    >Desactivar</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="clientes-empty">
            {{ clients.length ? 'No hay clientes que coincidan con la búsqueda.' : 'No hay clientes registrados.' }}
          </div>

          <nav v-if="totalPages > 1" class="clientes-pagination" aria-label="Paginación de clientes">
            <button type="button" :disabled="currentPage === 1" @click="currentPage -= 1">Anterior</button>
            <span>Página {{ currentPage }} de {{ totalPages }}</span>
            <button type="button" :disabled="currentPage === totalPages" @click="currentPage += 1">Siguiente</button>
          </nav>
        </section>
      </section>
    </main>

    <dialog
      ref="deactivationDialog"
      class="clientes-confirm-dialog"
      aria-labelledby="deactivation-title"
      aria-describedby="deactivation-description"
      @cancel="handleDeactivationCancel"
      @close="handleDeactivationClose"
    >
      <div class="clientes-dialog-icon" aria-hidden="true">!</div>
      <h2 id="deactivation-title">Confirmar desactivación</h2>
      <p v-if="clientToDeactivate" class="clientes-dialog-client">
        {{ clientToDeactivate.nombre }}
      </p>
      <p id="deactivation-description">
        Por seguridad, confirma que deseas desactivar este cliente. Ya no estará disponible
        para nuevas ventas, pero se conservará en el historial de ventas existente.
      </p>
      <p v-if="deactivationError" class="clientes-inline-error" role="alert">
        {{ deactivationError }}
      </p>
      <div class="clientes-form-actions">
        <button
          class="clientes-secondary"
          type="button"
          :disabled="deactivating"
          @click="deactivationDialog?.close()"
        >Cancelar</button>
        <button
          class="clientes-danger"
          type="button"
          :disabled="deactivating"
          @click="deactivateClient"
        >{{ deactivating ? 'Desactivando…' : 'Sí, desactivar' }}</button>
      </div>
    </dialog>
  </div>
</template>
