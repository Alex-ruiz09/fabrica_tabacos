<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/production.css'

const authStore = useAuthStore()
const router = useRouter()
const products = ref([])
const orders = ref([])
const materialsStock = ref([])
const selectedProductId = ref('')
const plannedQuantity = ref('')
const selectedRecipes = ref([])
const loading = ref(true)
const recipeLoading = ref(false)
const creatingOrder = ref(false)
const updatingOrderId = ref(null)
const completing = ref(false)
const loadError = ref('')
const formError = ref('')
const recipeError = ref('')
const actionError = ref('')
const feedback = ref('')
const completionOrder = ref(null)
const producedQuantity = ref('')
const completionDialog = ref(null)

const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}
const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const canManageProduction = computed(() => ['admin', 'produccion'].includes(authStore.userRole))
const activeOrderCount = computed(() =>
  orders.value.filter((order) => ['pendiente', 'en_produccion'].includes(order.estado)).length,
)
const pendingOrderCount = computed(() =>
  orders.value.filter((order) => order.estado === 'pendiente').length,
)
const selectedProduct = computed(() =>
  products.value.find((product) => String(product.id) === selectedProductId.value) || null,
)
const plannedAmount = computed(() => Number(plannedQuantity.value) || 0)
const projectedMaterials = computed(() => selectedRecipes.value.map((recipe) => {
  const stockRecord = materialsStock.value.find(
    (material) => Number(material.id) === Number(recipe.materia_prima_id),
  )
  const required = Number(recipe.cantidad_necesaria) * plannedAmount.value
  const available = Number(stockRecord?.stock_total) || 0
  return {
    id: recipe.materia_prima_id,
    nombre: recipe.materia_prima_nombre,
    unidad: recipe.unidad_medida,
    required,
    available,
    enough: available >= required,
  }
}))
const hasInsufficientMaterials = computed(() =>
  projectedMaterials.value.some((material) => !material.enough),
)

async function loadData() {
  loading.value = true
  loadError.value = ''
  actionError.value = ''

  const [productsResult, ordersResult, stockResult, profileResult] = await Promise.allSettled([
    api.get('/productos'),
    api.get('/produccion/ordenes'),
    api.get('/materia-prima/stock'),
    api.get('/auth/profile'),
  ])
  const failures = []

  if (productsResult.status === 'fulfilled') {
    products.value = productsResult.value.data
  } else {
    console.error('Error al cargar productos para producción:', productsResult.reason)
    failures.push('los productos')
  }

  if (ordersResult.status === 'fulfilled') {
    orders.value = ordersResult.value.data
  } else {
    console.error('Error al cargar órdenes de producción:', ordersResult.reason)
    failures.push('las órdenes')
  }

  if (stockResult.status === 'fulfilled') {
    materialsStock.value = stockResult.value.data
  } else {
    console.error('Error al cargar existencias de materias primas:', stockResult.reason)
    failures.push('el inventario de materias primas')
  }

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    console.error('Error al cargar el perfil del usuario:', profileResult.reason)
  }

  if (failures.length) {
    loadError.value = `No se pudieron cargar ${failures.join(', ')}. Comprueba la conexión e inténtalo de nuevo.`
  }
  loading.value = false
}

async function loadProductRecipe() {
  selectedRecipes.value = []
  recipeError.value = ''
  if (!selectedProductId.value) return

  recipeLoading.value = true
  try {
    const response = await api.get(`/productos/${selectedProductId.value}/recetas`)
    selectedRecipes.value = response.data.recetas
    if (!selectedRecipes.value.length) {
      recipeError.value = 'Este producto todavía no tiene una receta asignada.'
    }
  } catch (error) {
    console.error('Error al consultar receta para producción:', error)
    recipeError.value = error.response?.data?.error || 'No se pudo consultar la receta del producto.'
  } finally {
    recipeLoading.value = false
  }
}

