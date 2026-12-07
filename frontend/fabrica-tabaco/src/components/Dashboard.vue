<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/dashboard.css'

const authStore = useAuthStore()
const router = useRouter()
const stock = ref([])
const ordenes = ref([])
const lotes = ref([])
const searchTerm = ref('')
const loading = ref(true)
const loadError = ref('')

const today = new Date()
const formattedDate = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
}).format(today)

const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}

const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const normalizedSearch = computed(() => searchTerm.value.trim().toLocaleLowerCase('es'))

const filteredStock = computed(() => {
  if (!normalizedSearch.value) return stock.value
  return stock.value.filter((item) =>
    item.nombre.toLocaleLowerCase('es').includes(normalizedSearch.value),
  )
})

const filteredOrders = computed(() => {
  if (!normalizedSearch.value) return ordenes.value
  return ordenes.value.filter((order) =>
    `${order.producto_nombre || ''} ${order.estado || ''} ${order.id}`
      .toLocaleLowerCase('es')
      .includes(normalizedSearch.value),
  )
})

const lowStock = computed(() =>
  filteredStock.value.filter((item) => item.stock_bajo),
)

const lowStockCount = computed(() =>
  stock.value.filter((item) => item.stock_bajo).length,
)

const expiringLots = computed(() => {
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const thirtyDaysFromNow = new Date(todayStart)
  thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30)

  return lotes.value.filter((lot) => {
    if (!lot.fecha_caducidad) return false
    const expiryDate = new Date(`${lot.fecha_caducidad}T00:00:00`)
    return expiryDate >= todayStart && expiryDate <= thirtyDaysFromNow
  })
})

const activeOrders = computed(() =>
  ordenes.value.filter((order) => ['pendiente', 'en_produccion'].includes(order.estado)),
)

const recentOrders = computed(() => filteredOrders.value.slice(0, 5))
const chartItems = computed(() => filteredStock.value.slice(0, 6))

function stockLevel(stockItem) {
  const current = Number(stockItem.stock_total) || 0
  const minimum = Number(stockItem.stock_minimo) || 0
  if (minimum <= 0) return current > 0 ? 100 : 0
  return Math.min(100, Math.round((current / minimum) * 100))
}

function formatQuantity(value) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(Number(value) || 0)
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function orderStatusLabel(status) {
  return {
    pendiente: 'Pendiente',
    en_produccion: 'En producción',
    completada: 'Completada',
    cancelada: 'Cancelada',
  }[status] || status || 'Sin estado'
}

async function loadDashboard() {
  loading.value = true
  loadError.value = ''

  const results = await Promise.allSettled([
    api.get('/auth/profile'),
    api.get('/materia-prima/stock'),
    api.get('/produccion/ordenes'),
    api.get('/materia-prima/lotes'),
  ])
  const [profileResult, stockResult, ordersResult, lotsResult] = results
  const failures = []

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    failures.push('el perfil')
  }

  if (stockResult.status === 'fulfilled') {
    stock.value = stockResult.value.data
  } else {
    failures.push('el inventario')
  }

  if (ordersResult.status === 'fulfilled') {
    ordenes.value = ordersResult.value.data
  } else {
    failures.push('las órdenes de producción')
  }

  if (lotsResult.status === 'fulfilled') {
    lotes.value = lotsResult.value.data
  } else {
    failures.push('los lotes')
  }

  if (failures.length) {
    loadError.value = `No se pudieron cargar ${failures.join(', ')}. Comprueba la conexión y vuelve a intentarlo.`
  }

  loading.value = false
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadDashboard)
</script>

