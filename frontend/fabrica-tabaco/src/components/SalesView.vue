<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/sales.css'

const authStore = useAuthStore()
const router = useRouter()
const products = ref([])
const clients = ref([])
const salesHistory = ref([])
const salesHistoryError = ref('')
const cart = ref([])
const selectedProductId = ref('')
const productSearch = ref('')
const customer = ref('')
const paymentMethod = ref('Efectivo')
const observations = ref('')
const loading = ref(true)
const submitting = ref(false)
const errorMessage = ref('')
const feedback = ref('')

const currentDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date())
const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}
const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const normalizedSearch = computed(() => productSearch.value.trim().toLocaleLowerCase('es'))

const filteredProducts = computed(() => products.value.filter((product) => {
  const searchMatch = !normalizedSearch.value
    || `${product.nombre} ${product.id} ${product.categoria || ''}`
      .toLocaleLowerCase('es')
      .includes(normalizedSearch.value)
  const alreadyInCart = cart.value.some((item) => item.productId === product.id)
  return searchMatch && !alreadyInCart
}))

const cartItems = computed(() => cart.value.flatMap((item) => {
  const product = products.value.find((entry) => entry.id === item.productId)
  if (!product) return []
  return [{
    ...item,
    product,
    subtotal: Number(product.precio_venta) * item.quantity,
  }]
}))

const subtotal = computed(() =>
  cartItems.value.reduce((total, item) => total + item.subtotal, 0),
)
const iva = computed(() => Math.round(subtotal.value * 0.19))
const consumptionTax = computed(() => Math.round(subtotal.value * 0.10))
const totalTaxes = computed(() => iva.value + consumptionTax.value)
const grandTotal = computed(() => subtotal.value + totalTaxes.value)

function productStock(product) {
  return Math.max(0, Math.floor(Number(product.stock_total) || 0))
}

function formatCurrency(value) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

function formatQuantity(value) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value)
}

function formatSaleDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function addProduct() {
  const productId = Number(selectedProductId.value)
  const product = products.value.find((entry) => entry.id === productId)
  if (!product) {
    feedback.value = 'Selecciona un producto válido.'
    return
  }
  if (productStock(product) < 1) {
    feedback.value = 'Este producto no tiene existencias disponibles.'
    return
  }

  cart.value.push({ productId: product.id, quantity: 1 })
  selectedProductId.value = ''
  feedback.value = `${product.nombre} agregado al carrito.`
}

function updateQuantity(productId, value) {
  const product = products.value.find((entry) => entry.id === productId)
  const item = cart.value.find((entry) => entry.productId === productId)
  if (!product || !item) return

  const requestedQuantity = Math.floor(Number(value))
  if (!Number.isFinite(requestedQuantity) || requestedQuantity < 1) {
    item.quantity = 1
    return
  }
  item.quantity = Math.min(requestedQuantity, productStock(product))
}

function removeProduct(productId) {
  cart.value = cart.value.filter((item) => item.productId !== productId)
}

function clearSale() {
  cart.value = []
  observations.value = ''
  customer.value = ''
  paymentMethod.value = 'Efectivo'
  feedback.value = 'Se limpió el carrito.'
}

function saveDraft() {
  try {
    window.localStorage.setItem('salesDraft', JSON.stringify({
      customerId: customer.value,
      paymentMethod: paymentMethod.value,
      observations: observations.value,
      cart: cart.value,
    }))
    feedback.value = 'Borrador guardado en este navegador.'
  } catch (error) {
    console.error('Error al guardar el borrador de venta:', error)
    feedback.value = 'No se pudo guardar el borrador en este navegador.'
  }
}

function restoreDraft() {
  try {
    const savedDraft = window.localStorage.getItem('salesDraft')
    if (!savedDraft) return
    const draft = JSON.parse(savedDraft)
    if (!draft || !Array.isArray(draft.cart)) {
      throw new Error('El borrador guardado tiene un formato inválido.')
    }

    const savedProducts = new Map(products.value.map((product) => [product.id, product]))
    cart.value = draft.cart.flatMap((item) => {
      const product = savedProducts.get(Number(item.productId))
      const quantity = Math.floor(Number(item.quantity))
      if (!product || !Number.isFinite(quantity) || quantity < 1) return []
      const validQuantity = Math.min(quantity, productStock(product))
      return validQuantity > 0 ? [{ productId: product.id, quantity: validQuantity }] : []
    })
    const savedCustomerId = Number(draft.customerId)
    if (draft.customerId && clients.value.some((client) => client.id === savedCustomerId)) {
      customer.value = String(savedCustomerId)
    } else {
      customer.value = ''
    }
    paymentMethod.value = ['Efectivo', 'Tarjeta débito', 'Tarjeta crédito', 'Transferencia']
      .includes(draft.paymentMethod)
      ? draft.paymentMethod
      : 'Efectivo'
    observations.value = typeof draft.observations === 'string' ? draft.observations : ''
  } catch (error) {
    console.error('Error al recuperar el borrador de venta:', error)
    feedback.value = 'No se pudo recuperar el borrador guardado.'
  }
}