async function createOrder() {
  formError.value = ''
  feedback.value = ''
  if (!selectedProductId.value || !Number.isFinite(plannedAmount.value) || plannedAmount.value <= 0) {
    formError.value = 'Selecciona un producto e indica una cantidad planificada mayor que cero.'
    return
  }
  if (!selectedRecipes.value.length) {
    formError.value = 'Asigna una receta al producto antes de crear la orden.'
    return
  }
  if (hasInsufficientMaterials.value) {
    formError.value = 'No hay materias primas suficientes para la cantidad planificada.'
    return
  }

  creatingOrder.value = true
  try {
    const response = await api.post('/produccion/ordenes', {
      producto_id: Number(selectedProductId.value),
      cantidad_planificada: plannedAmount.value,
    })
    const materialSummary = response.data.materiales_necesarios
      .map((material) => `${material.nombre}: ${formatQuantity(material.cantidad_necesaria)} ${material.unidad || ''}`.trim())
      .join(', ')
    feedback.value = `Orden #${response.data.orden_id} creada. Materias primas requeridas: ${materialSummary}.`
    selectedProductId.value = ''
    plannedQuantity.value = ''
    selectedRecipes.value = []
    await loadData()
  } catch (error) {
    console.error('Error al crear la orden de producción:', error)
    formError.value = error.response?.data?.error || 'No se pudo crear la orden.'
  } finally {
    creatingOrder.value = false
  }
}

function formatQuantity(value) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 }).format(Number(value) || 0)
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function statusLabel(status) {
  return {
    pendiente: 'Pendiente',
    en_produccion: 'En producción',
    completada: 'Completada',
    cancelada: 'Cancelada',
  }[status] || status || 'Sin estado'
}

function statusClass(status) {
  return `status-${status || 'unknown'}`
}

async function changeOrderStatus(order, status) {
  updatingOrderId.value = order.id
  actionError.value = ''
  feedback.value = ''
  try {
    await api.put(`/produccion/ordenes/${order.id}/estado`, { estado: status })
    feedback.value = `La orden #${order.id} ahora está ${statusLabel(status).toLocaleLowerCase('es')}.`
    await loadData()
  } catch (error) {
    console.error('Error al cambiar el estado de la orden:', error)
    actionError.value = error.response?.data?.error || 'No se pudo cambiar el estado de la orden.'
  } finally {
    updatingOrderId.value = null
  }
}

async function openCompletion(order) {
  completionOrder.value = order
  producedQuantity.value = String(order.cantidad_planificada)
  actionError.value = ''
  await nextTick()
  completionDialog.value?.showModal()
}

function closeCompletion() {
  if (completing.value) return
  completionDialog.value?.close()
}

function handleCompletionCancel(event) {
  if (completing.value) event.preventDefault()
}

function handleCompletionClose() {
  completionOrder.value = null
  producedQuantity.value = ''
  actionError.value = ''
}

async function completeOrder() {
  if (!completionOrder.value || completing.value) return
  const quantity = Number(producedQuantity.value)
  if (!Number.isFinite(quantity) || quantity <= 0
    || quantity > Number(completionOrder.value.cantidad_planificada)) {
    actionError.value = 'La cantidad producida debe ser mayor que cero y no superar la cantidad planificada.'
    return
  }

  completing.value = true
  actionError.value = ''
  try {
    const orderId = completionOrder.value.id
    const response = await api.post(`/produccion/ordenes/${orderId}/completar`, {
      cantidad_producida: quantity,
    })
    feedback.value = `Orden #${orderId} completada. Lote generado: ${response.data.codigo_lote}.`
    completionDialog.value?.close()
    await loadData()
  } catch (error) {
    console.error('Error al completar la orden:', error)
    actionError.value = error.response?.data?.error || 'No se pudo completar la orden.'
  } finally {
    completing.value = false
  }
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadData)
</script>

