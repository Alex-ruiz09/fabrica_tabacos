<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/providers.css'

const authStore = useAuthStore()
const router = useRouter()
const providers = ref([])
const lots = ref([])
const materiasPrimas = ref([])
const searchTerm = ref('')
const selectedProvider = ref('')
const currentPage = ref(1)
const loading = ref(true)
const loadError = ref('')
const providerFormOpen = ref(false)
const editingProviderId = ref(null)
const savingProvider = ref(false)
const providerError = ref('')
const lotError = ref('')
const savingLot = ref(false)
const providerForm = ref(emptyProviderForm())
const lotForm = ref(emptyLotForm())
const pageSize = 5

const currentDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date())
const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}
const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const canManageProviders = computed(() => ['admin', 'bodega'].includes(authStore.userRole))
const canDeactivateProviders = computed(() => authStore.userRole === 'admin')
const normalizedSearch = computed(() => searchTerm.value.trim().toLocaleLowerCase('es'))

const filteredProviders = computed(() => providers.value.filter((provider) => {
  const searchContent = [
    provider.nombre,
    provider.contacto_principal,
    provider.email,
    provider.telefono,
    provider.numero_documento,
  ].filter(Boolean).join(' ').toLocaleLowerCase('es')

  return !normalizedSearch.value || searchContent.includes(normalizedSearch.value)
}))

const filteredLots = computed(() => lots.value.filter((lot) => {
  const searchContent = [
    lot.codigo_lote,
    lot.materia_prima_nombre,
    lot.proveedor,
    lot.proveedor_nombre,
  ].filter(Boolean).join(' ').toLocaleLowerCase('es')
  const matchesSearch = !normalizedSearch.value || searchContent.includes(normalizedSearch.value)
  const matchesProvider = !selectedProvider.value
    || String(lot.proveedor_id || '') === selectedProvider.value

  return matchesSearch && matchesProvider
}))

const totalPages = computed(() => Math.max(1, Math.ceil(filteredLots.value.length / pageSize)))
const visibleLots = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredLots.value.slice(start, start + pageSize)
})

watch([searchTerm, selectedProvider], () => {
  currentPage.value = 1
})

watch(totalPages, (pages) => {
  if (currentPage.value > pages) currentPage.value = pages
})

function providerInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase('es'))
    .join('')
}

function formatQuantity(value) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(Number(value) || 0)
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(date)
}

function emptyProviderForm() {
  return {
    nombre: '',
    tipo_documento: '',
    numero_documento: '',
    telefono: '',
    email: '',
    direccion: '',
    contacto_principal: '',
  }
}

function emptyLotForm() {
  return {
    materia_prima_id: '',
    proveedor_id: '',
    codigo_lote: '',
    cantidad: '',
    fecha_cosecha: '',
    fecha_caducidad: '',
  }
}

async function loadData() {
  loading.value = true
  loadError.value = ''

  const [profileResult, providersResult, lotsResult, materialsResult] = await Promise.allSettled([
    api.get('/auth/profile'),
    api.get('/proveedores'),
    api.get('/materia-prima/lotes'),
    api.get('/materia-prima'),
  ])
  const failures = []

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    console.error('Error al cargar el perfil del usuario:', profileResult.reason)
  }

  if (providersResult.status === 'fulfilled') {
    providers.value = providersResult.value.data
  } else {
    console.error('Error al cargar los proveedores:', providersResult.reason)
    failures.push('los proveedores')
  }

  if (lotsResult.status === 'fulfilled') {
    lots.value = lotsResult.value.data
  } else {
    console.error('Error al cargar los ingresos de materias primas:', lotsResult.reason)
    failures.push('los ingresos de materias primas')
  }

  if (materialsResult.status === 'fulfilled') {
    materiasPrimas.value = materialsResult.value.data
  } else {
    console.error('Error al cargar las materias primas:', materialsResult.reason)
    failures.push('las materias primas')
  }

  if (failures.length) {
    loadError.value = `No se pudieron cargar ${failures.join(' ni ')}. Comprueba la conexión e inténtalo de nuevo.`
  }

  loading.value = false
}

function startProviderEdit(provider) {
  editingProviderId.value = provider.id
  providerForm.value = Object.fromEntries(
    Object.keys(emptyProviderForm()).map((field) => [field, provider[field] || '']),
  )
  providerError.value = ''
  providerFormOpen.value = true
}