async function loadView() {
  loading.value = true
  errorMessage.value = ''

  const [productsResult, profileResult, clientsResult] = await Promise.allSettled([
    api.get('/productos'),
    api.get('/auth/profile'),
    api.get('/clientes'),
  ])

  if (clientsResult.status === 'fulfilled') {
    clients.value = clientsResult.value.data
  } else {
    console.error('Error al cargar los clientes para ventas:', clientsResult.reason)
    feedback.value = 'No se pudo cargar la lista de clientes; puedes continuar como Consumidor Final.'
  }

  if (productsResult.status === 'fulfilled') {
    products.value = productsResult.value.data
    restoreDraft()
  } else {
    console.error('Error al cargar los productos para ventas:', productsResult.reason)
    errorMessage.value = 'No se pudieron cargar los productos. Comprueba la conexión e inténtalo de nuevo.'
  }

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    console.error('Error al cargar el perfil del usuario:', profileResult.reason)
  }

  loading.value = false
  await loadSalesHistory()
}

async function loadSalesHistory() {
  salesHistoryError.value = ''
  try {
    const response = await api.get('/ventas?limit=5')
    salesHistory.value = response.data
  } catch (error) {
    console.error('Error al cargar el historial de ventas:', error)
    salesHistoryError.value = 'No se pudo cargar el historial de ventas.'
  }
}

async function confirmSale() {
  if (cart.value.length === 0) {
    feedback.value = 'Agrega al menos un producto antes de confirmar la venta.'
    return
  }

  submitting.value = true
  feedback.value = ''

  try {
    const response = await api.post('/ventas', {
      cliente_id: customer.value ? Number(customer.value) : null,
      metodo_pago: paymentMethod.value,
      observaciones: observations.value.trim() || null,
      items: cart.value.map((item) => ({
        producto_id: item.productId,
        cantidad: item.quantity,
      })),
    })
    const sale = response.data.venta

    for (const item of cart.value) {
      const product = products.value.find((entry) => entry.id === item.productId)
      if (product) {
        product.stock_total = Math.max(0, productStock(product) - item.quantity)
      }
    }

    cart.value = []
    customer.value = ''
    paymentMethod.value = 'Efectivo'
    observations.value = ''
    try {
      window.localStorage.removeItem('salesDraft')
    } catch (storageError) {
      console.error('No se pudo limpiar el borrador después de registrar la venta:', storageError)
    }
    feedback.value = `Venta #${sale.id} registrada. Total cobrado: ${formatCurrency(sale.total)}.`
    await loadSalesHistory()
  } catch (error) {
    console.error('Error al registrar venta:', error)
    errorMessage.value = error.response?.data?.error
      || 'No se pudo registrar la venta. Verifica la conexión e inténtalo de nuevo.'
  } finally {
    submitting.value = false
  }
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadView)
</script>

