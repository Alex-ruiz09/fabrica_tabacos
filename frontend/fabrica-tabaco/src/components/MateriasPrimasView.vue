<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/materials.css'

const authStore = useAuthStore()
const router = useRouter()
const materials = ref([])
const lots = ref([])
const searchTerm = ref('')
const currentPage = ref(1)
const loading = ref(true)
const saving = ref(false)
const loadError = ref('')
const formError = ref('')
const formOpen = ref(false)
const pageSize = 8
const materialForm = ref(emptyMaterialForm())

const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}
const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const canCreateMaterials = computed(() => ['admin', 'produccion'].includes(authStore.userRole))
const normalizedSearch = computed(() => searchTerm.value.trim().toLocaleLowerCase('es'))
const lowStockCount = computed(() => materials.value.filter((material) => material.stock_bajo).length)
const noStockCount = computed(() =>
  materials.value.filter((material) => Number(material.stock_total) <= 0).length,
)

const filteredMaterials = computed(() => materials.value.filter((material) => {
  const content = `${material.nombre} ${material.unidad_medida}`.toLocaleLowerCase('es')
  return content.includes(normalizedSearch.value)
}))

const filteredLots = computed(() => lots.value.filter((lot) => {
  const content = [
    lot.codigo_lote,
    lot.materia_prima_nombre,
    lot.proveedor_nombre,
    lot.proveedor,
  ].filter(Boolean).join(' ').toLocaleLowerCase('es')
  return content.includes(normalizedSearch.value)
}))

const totalPages = computed(() => Math.max(1, Math.ceil(filteredLots.value.length / pageSize)))
const visibleLots = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredLots.value.slice(start, start + pageSize)
})

watch(searchTerm, () => {
  currentPage.value = 1
})

watch(totalPages, (pages) => {
  if (currentPage.value > pages) currentPage.value = pages
})

function emptyMaterialForm() {
  return {
    nombre: '',
    unidad_medida: '',
    stock_minimo: '0',
  }
}

function formatQuantity(value) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 }).format(Number(value) || 0)
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(date)
}

function stockStatus(material) {
  if (Number(material.stock_total) <= 0) return { label: 'Sin existencias', className: 'no-stock' }
  if (material.stock_bajo) return { label: 'Stock bajo', className: 'low-stock' }
  return { label: 'Disponible', className: 'available' }
}

async function loadData() {
  loading.value = true
  loadError.value = ''

  const [stockResult, lotsResult, profileResult] = await Promise.allSettled([
    api.get('/materia-prima/stock'),
    api.get('/materia-prima/lotes'),
    api.get('/auth/profile'),
  ])
  const failures = []

  if (stockResult.status === 'fulfilled') {
    materials.value = stockResult.value.data
  } else {
    console.error('Error al cargar el inventario de materias primas:', stockResult.reason)
    failures.push('el inventario de materias primas')
  }

  if (lotsResult.status === 'fulfilled') {
    lots.value = lotsResult.value.data
  } else {
    console.error('Error al cargar los lotes de materias primas:', lotsResult.reason)
    failures.push('los lotes')
  }

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    console.error('Error al cargar el perfil del usuario:', profileResult.reason)
  }

  if (failures.length) {
    loadError.value = `No se pudieron cargar ${failures.join(' ni ')}. Comprueba la conexión e inténtalo de nuevo.`
  }

  loading.value = false
}

function startCreate() {
  materialForm.value = emptyMaterialForm()
  formError.value = ''
  formOpen.value = true
}

function closeForm() {
  formOpen.value = false
  materialForm.value = emptyMaterialForm()
  formError.value = ''
}

async function saveMaterial() {
  saving.value = true
  formError.value = ''
  try {
    await api.post('/materia-prima', {
      nombre: materialForm.value.nombre.trim(),
      unidad_medida: materialForm.value.unidad_medida.trim(),
      stock_minimo: Number(materialForm.value.stock_minimo),
    })
    closeForm()
    await loadData()
  } catch (error) {
    console.error('Error al registrar la materia prima:', error)
    formError.value = error.response?.data?.error || 'No se pudo registrar la materia prima.'
  } finally {
    saving.value = false
  }
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadData)
</script>