function startProviderCreate() {
  const isCreateFormOpen = providerFormOpen.value && editingProviderId.value === null
  editingProviderId.value = null
  providerForm.value = emptyProviderForm()
  providerError.value = ''
  providerFormOpen.value = !isCreateFormOpen
}

function resetProviderForm() {
  editingProviderId.value = null
  providerForm.value = emptyProviderForm()
  providerError.value = ''
  providerFormOpen.value = false
}

async function saveProvider() {
  savingProvider.value = true
  providerError.value = ''
  try {
    const request = editingProviderId.value
      ? api.put(`/proveedores/${editingProviderId.value}`, providerForm.value)
      : api.post('/proveedores', providerForm.value)
    await request
    resetProviderForm()
    await loadData()
  } catch (error) {
    console.error('Error al guardar el proveedor:', error)
    providerError.value = error.response?.data?.error || 'No se pudo guardar el proveedor.'
  } finally {
    savingProvider.value = false
  }
}

async function deactivateProvider(provider) {
  if (!window.confirm(`¿Desactivar al proveedor "${provider.nombre}"?`)) return
  try {
    await api.delete(`/proveedores/${provider.id}`)
    await loadData()
  } catch (error) {
    console.error('Error al desactivar el proveedor:', error)
    providerError.value = error.response?.data?.error || 'No se pudo desactivar el proveedor.'
  }
}

async function registerLot() {
  savingLot.value = true
  lotError.value = ''
  try {
    await api.post('/materia-prima/lotes', {
      ...lotForm.value,
      materia_prima_id: Number(lotForm.value.materia_prima_id),
      proveedor_id: lotForm.value.proveedor_id ? Number(lotForm.value.proveedor_id) : null,
      cantidad: Number(lotForm.value.cantidad),
    })
    lotForm.value = emptyLotForm()
    await loadData()
  } catch (error) {
    console.error('Error al registrar el ingreso del lote:', error)
    lotError.value = error.response?.data?.error || 'No se pudo registrar el ingreso.'
  } finally {
    savingLot.value = false
  }
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadData)
</script>