<template>
  <div class="production-view">
    <aside class="production-sidebar">
      <RouterLink class="production-brand" to="/" aria-label="Bribón, ir al dashboard">
        <span aria-hidden="true">✥</span>
        <span class="production-brand-name">Bribón</span>
        <span aria-hidden="true">✥</span>
        <small>✦ REPÚBLICA DE COLOMBIA ✦</small>
      </RouterLink>
      <nav class="production-navigation" aria-label="Navegación principal">
        <RouterLink class="production-nav-item" to="/">
          <span aria-hidden="true">⌂</span><span>Dashboard</span>
        </RouterLink>
        <RouterLink class="production-nav-item" to="/ventas">
          <span aria-hidden="true">🛒</span><span>Ventas</span>
        </RouterLink>
        <RouterLink class="production-nav-item" to="/clientes">
          <span aria-hidden="true">♙</span><span>Clientes</span>
        </RouterLink>
        <RouterLink class="production-nav-item" to="/productos">
          <span aria-hidden="true">▣</span><span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="production-nav-item" to="/materias-primas">
          <span aria-hidden="true">◒</span><span>Materias primas</span>
        </RouterLink>
        <RouterLink class="production-nav-item" to="/produccion" aria-current="page">
          <span aria-hidden="true">♜</span><span>Producción</span>
        </RouterLink>
        <RouterLink class="production-nav-item" to="/proveedores">
          <span aria-hidden="true">♧</span><span>Proveedores</span>
        </RouterLink>
      </nav>
      <div class="production-sidebar-motto" aria-hidden="true">
        <div>❧</div>
        <p>Tradición<br>en cada hoja</p>
      </div>
    </aside>

    <main class="production-main">
      <header class="production-topbar">
        <div>
          <h1>Producción</h1>
          <p>Planifica órdenes, controla su estado y registra lotes producidos.</p>
        </div>
        <div class="production-user">
          <div class="production-avatar" aria-hidden="true">{{ userInitial }}</div>
          <div class="production-user-info">
            <strong>{{ userName }}</strong>
            <small>{{ userRoleLabel }}</small>
          </div>
          <button class="production-secondary" type="button" @click="handleLogout">Cerrar sesión</button>
        </div>
      </header>

      <section class="production-content">
        <div class="production-toolbar">
          <div>
            <h2>Órdenes de producción</h2>
            <p>{{ orders.length }} órdenes registradas</p>
          </div>
          <button class="production-secondary" type="button" :disabled="loading" @click="loadData">
            {{ loading ? 'Actualizando…' : 'Actualizar' }}
          </button>
        </div>

        <div v-if="loadError" class="production-alert" role="alert">
          <span>{{ loadError }}</span>
          <button class="production-secondary" type="button" @click="loadData">Reintentar</button>
        </div>
        <p v-if="feedback" class="production-feedback" role="status" aria-live="polite">{{ feedback }}</p>
        <p v-if="actionError && !completionOrder" class="production-alert" role="alert">{{ actionError }}</p>

        <div class="production-summary" aria-live="polite">
          <article class="production-summary-card">
            <span>Órdenes activas</span>
            <strong>{{ loading ? '…' : activeOrderCount }}</strong>
            <small>Pendientes o en producción</small>
          </article>
          <article class="production-summary-card production-summary-warning">
            <span>Pendientes</span>
            <strong>{{ loading ? '…' : pendingOrderCount }}</strong>
            <small>Esperan inicio o finalización</small>
          </article>
          <article class="production-summary-card">
            <span>Productos disponibles</span>
            <strong>{{ loading ? '…' : products.length }}</strong>
            <small>En el catálogo</small>
          </article>
        </div>

        <form
          v-if="canManageProduction"
          class="production-panel production-form"
          @submit.prevent="createOrder"
        >
          <div class="production-panel-heading">
            <div>
              <h2>Crear orden de producción</h2>
              <p>Selecciona un producto con receta y define la cantidad a producir.</p>
            </div>
          </div>
          <div class="production-form-grid">
            <label>Producto *
              <select v-model="selectedProductId" required @change="loadProductRecipe">
                <option value="" disabled>Selecciona un producto</option>
                <option v-for="product in products" :key="product.id" :value="String(product.id)">
                  {{ product.nombre }}
                </option>
              </select>
            </label>
            <label>Cantidad planificada *
              <input
                v-model="plannedQuantity"
                type="number"
                min="0.001"
                step="0.001"
                required
                :disabled="!selectedProductId"
              >
            </label>
          </div>

          <div v-if="recipeLoading" class="production-empty">Consultando receta…</div>
          <div v-else-if="recipeError" class="production-inline-error" role="status">{{ recipeError }}</div>
          <div v-else-if="projectedMaterials.length && plannedAmount > 0" class="production-requirements">
            <h3>Materias primas estimadas</h3>
            <div class="production-requirement-list">
              <div v-for="material in projectedMaterials" :key="material.id" class="production-requirement">
                <span>{{ material.nombre }}</span>
                <strong :class="{ 'production-shortage': !material.enough }">
                  {{ formatQuantity(material.required) }} {{ material.unidad }}
                </strong>
                <small>Disponible: {{ formatQuantity(material.available) }} {{ material.unidad }}</small>
              </div>
            </div>
            <p v-if="hasInsufficientMaterials" class="production-inline-error" role="alert">
              El inventario actual no alcanza para esta cantidad planificada.
            </p>
          </div>

          <p v-if="formError" class="production-inline-error" role="alert">{{ formError }}</p>
          <div class="production-form-actions">
            <button
              class="production-primary"
              type="submit"
              :disabled="creatingOrder || loading || recipeLoading || !products.length"
            >
              {{ creatingOrder ? 'Creando…' : 'Crear orden' }}
            </button>
          </div>
        </form>

        <section class="production-panel">
          <div class="production-panel-heading">
            <div>
              <h2>Historial de órdenes</h2>
              <p>Completar una orden consume materias primas por FIFO y crea un lote terminado.</p>
            </div>
            <span class="production-count">{{ orders.length }}</span>
          </div>

          <div v-if="loading && !orders.length" class="production-empty">Cargando órdenes…</div>
          <div v-else-if="orders.length" class="production-table-scroll">
            <table class="production-table">
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Producto</th>
                  <th>Planificada</th>
                  <th>Producida</th>
                  <th>Creada por / fecha</th>
                  <th>Estado</th>
                  <th v-if="canManageProduction">Acciones</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="order in orders" :key="order.id">
                  <td>#{{ order.id }}</td>
                  <td>{{ order.producto_nombre || `Producto #${order.producto_id}` }}</td>
                  <td>{{ formatQuantity(order.cantidad_planificada) }}</td>
                  <td>{{ formatQuantity(order.cantidad_producida) }}</td>
                  <td>
                    <span>{{ order.usuario_nombre || '—' }}</span>
                    <small>{{ formatDate(order.created_at || order.fecha_inicio) }}</small>
                  </td>
                  <td>
                    <span class="production-status" :class="statusClass(order.estado)">
                      {{ statusLabel(order.estado) }}
                    </span>
                  </td>
                  <td v-if="canManageProduction" class="production-row-actions">
                    <template v-if="['pendiente', 'en_produccion'].includes(order.estado)">
                      <button
                        v-if="order.estado === 'pendiente'"
                        class="production-secondary"
                        type="button"
                        :disabled="updatingOrderId === order.id"
                        @click="changeOrderStatus(order, 'en_produccion')"
                      >Iniciar</button>
                      <button
                        class="production-primary"
                        type="button"
                        :disabled="updatingOrderId === order.id"
                        @click="openCompletion(order)"
                      >Completar</button>
                      <button
                        class="production-danger"
                        type="button"
                        :disabled="updatingOrderId === order.id"
                        @click="changeOrderStatus(order, 'cancelada')"
                      >Cancelar</button>
                    </template>
                    <span v-else class="production-no-actions">Sin acciones</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="production-empty">
            Aún no hay órdenes registradas. Crea una cuando exista un producto con receta y materias primas disponibles.
          </div>
        </section>
      </section>
    </main>

    <dialog
      ref="completionDialog"
      class="production-completion-dialog"
      aria-labelledby="completion-title"
      @cancel="handleCompletionCancel"
      @close="handleCompletionClose"
    >
      <template v-if="completionOrder">
        <div class="production-dialog-icon" aria-hidden="true">✓</div>
        <h2 id="completion-title">Completar orden #{{ completionOrder.id }}</h2>
        <p class="production-dialog-product">{{ completionOrder.producto_nombre }}</p>
        <p>
          Indica la cantidad producida (máximo {{ formatQuantity(completionOrder.cantidad_planificada) }}).
          Al confirmar, se consumirá materia prima por FIFO y se generará un lote.
        </p>
        <label class="production-completion-field">
          Cantidad producida
          <input
            v-model="producedQuantity"
            type="number"
            min="0.001"
            :max="completionOrder.cantidad_planificada"
            step="0.001"
            required
          >
        </label>
        <p v-if="actionError" class="production-inline-error" role="alert">{{ actionError }}</p>
        <div class="production-form-actions">
          <button class="production-secondary" type="button" :disabled="completing" @click="closeCompletion">
            Volver
          </button>
          <button class="production-primary" type="button" :disabled="completing" @click="completeOrder">
            {{ completing ? 'Completando…' : 'Confirmar producción' }}
          </button>
        </div>
      </template>
    </dialog>
  </div>
</template>