<template>
  <div class="app">
    <aside class="sidebar">
      <div class="logo">
        <div class="logo-symbol" aria-hidden="true">✦</div>
        <div>
          <h1>Bribón</h1>
          <span>+ REPÚBLICA DE COLOMBIA +</span>
        </div>
        <div class="logo-symbol" aria-hidden="true">✦</div>
      </div>

      <nav class="menu" aria-label="Navegación del panel">
        <RouterLink class="menu-item active" to="/">
          <span class="icon" aria-hidden="true">⌂</span>
          <span>Dashboard</span>
        </RouterLink>
        <RouterLink class="menu-item" to="/ventas">
          <span class="icon" aria-hidden="true">🛒</span>
          <span>Ventas</span>
        </RouterLink>
        <RouterLink class="menu-item" to="/clientes">
          <span class="icon" aria-hidden="true">♙</span>
          <span>Clientes</span>
        </RouterLink>
        <RouterLink class="menu-item" to="/productos">
          <span class="icon" aria-hidden="true">▣</span>
          <span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="menu-item" to="/proveedores">
          <span class="icon" aria-hidden="true">♧</span>
          <span>Proveedores</span>
        </RouterLink>
        <RouterLink class="menu-item" to="/materias-primas">
          <span class="icon" aria-hidden="true">◒</span>
          <span>Materias primas</span>
        </RouterLink>
        <RouterLink class="menu-item" to="/produccion">
          <span class="icon" aria-hidden="true">♜</span>
          <span>Producción</span>
        </RouterLink>
        <a class="menu-item" href="#lots">
          <span class="icon" aria-hidden="true">◇</span>
          <span>Lotes por vencer</span>
        </a>
      </nav>
    </aside>

    <main id="dashboard" class="main">
      <header class="topbar">
        <label class="search">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="searchTerm"
            type="search"
            aria-label="Buscar en inventario y órdenes"
            placeholder="Buscar materias primas u órdenes..."
          >
        </label>

        <div class="user-area">
          <div class="user">
            <div class="avatar" aria-hidden="true">{{ userInitial }}</div>
            <div class="user-info">
              <strong>{{ userName }}</strong>
              <small>{{ userRoleLabel }}</small>
            </div>
            <button class="logout-button" type="button" @click="handleLogout">
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <section class="content">
        <div class="page-title">
          <div>
            <h2>Bienvenido, {{ userName }}</h2>
            <p>Resumen del inventario y la producción de tu fábrica.</p>
          </div>
          <div class="date-button" aria-label="Fecha actual">
            <span aria-hidden="true">📅</span>
            <span>{{ formattedDate }}</span>
          </div>
        </div>

        <div v-if="loadError" class="dashboard-alert" role="alert">
          <span>{{ loadError }}</span>
          <button type="button" @click="loadDashboard">Reintentar</button>
        </div>

        <div class="cards" aria-live="polite">
          <article class="card">
            <div class="card-icon gold" aria-hidden="true">◒</div>
            <div class="card-content">
              <span class="card-title">Materias primas registradas</span>
              <strong>{{ loading ? '…' : stock.length }}</strong>
              <small>Inventario activo</small>
            </div>
          </article>

          <article class="card danger-card">
            <div class="card-icon red" aria-hidden="true">⚠</div>
            <div class="card-content">
              <span class="card-title">Materias primas con stock bajo</span>
              <strong>{{ loading ? '…' : lowStockCount }}</strong>
              <small>Por debajo del stock mínimo</small>
            </div>
          </article>

          <article class="card">
            <div class="card-icon gold" aria-hidden="true">▦</div>
            <div class="card-content">
              <span class="card-title">Órdenes pendientes o en producción</span>
              <strong>{{ loading ? '…' : activeOrders.length }}</strong>
              <small>Órdenes activas</small>
            </div>
          </article>

          <article id="lots" class="card">
            <div class="card-icon gold" aria-hidden="true">◇</div>
            <div class="card-content">
              <span class="card-title">Lotes por vencer</span>
              <strong>{{ loading ? '…' : expiringLots.length }}</strong>
              <small>En los próximos 30 días</small>
            </div>
          </article>
        </div>

        <div class="middle-grid">
          <section class="panel chart-panel">
            <div class="panel-header">
              <h3>Nivel de stock frente al mínimo</h3>
              <span class="panel-caption">Materias primas</span>
            </div>
            <div v-if="loading" class="dashboard-empty">Cargando inventario…</div>
            <div v-else-if="chartItems.length" class="inventory-chart">
              <div v-for="item in chartItems" :key="item.id" class="inventory-bar">
                <div class="inventory-bar-label">
                  <span>{{ item.nombre }}</span>
                  <strong>
                    {{ formatQuantity(item.stock_total) }} / {{ formatQuantity(item.stock_minimo) }}
                    {{ item.unidad_medida }}
                  </strong>
                </div>
                <div
                  class="inventory-bar-track"
                  role="progressbar"
                  :aria-label="`Stock de ${item.nombre} respecto al mínimo`"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-valuenow="stockLevel(item)"
                >
                  <span
                    :class="{ 'bar-low': item.stock_bajo }"
                    :style="{ width: `${stockLevel(item)}%` }"
                  ></span>
                </div>
              </div>
            </div>
            <div v-else class="dashboard-empty">No hay materias primas registradas.</div>
          </section>

          <section id="stock" class="panel stock-panel">
            <div class="panel-header">
              <h3>Materias primas con stock bajo</h3>
            </div>
            <div v-if="loading" class="dashboard-empty">Cargando stock…</div>
            <div v-else-if="lowStock.length" class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Materia prima</th>
                    <th>Stock actual</th>
                    <th>Mínimo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in lowStock" :key="item.id">
                    <td>{{ item.nombre }}</td>
                    <td class="critical">
                      {{ formatQuantity(item.stock_total) }} {{ item.unidad_medida }}
                    </td>
                    <td>{{ formatQuantity(item.stock_minimo) }} {{ item.unidad_medida }}</td>
                    <td><span class="status critical-status">Crítico</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else-if="!loadError" class="dashboard-empty">
              No hay materias primas por debajo del mínimo.
            </div>
          </section>
        </div>

        <section id="production" class="panel movements">
          <div class="panel-header">
            <h3>Órdenes de producción recientes</h3>
          </div>
          <div v-if="loading" class="dashboard-empty">Cargando órdenes…</div>
          <div v-else-if="recentOrders.length" class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Producto</th>
                  <th>Cantidad planificada</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="order in recentOrders" :key="order.id">
                  <td>{{ formatDateTime(order.created_at || order.fecha_inicio) }}</td>
                  <td>{{ order.producto_nombre || `Producto #${order.producto_id}` }}</td>
                  <td>{{ formatQuantity(order.cantidad_planificada) }}</td>
                  <td>
                    <span class="movement" :class="`order-${order.estado}`">
                      {{ orderStatusLabel(order.estado) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else-if="!loadError" class="dashboard-empty">
            No hay órdenes de producción registradas.
          </div>
        </section>
      </section>
    </main>
  </div>
</template>