<template>
  <div class="providers-view">
    <aside class="providers-sidebar">
      <RouterLink class="providers-brand" to="/" aria-label="Bribón, ir al dashboard">
        <span aria-hidden="true">✥</span>
        <span class="providers-brand-name">Bribón</span>
        <span aria-hidden="true">✥</span>
        <small>✦ REPÚBLICA DE COLOMBIA ✦</small>
      </RouterLink>

      <nav class="providers-navigation" aria-label="Navegación principal">
        <RouterLink class="providers-nav-item" to="/">
          <span aria-hidden="true">⌂</span>
          <span>Dashboard</span>
        </RouterLink>
        <RouterLink class="providers-nav-item" to="/ventas">
          <span aria-hidden="true">🛒</span>
          <span>Ventas</span>
        </RouterLink>
        <RouterLink class="providers-nav-item" to="/clientes">
          <span aria-hidden="true">♙</span>
          <span>Clientes</span>
        </RouterLink>
        <RouterLink class="providers-nav-item" to="/productos">
          <span aria-hidden="true">▣</span>
          <span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="providers-nav-item" to="/materias-primas">
          <span aria-hidden="true">◒</span>
          <span>Materias primas</span>
        </RouterLink>
        <RouterLink class="providers-nav-item" to="/produccion">
          <span aria-hidden="true">♜</span>
          <span>Producción</span>
        </RouterLink>
        <RouterLink class="providers-nav-item active" to="/proveedores" aria-current="page">
          <span aria-hidden="true">♧</span>
          <span>Proveedores</span>
        </RouterLink>
      </nav>

      <div class="providers-sidebar-motto" aria-hidden="true">
        <div>❧</div>
        <p>Tradición<br>en cada hoja</p>
      </div>
    </aside>

    <main class="providers-main">
      <header class="providers-topbar">
        <div class="providers-page-heading">
          <h1>Proveedores e ingresos</h1>
          <p>Administra tus proveedores y consulta los lotes recibidos.</p>
        </div>
        <div class="providers-user">
          <div class="providers-avatar" aria-hidden="true">{{ userInitial }}</div>
          <div class="providers-user-info">
            <strong>{{ userName }}</strong>
            <small>{{ userRoleLabel }}</small>
          </div>
          <button class="providers-logout" type="button" @click="handleLogout">
            Cerrar sesión
          </button>
        </div>
      </header>

      <section class="providers-content">
        <div class="providers-toolbar">
          <div>
            <h2>Directorio de proveedores</h2>
            <p>{{ currentDate }}</p>
          </div>
          <button class="providers-refresh" type="button" :disabled="loading" @click="loadData">
            {{ loading ? 'Actualizando…' : 'Actualizar' }}
          </button>
          <button
            v-if="canManageProviders"
            class="providers-refresh"
            type="button"
            @click="startProviderCreate"
          >
            {{ providerFormOpen && !editingProviderId ? 'Cerrar formulario' : 'Nuevo proveedor' }}
          </button>
        </div>

        <div v-if="loadError" class="providers-alert" role="alert">
          <span>{{ loadError }}</span>
          <button type="button" @click="loadData">Reintentar</button>
        </div>
        <div v-if="providerError && !providerFormOpen" class="providers-alert" role="alert">
          <span>{{ providerError }}</span>
          <button type="button" @click="providerError = ''">Cerrar</button>
        </div>

        <form
          v-if="providerFormOpen && canManageProviders"
          class="providers-form providers-panel"
          @submit.prevent="saveProvider"
        >
          <div class="providers-panel-heading">
            <div>
              <h2>{{ editingProviderId ? 'Editar proveedor' : 'Registrar proveedor' }}</h2>
              <p>Los campos marcados con * son obligatorios.</p>
            </div>
          </div>
          <div class="providers-form-grid">
            <label>Nombre *<input v-model.trim="providerForm.nombre" required maxlength="150"></label>
            <label>Tipo de documento<input v-model.trim="providerForm.tipo_documento" maxlength="30"></label>
            <label>Número de documento<input v-model.trim="providerForm.numero_documento" maxlength="50"></label>
            <label>Teléfono<input v-model.trim="providerForm.telefono" maxlength="30"></label>
            <label>Correo electrónico<input v-model.trim="providerForm.email" type="email" maxlength="255"></label>
            <label>Contacto principal<input v-model.trim="providerForm.contacto_principal" maxlength="120"></label>
            <label class="providers-form-wide">Dirección<input v-model.trim="providerForm.direccion" maxlength="255"></label>
          </div>
          <div v-if="providerError" class="providers-inline-error" role="alert">{{ providerError }}</div>
          <div class="providers-form-actions">
            <button type="button" class="providers-secondary" @click="resetProviderForm">Cancelar</button>
            <button type="submit" class="providers-primary" :disabled="savingProvider">
              {{ savingProvider ? 'Guardando…' : 'Guardar proveedor' }}
            </button>
          </div>
        </form>

        <form class="providers-form providers-panel" @submit.prevent="registerLot">
          <div class="providers-panel-heading">
            <div>
              <h2>Registrar ingreso de lote</h2>
              <p>El ingreso y su movimiento de inventario se registran juntos.</p>
            </div>
          </div>
          <div class="providers-form-grid">
            <label>Materia prima *
              <select v-model="lotForm.materia_prima_id" required>
                <option value="" disabled>Selecciona materia prima</option>
                <option v-for="material in materiasPrimas" :key="material.id" :value="String(material.id)">
                  {{ material.nombre }} ({{ material.unidad_medida }})
                </option>
              </select>
              <small v-if="!materiasPrimas.length">
                No hay materias primas registradas. Crea una antes de ingresar un lote.
              </small>
            </label>
            <label>Proveedor
              <select v-model="lotForm.proveedor_id">
                <option value="">Sin proveedor asociado</option>
                <option v-for="provider in providers" :key="provider.id" :value="String(provider.id)">
                  {{ provider.nombre }}
                </option>
              </select>
            </label>
            <label>Código de lote *
              <input v-model.trim="lotForm.codigo_lote" required maxlength="100">
            </label>
            <label>Cantidad *
              <input v-model="lotForm.cantidad" type="number" min="0.001" step="0.001" required>
            </label>
            <label>Fecha de cosecha<input v-model="lotForm.fecha_cosecha" type="date"></label>
            <label>Fecha de caducidad<input v-model="lotForm.fecha_caducidad" type="date"></label>
          </div>
          <div v-if="lotError" class="providers-inline-error" role="alert">{{ lotError }}</div>
          <div class="providers-form-actions">
            <button type="submit" class="providers-primary" :disabled="savingLot || !materiasPrimas.length">
              {{ savingLot ? 'Registrando…' : 'Registrar ingreso' }}
            </button>
          </div>
        </form>

        <div class="providers-filters">
          <label class="providers-search">
            <span aria-hidden="true">⌕</span>
            <input
              v-model="searchTerm"
              type="search"
              aria-label="Buscar proveedores o ingresos"
              placeholder="Buscar por proveedor, contacto, lote o materia prima..."
            >
          </label>
          <select v-model="selectedProvider" aria-label="Filtrar ingresos por proveedor">
            <option value="">Todos los proveedores</option>
            <option v-for="provider in providers" :key="provider.id" :value="String(provider.id)">
              {{ provider.nombre }}
            </option>
          </select>
        </div>

        <div class="providers-columns">
          <section class="providers-panel">
            <div class="providers-panel-heading">
              <div>
                <h2>Proveedores</h2>
                <p>{{ filteredProviders.length }} registrados</p>
              </div>
              <span class="providers-count">{{ providers.length }}</span>
            </div>

            <div v-if="loading && !providers.length" class="providers-empty">
              Cargando proveedores…
            </div>
            <div v-else-if="filteredProviders.length" class="providers-list">
              <article
                v-for="provider in filteredProviders"
                :key="provider.id"
                class="provider-card"
              >
                <div class="provider-initials" aria-hidden="true">
                  {{ providerInitials(provider.nombre) }}
                </div>
                <div class="provider-data">
                  <h3>{{ provider.nombre }}</h3>
                  <p>{{ provider.contacto_principal || 'Contacto no registrado' }}</p>
                  <p>{{ provider.email || provider.telefono || 'Sin datos de contacto' }}</p>
                </div>
                <div class="provider-rating">
                  <strong>
                    {{ Number(provider.promedio_calificacion || provider.calificacion || 0).toFixed(1) }}
                    <small>/ 5</small>
                  </strong>
                  <p>{{ Number(provider.total_compras) || 0 }} ingresos</p>
                </div>
                <div v-if="canManageProviders" class="provider-actions">
                  <button type="button" @click="startProviderEdit(provider)">Editar</button>
                  <button
                    v-if="canDeactivateProviders"
                    type="button"
                    @click="deactivateProvider(provider)"
                  >Desactivar</button>
                </div>
              </article>
            </div>
            <div v-else class="providers-empty">
              {{ providers.length ? 'No hay proveedores que coincidan con la búsqueda.' : 'No hay proveedores registrados.' }}
            </div>
          </section>

          <section class="providers-panel">
            <div class="providers-panel-heading">
              <div>
                <h2>Ingresos recientes</h2>
                <p>Lotes de materias primas registrados en el inventario</p>
              </div>
              <span class="providers-count">{{ filteredLots.length }}</span>
            </div>

            <div v-if="loading && !lots.length" class="providers-empty">
              Cargando ingresos…
            </div>
            <div v-else-if="visibleLots.length" class="providers-table-scroll">
              <table class="providers-table">
                <thead>
                  <tr>
                    <th>Lote / fecha</th>
                    <th>Materia prima</th>
                    <th>Proveedor</th>
                    <th>Cantidad</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="lot in visibleLots" :key="lot.id">
                    <td>
                      <strong>{{ lot.codigo_lote }}</strong>
                      <small>{{ formatDate(lot.created_at) }}</small>
                    </td>
                    <td>{{ lot.materia_prima_nombre }}</td>
                    <td>{{ lot.proveedor_nombre || lot.proveedor || 'No especificado' }}</td>
                    <td>{{ formatQuantity(lot.cantidad_inicial) }}</td>
                    <td><span class="provider-status">Recibido</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="providers-empty">
              {{ lots.length ? 'No hay ingresos que coincidan con los filtros.' : 'No hay ingresos de materias primas registrados.' }}
            </div>

            <nav v-if="filteredLots.length > pageSize" class="providers-pagination" aria-label="Paginación de ingresos">
              <button
                type="button"
                :disabled="currentPage === 1"
                aria-label="Página anterior"
                @click="currentPage -= 1"
              >‹</button>
              <button
                v-for="page in totalPages"
                :key="page"
                type="button"
                :class="{ 'provider-page-active': currentPage === page }"
                :aria-current="currentPage === page ? 'page' : undefined"
                :aria-label="`Página ${page}`"
                @click="currentPage = page"
              >
                {{ page }}
              </button>
              <button
                type="button"
                :disabled="currentPage === totalPages"
                aria-label="Página siguiente"
                @click="currentPage += 1"
              >›</button>
            </nav>
          </section>
        </div>
      </section>
    </main>
  </div>
</template>