<template>
  <div class="sales-view">
    <aside class="sales-sidebar">
      <div class="sales-brand">
        <span class="sales-flourish" aria-hidden="true">✥</span>
        <div class="sales-brand-name">Bribón</div>
        <span class="sales-flourish" aria-hidden="true">✥</span>
        <div class="sales-brand-caption">✦ REPÚBLICA DE COLOMBIA ✦</div>
      </div>

      <nav class="sales-navigation" aria-label="Navegación principal">
        <RouterLink class="sales-nav-item" to="/">
          <span class="sales-nav-icon" aria-hidden="true">⌂</span>
          <span>Dashboard</span>
        </RouterLink>
        <RouterLink class="sales-nav-item active" to="/ventas">
          <span class="sales-nav-icon" aria-hidden="true">🛒</span>
          <span>Ventas</span>
        </RouterLink>
        <RouterLink class="sales-nav-item" to="/clientes">
          <span class="sales-nav-icon" aria-hidden="true">♙</span>
          <span>Clientes</span>
        </RouterLink>
        <RouterLink class="sales-nav-item" to="/productos">
          <span class="sales-nav-icon" aria-hidden="true">▣</span>
          <span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="sales-nav-item" to="/proveedores">
          <span class="sales-nav-icon" aria-hidden="true">♧</span>
          <span>Proveedores</span>
        </RouterLink>
        <RouterLink class="sales-nav-item" to="/materias-primas">
          <span class="sales-nav-icon" aria-hidden="true">◒</span>
          <span>Materias primas</span>
        </RouterLink>
        <RouterLink class="sales-nav-item" to="/produccion">
          <span class="sales-nav-icon" aria-hidden="true">♜</span>
          <span>Producción</span>
        </RouterLink>
      </nav>

      <div class="sales-sidebar-motto" aria-hidden="true">
        <div class="sales-leaf-art">❧</div>
        <p>Tradición<br>en cada hoja</p>
      </div>
    </aside>

    <main class="sales-main">
      <header class="sales-topbar">
        <div class="sales-topbar-title">
          <h2>Punto de Venta</h2>
          <p>Fábrica de Tabacos Bribón</p>
        </div>
        <div class="sales-user">
          <div class="sales-avatar" aria-hidden="true">{{ userInitial }}</div>
          <div class="sales-user-info">
            <strong>{{ userName }}</strong>
            <small>{{ userRoleLabel }}</small>
          </div>
          <button class="sales-logout" type="button" @click="handleLogout">
            Cerrar sesión
          </button>
        </div>
      </header>

      <section class="sales-content">
        <div class="sales-date-toolbar">
          <div class="sales-date-chip">
            <span aria-hidden="true">▦</span>
            <span>{{ currentDate }}</span>
          </div>
        </div>

        <div v-if="errorMessage" class="sales-alert" role="alert">
          <span>{{ errorMessage }}</span>
          <button type="button" @click="loadView">Reintentar</button>
        </div>
        <p v-if="feedback" class="sales-feedback" role="status" aria-live="polite">
          {{ feedback }}
        </p>

        <div class="sales-layout">
          <section class="sales-panel">
            <div class="sales-heading">
              <span class="sales-heading-icon" aria-hidden="true">🛒</span>
              <div>
                <h1>Nueva Venta</h1>
                <p>Agrega productos disponibles al carrito.</p>
              </div>
            </div>

            <div class="sales-customer-search">
              <label class="sales-customer-field">
                <span>Cliente</span>
                <select v-model="customer" aria-label="Cliente">
                  <option value="">Consumidor Final</option>
                  <option v-for="client in clients" :key="client.id" :value="String(client.id)">
                    {{ client.nombre }}
                    <template v-if="client.numero_documento"> · {{ client.numero_documento }}</template>
                  </option>
                </select>
              </label>
              <label class="sales-product-search">
                <span class="sales-search-icon" aria-hidden="true"></span>
                <input
                  v-model="productSearch"
                  type="search"
                  placeholder="Filtrar productos por nombre o código..."
                  aria-label="Filtrar productos"
                >
              </label>
              <label class="sales-product-picker">
                <span>Producto disponible</span>
                <select v-model="selectedProductId" aria-label="Producto disponible">
                  <option value="">Seleccionar producto</option>
                  <option
                    v-for="product in filteredProducts"
                    :key="product.id"
                    :value="String(product.id)"
                    :disabled="productStock(product) < 1"
                  >
                    {{ product.nombre }} · {{ formatCurrency(product.precio_venta) }}
                    · Stock: {{ formatQuantity(productStock(product)) }}
                  </option>
                </select>
              </label>
              <button
                class="sales-add-button"
                type="button"
                :disabled="!selectedProductId || loading"
                @click="addProduct"
              >
                Agregar
              </button>
            </div>

            <div class="sales-table-wrapper">
              <table class="sales-product-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Cantidad</th>
                    <th>Precio unitario</th>
                    <th>Subtotal</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody v-if="cartItems.length">
                  <tr v-for="item in cartItems" :key="item.productId">
                    <td>
                      <div class="sales-product-name">{{ item.product.nombre }}</div>
                      <small>
                        Cód. {{ item.product.codigo || item.product.id }}
                        · Disponible: {{ formatQuantity(productStock(item.product)) }}
                      </small>
                    </td>
                    <td>
                      <div class="sales-quantity-control">
                        <button
                          type="button"
                          aria-label="Restar cantidad"
                          @click="updateQuantity(item.productId, item.quantity - 1)"
                        >−</button>
                        <input
                          :value="item.quantity"
                          type="number"
                          min="1"
                          :max="productStock(item.product)"
                          :aria-label="`Cantidad de ${item.product.nombre}`"
                          @change="updateQuantity(item.productId, $event.target.value)"
                        >
                        <button
                          type="button"
                          aria-label="Sumar cantidad"
                          :disabled="item.quantity >= productStock(item.product)"
                          @click="updateQuantity(item.productId, item.quantity + 1)"
                        >+</button>
                      </div>
                    </td>
                    <td>{{ formatCurrency(item.product.precio_venta) }}</td>
                    <td>{{ formatCurrency(item.subtotal) }}</td>
                    <td>
                      <button
                        class="sales-remove-button"
                        type="button"
                        :aria-label="`Quitar ${item.product.nombre}`"
                        @click="removeProduct(item.productId)"
                      >×</button>
                    </td>
                  </tr>
                </tbody>
              </table>
              <div v-if="loading" class="sales-empty">
                Cargando productos del catálogo…
              </div>
              <div v-else-if="!cartItems.length" class="sales-empty">
                {{ products.length ? 'Agrega productos para comenzar la venta.' : 'No hay productos disponibles en el catálogo.' }}
              </div>
            </div>

            <label class="sales-observations">
              <span>Observaciones (opcional)</span>
              <textarea
                v-model="observations"
                placeholder="Agregar alguna observación..."
                rows="3"
              ></textarea>
            </label>
          </section>

          <aside class="sales-summary">
            <div class="sales-summary-heading">
              <span class="sales-money-icon" aria-hidden="true">$</span>
              <h2>Resumen de la venta</h2>
            </div>

            <div class="sales-summary-lines">
              <div class="sales-summary-row">
                <span>Subtotal</span>
                <strong>{{ formatCurrency(subtotal) }}</strong>
              </div>
              <div class="sales-summary-row">
                <span>IVA (19%)</span>
                <strong>{{ formatCurrency(iva) }}</strong>
              </div>
              <div class="sales-summary-row">
                <span>Impuesto al consumo (10%)</span>
                <strong>{{ formatCurrency(consumptionTax) }}</strong>
              </div>
              <div class="sales-summary-row sales-taxes-total">
                <span>Total impuestos</span>
                <strong>{{ formatCurrency(totalTaxes) }}</strong>
              </div>
            </div>

            <div class="sales-grand-total">
              <span>Total a pagar</span>
              <strong>{{ formatCurrency(grandTotal) }}</strong>
            </div>

            <label class="sales-payment-field">
              <span>Medio de pago</span>
              <select v-model="paymentMethod">
                <option>Efectivo</option>
                <option>Tarjeta débito</option>
                <option>Tarjeta crédito</option>
                <option>Transferencia</option>
              </select>
            </label>

            <div class="sales-actions">
              <button
                class="sales-confirm-button"
                type="button"
                :disabled="loading || submitting || cartItems.length === 0"
                @click="confirmSale"
              >
                <template v-if="submitting">Registrando venta…</template>
                <template v-else>▣ &nbsp; Confirmar venta</template>
              </button>
              <div class="sales-secondary-actions">
                <button class="sales-draft-button" type="button" @click="saveDraft">
                  Guardar borrador
                </button>
                <button class="sales-cancel-button" type="button" @click="clearSale">
                  Cancelar
                </button>
              </div>
            </div>
          </aside>
        </div>

        <section class="sales-history">
          <div class="sales-history-heading">
            <h2>Ventas recientes</h2>
            <button type="button" @click="loadSalesHistory">Actualizar</button>
          </div>
          <p v-if="salesHistoryError" class="sales-history-empty" role="status">
            {{ salesHistoryError }}
          </p>
          <div v-else-if="salesHistory.length" class="sales-table-wrapper">
            <table class="sales-history-table">
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Medio de pago</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="sale in salesHistory" :key="sale.id">
                  <td>#{{ sale.id }}</td>
                  <td>{{ formatSaleDate(sale.created_at) }}</td>
                  <td>{{ sale.cliente_nombre || 'Consumidor Final' }}</td>
                  <td>{{ sale.metodo_pago }}</td>
                  <td>{{ formatCurrency(sale.total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="sales-history-empty">Aún no hay ventas registradas.</p>
        </section>
      </section>
    </main>
  </div>
</template>