<template>
  <div class="materials-view">
    <aside class="materials-sidebar">
      <RouterLink class="materials-brand" to="/" aria-label="Bribón, ir al dashboard">
        <span aria-hidden="true">✥</span>
        <span class="materials-brand-name">Bribón</span>
        <span aria-hidden="true">✥</span>
        <small>✦ REPÚBLICA DE COLOMBIA ✦</small>
      </RouterLink>

      <nav class="materials-navigation" aria-label="Navegación principal">
        <RouterLink class="materials-nav-item" to="/">
          <span aria-hidden="true">⌂</span><span>Dashboard</span>
        </RouterLink>
        <RouterLink class="materials-nav-item" to="/ventas">
          <span aria-hidden="true">🛒</span><span>Ventas</span>
        </RouterLink>
        <RouterLink class="materials-nav-item" to="/clientes">
          <span aria-hidden="true">♙</span><span>Clientes</span>
        </RouterLink>
        <RouterLink class="materials-nav-item" to="/productos">
          <span aria-hidden="true">▣</span><span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="materials-nav-item" to="/produccion">
          <span aria-hidden="true">♜</span><span>Producción</span>
        </RouterLink>
        <RouterLink class="materials-nav-item active" to="/materias-primas" aria-current="page">
          <span aria-hidden="true">◒</span><span>Materias primas</span>
        </RouterLink>
        <RouterLink class="materials-nav-item" to="/proveedores">
          <span aria-hidden="true">♧</span><span>Proveedores e ingresos</span>
        </RouterLink>
      </nav>

      <div class="materials-sidebar-motto" aria-hidden="true">
        <div>❧</div>
        <p>Tradición<br>en cada hoja</p>
      </div>
    </aside>

    <main class="materials-main">
      <header class="materials-topbar">
        <div>
          <h1>Materias primas</h1>
          <p>Consulta existencias, niveles mínimos e ingresos por lote.</p>
        </div>
        <div class="materials-user">
          <div class="materials-avatar" aria-hidden="true">{{ userInitial }}</div>
          <div class="materials-user-info">
            <strong>{{ userName }}</strong>
            <small>{{ userRoleLabel }}</small>
          </div>
          <button class="materials-secondary" type="button" @click="handleLogout">Cerrar sesión</button>
        </div>
      </header>

      <section class="materials-content">
        <div class="materials-toolbar">
          <div>
            <h2>Inventario de materias primas</h2>
            <p>{{ materials.length }} materias primas registradas</p>
          </div>
          <div class="materials-toolbar-actions">
            <button class="materials-secondary" type="button" :disabled="loading" @click="loadData">
              {{ loading ? 'Actualizando…' : 'Actualizar' }}
            </button>
            <RouterLink class="materials-secondary materials-link-button" to="/proveedores">
              Registrar ingreso de lote
            </RouterLink>
            <button v-if="canCreateMaterials" class="materials-primary" type="button" @click="startCreate">
              Nueva materia prima
            </button>
          </div>
        </div>

        <div v-if="loadError" class="materials-alert" role="alert">
          <span>{{ loadError }}</span>
          <button class="materials-secondary" type="button" @click="loadData">Reintentar</button>
        </div>

        <div class="materials-summary" aria-live="polite">
          <article class="materials-summary-card">
            <span>Materias primas</span>
            <strong>{{ loading ? '…' : materials.length }}</strong>
            <small>Registros activos</small>
          </article>
          <article class="materials-summary-card materials-summary-warning">
            <span>Stock bajo</span>
            <strong>{{ loading ? '…' : lowStockCount }}</strong>
            <small>Por debajo del mínimo configurado</small>
          </article>
          <article class="materials-summary-card materials-summary-empty">
            <span>Sin existencias</span>
            <strong>{{ loading ? '…' : noStockCount }}</strong>
            <small>Sin cantidad disponible en lotes activos</small>
          </article>
        </div>

        <form v-if="formOpen && canCreateMaterials" class="materials-panel materials-form" @submit.prevent="saveMaterial">
          <div class="materials-panel-heading">
            <div>
              <h2>Registrar materia prima</h2>
              <p>Completa la información del catálogo. El stock se actualizará al ingresar lotes.</p>
            </div>
          </div>
          <div class="materials-form-grid">
            <label>Nombre *
              <input v-model.trim="materialForm.nombre" required maxlength="150" autocomplete="off">
            </label>
            <label>Unidad de medida *
              <input
                v-model.trim="materialForm.unidad_medida"
                required
                maxlength="30"
                placeholder="kg, g, unidades..."
              >
            </label>
            <label>Stock mínimo *
              <input v-model="materialForm.stock_minimo" type="number" min="0" step="0.001" required>
            </label>
          </div>
          <p v-if="formError" class="materials-inline-error" role="alert">{{ formError }}</p>
          <div class="materials-form-actions">
            <button class="materials-secondary" type="button" :disabled="saving" @click="closeForm">Cancelar</button>
            <button class="materials-primary" type="submit" :disabled="saving">
              {{ saving ? 'Guardando…' : 'Guardar materia prima' }}
            </button>
          </div>
        </form>

        <label class="materials-search">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="searchTerm"
            type="search"
            aria-label="Buscar materias primas y lotes"
            placeholder="Buscar por materia prima, unidad, lote o proveedor…"
          >
        </label>

        <section class="materials-panel">
          <div class="materials-panel-heading">
            <div>
              <h2>Existencias</h2>
              <p>Stock actual comparado con el mínimo definido para cada materia prima</p>
            </div>
            <span class="materials-count">{{ filteredMaterials.length }}</span>
          </div>
          <div v-if="loading && !materials.length" class="materials-empty">Cargando inventario…</div>
          <div v-else-if="filteredMaterials.length" class="materials-table-scroll">
            <table class="materials-table">
              <thead>
                <tr>
                  <th>Materia prima</th>
                  <th>Stock actual</th>
                  <th>Stock mínimo</th>
                  <th>Lotes activos</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="material in filteredMaterials" :key="material.id">
                  <td><strong>{{ material.nombre }}</strong></td>
                  <td>{{ formatQuantity(material.stock_total) }} {{ material.unidad_medida }}</td>
                  <td>{{ formatQuantity(material.stock_minimo) }} {{ material.unidad_medida }}</td>
                  <td>{{ material.cantidad_lotes }}</td>
                  <td>
                    <span class="materials-status" :class="stockStatus(material).className">
                      {{ stockStatus(material).label }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="materials-empty">
            {{ materials.length ? 'No hay materias primas que coincidan con la búsqueda.' : 'No hay materias primas registradas.' }}
            <button
              v-if="canCreateMaterials && !materials.length"
              class="materials-inline-link"
              type="button"
              @click="startCreate"
            >Registrar la primera materia prima</button>
          </div>
        </section>

        <section class="materials-panel">
          <div class="materials-panel-heading">
            <div>
              <h2>Lotes de materias primas</h2>
              <p>Historial de ingresos y cantidades disponibles</p>
            </div>
            <span class="materials-count">{{ filteredLots.length }}</span>
          </div>
          <div v-if="loading && !lots.length" class="materials-empty">Cargando lotes…</div>
          <div v-else-if="visibleLots.length" class="materials-table-scroll">
            <table class="materials-table">
              <thead>
                <tr>
                  <th>Código / ingreso</th>
                  <th>Materia prima</th>
                  <th>Proveedor</th>
                  <th>Disponible</th>
                  <th>Vencimiento</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="lot in visibleLots" :key="lot.id">
                  <td>
                    <strong>{{ lot.codigo_lote }}</strong>
                    <small>{{ formatDate(lot.created_at) }}</small>
                  </td>
                  <td>{{ lot.materia_prima_nombre }}</td>
                  <td>{{ lot.proveedor_nombre || 'No especificado' }}</td>
                  <td>{{ formatQuantity(lot.cantidad_disponible) }}</td>
                  <td>{{ formatDate(lot.fecha_caducidad) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="materials-empty">
            {{ lots.length ? 'No hay lotes que coincidan con la búsqueda.' : 'Todavía no hay lotes ingresados.' }}
          </div>
          <nav v-if="totalPages > 1" class="materials-pagination" aria-label="Paginación de lotes">
            <button type="button" :disabled="currentPage === 1" @click="currentPage -= 1">Anterior</button>
            <span>Página {{ currentPage }} de {{ totalPages }}</span>
            <button type="button" :disabled="currentPage === totalPages" @click="currentPage += 1">Siguiente</button>
          </nav>
        </section>
      </section>
    </main>
  </div>
</template>
