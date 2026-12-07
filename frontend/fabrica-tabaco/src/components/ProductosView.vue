<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import api from '@/api/axios'
import { useAuthStore } from '@/stores/auth'
import '../assets/products.css'

const authStore = useAuthStore()
const router = useRouter()
const products = ref([])
const searchTerm = ref('')
const loading = ref(true)
const saving = ref(false)
const deactivating = ref(false)
const loadError = ref('')
const formError = ref('')
const deactivationError = ref('')
const formOpen = ref(false)
const editingProductId = ref(null)
const productToDeactivate = ref(null)
const deactivationDialog = ref(null)
const productForm = ref(emptyProductForm())
const recipeDialog = ref(null)
const recipeProduct = ref(null)
const recipeMaterials = ref([])
const recipeItems = ref([])
const recipeLoading = ref(false)
const recipeSaving = ref(false)
const recipeLoadFailed = ref(false)
const recipeError = ref('')
const feedback = ref('')

const roleLabels = {
  admin: 'Administrador',
  produccion: 'Producción',
  bodega: 'Bodega',
}
const userName = computed(() => authStore.user?.nombre || 'Usuario')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const userRoleLabel = computed(() => roleLabels[authStore.userRole] || 'Usuario')
const canManageProducts = computed(() => ['admin', 'produccion'].includes(authStore.userRole))
const canDeactivateProducts = computed(() => authStore.userRole === 'admin')
const normalizedSearch = computed(() => searchTerm.value.trim().toLocaleLowerCase('es'))
const filteredProducts = computed(() => products.value.filter((product) => {
  const content = `${product.nombre} ${product.categoria || ''} ${product.descripcion || ''}`
    .toLocaleLowerCase('es')
  return content.includes(normalizedSearch.value)
}))
const lowStockCount = computed(() => products.value.filter((product) => {
  return Number(product.stock_total) < Number(product.stock_minimo)
}).length)

function formatCurrency(value) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

function formatQuantity(value) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 }).format(Number(value) || 0)
}

function stockStatus(product) {
  const stock = Number(product.stock_total) || 0
  const minimum = Number(product.stock_minimo) || 0
  if (stock <= 0) return { label: 'Sin existencias', className: 'no-stock' }
  if (stock < minimum) return { label: 'Stock bajo', className: 'low-stock' }
  return { label: 'Disponible', className: 'available' }
}

function emptyProductForm() {
  return {
    nombre: '',
    descripcion: '',
    categoria: '',
    precio_venta: '',
    stock_minimo: '0',
  }
}

async function loadProducts() {
  loading.value = true
  loadError.value = ''

  const [productsResult, profileResult] = await Promise.allSettled([
    api.get('/productos'),
    api.get('/auth/profile'),
  ])

  if (productsResult.status === 'fulfilled') {
    products.value = productsResult.value.data
  } else {
    console.error('Error al cargar los productos terminados:', productsResult.reason)
    loadError.value = 'No se pudieron cargar los productos. Comprueba la conexión e inténtalo de nuevo.'
  }

  if (profileResult.status === 'fulfilled') {
    authStore.user = profileResult.value.data
  } else {
    console.error('Error al cargar el perfil del usuario:', profileResult.reason)
  }

  loading.value = false
}

function startCreate() {
  editingProductId.value = null
  productForm.value = emptyProductForm()
  formError.value = ''
  formOpen.value = true
}

function startEdit(product) {
  editingProductId.value = product.id
  productForm.value = {
    nombre: product.nombre || '',
    descripcion: product.descripcion || '',
    categoria: product.categoria || '',
    precio_venta: String(product.precio_venta ?? ''),
    stock_minimo: String(product.stock_minimo ?? 0),
  }
  formError.value = ''
  formOpen.value = true
}

function closeForm() {
  formOpen.value = false
  editingProductId.value = null
  productForm.value = emptyProductForm()
  formError.value = ''
}

async function saveProduct() {
  saving.value = true
  formError.value = ''
  const productData = {
    nombre: productForm.value.nombre.trim(),
    descripcion: productForm.value.descripcion.trim() || null,
    categoria: productForm.value.categoria.trim() || null,
    precio_venta: Number(productForm.value.precio_venta),
    stock_minimo: Number(productForm.value.stock_minimo),
  }

  try {
    if (editingProductId.value) {
      await api.put(`/productos/${editingProductId.value}`, productData)
    } else {
      await api.post('/productos', productData)
    }
    closeForm()
    await loadProducts()
  } catch (error) {
    console.error('Error al guardar el producto:', error)
    formError.value = error.response?.data?.error || 'No se pudo guardar el producto.'
  } finally {
    saving.value = false
  }
}

async function requestProductDeactivation(product) {
  productToDeactivate.value = product
  deactivationError.value = ''
  await nextTick()
  deactivationDialog.value?.showModal()
}

function handleDeactivationCancel(event) {
  if (deactivating.value) event.preventDefault()
}

function handleDeactivationClose() {
  productToDeactivate.value = null
  deactivationError.value = ''
}

async function deactivateProduct() {
  if (!productToDeactivate.value || deactivating.value) return

  deactivating.value = true
  deactivationError.value = ''
  try {
    await api.delete(`/productos/${productToDeactivate.value.id}`)
    deactivationDialog.value?.close()
    await loadProducts()
  } catch (error) {
    console.error('Error al desactivar el producto:', error)
    deactivationError.value = error.response?.data?.error || 'No se pudo desactivar el producto.'
  } finally {
    deactivating.value = false
  }
}

async function openRecipeEditor(product) {
  recipeProduct.value = product
  recipeMaterials.value = []
  recipeItems.value = []
  recipeLoading.value = true
  recipeLoadFailed.value = false
  recipeError.value = ''
  feedback.value = ''
  await nextTick()
  recipeDialog.value?.showModal()

  const [materialsResult, recipesResult] = await Promise.allSettled([
    api.get('/materia-prima'),
    api.get(`/productos/${product.id}/recetas`),
  ])

  if (materialsResult.status === 'fulfilled') {
    recipeMaterials.value = materialsResult.value.data
  } else {
    console.error('Error al cargar las materias primas para la receta:', materialsResult.reason)
    recipeError.value = 'No se pudieron cargar las materias primas disponibles.'
    recipeLoadFailed.value = true
  }

  if (recipesResult.status === 'fulfilled') {
    recipeItems.value = recipesResult.value.data.recetas.map((recipe) => ({
      materia_prima_id: String(recipe.materia_prima_id),
      cantidad_necesaria: String(recipe.cantidad_necesaria),
    }))
  } else {
    console.error('Error al cargar la receta del producto:', recipesResult.reason)
    recipeError.value = 'No se pudo cargar la receta actual del producto.'
    recipeLoadFailed.value = true
  }

  if (recipesResult.status === 'fulfilled' && !recipeItems.value.length && recipeMaterials.value.length) {
    recipeItems.value = [{
      materia_prima_id: String(recipeMaterials.value[0].id),
      cantidad_necesaria: '',
    }]
  }

  if (!recipeMaterials.value.length && !recipeError.value) {
    recipeError.value = 'Registra al menos una materia prima antes de configurar recetas.'
  }
  recipeLoading.value = false
}

function addRecipeItem() {
  const usedMaterialIds = new Set(recipeItems.value.map((item) => item.materia_prima_id))
  const availableMaterial = recipeMaterials.value.find((material) =>
    !usedMaterialIds.has(String(material.id)),
  )
  if (!availableMaterial) return

  recipeItems.value.push({
    materia_prima_id: String(availableMaterial.id),
    cantidad_necesaria: '',
  })
}

function removeRecipeItem(index) {
  if (recipeItems.value.length <= 1) return
  recipeItems.value.splice(index, 1)
}

function handleRecipeCancel(event) {
  if (recipeSaving.value) event.preventDefault()
}

function handleRecipeClose() {
  recipeProduct.value = null
  recipeMaterials.value = []
  recipeItems.value = []
  recipeLoadFailed.value = false
  recipeError.value = ''
  recipeLoading.value = false
}

async function saveRecipe() {
  if (!recipeProduct.value || recipeSaving.value) return

  recipeError.value = ''
  const recipes = recipeItems.value.map((item) => ({
    materia_prima_id: Number(item.materia_prima_id),
    cantidad_necesaria: Number(item.cantidad_necesaria),
  }))
  const materialIds = recipes.map((recipe) => recipe.materia_prima_id)

  if (recipes.some((recipe) =>
    !Number.isSafeInteger(recipe.materia_prima_id)
    || recipe.materia_prima_id <= 0
    || !Number.isFinite(recipe.cantidad_necesaria)
    || recipe.cantidad_necesaria <= 0,
  )) {
    recipeError.value = 'Selecciona una materia prima y una cantidad mayor a cero en cada ingrediente.'
    return
  }

  if (new Set(materialIds).size !== materialIds.length) {
    recipeError.value = 'Cada materia prima solo puede aparecer una vez en la receta.'
    return
  }

  recipeSaving.value = true
  try {
    await api.post(`/recetas/producto/${recipeProduct.value.id}`, { recetas })
    feedback.value = `Receta de "${recipeProduct.value.nombre}" guardada correctamente.`
    recipeDialog.value?.close()
  } catch (error) {
    console.error('Error al guardar la receta del producto:', error)
    recipeError.value = error.response?.data?.error || 'No se pudo guardar la receta.'
  } finally {
    recipeSaving.value = false
  }
}

async function handleLogout() {
  authStore.logout()
  await router.push('/login')
}

onMounted(loadProducts)
</script>

<template>
  <div class="products-view">
    <aside class="products-sidebar">
      <RouterLink class="products-brand" to="/" aria-label="Bribón, ir al dashboard">
        <span aria-hidden="true">✥</span>
        <span class="products-brand-name">Bribón</span>
        <span aria-hidden="true">✥</span>
        <small>✦ REPÚBLICA DE COLOMBIA ✦</small>
      </RouterLink>

      <nav class="products-navigation" aria-label="Navegación principal">
        <RouterLink class="products-nav-item" to="/">
          <span aria-hidden="true">⌂</span><span>Dashboard</span>
        </RouterLink>
        <RouterLink class="products-nav-item" to="/ventas">
          <span aria-hidden="true">🛒</span><span>Ventas</span>
        </RouterLink>
        <RouterLink class="products-nav-item" to="/clientes">
          <span aria-hidden="true">♙</span><span>Clientes</span>
        </RouterLink>
        <RouterLink class="products-nav-item" to="/productos">
          <span aria-hidden="true">▣</span><span>Productos terminados</span>
        </RouterLink>
        <RouterLink class="products-nav-item" to="/produccion">
          <span aria-hidden="true">♜</span><span>Producción</span>
        </RouterLink>
        <RouterLink class="products-nav-item" to="/materias-primas">
          <span aria-hidden="true">◒</span><span>Materias primas</span>
        </RouterLink>
        <RouterLink class="products-nav-item" to="/proveedores">
          <span aria-hidden="true">♧</span><span>Proveedores</span>
        </RouterLink>
      </nav>

      <div class="products-sidebar-motto" aria-hidden="true">
        <div>❧</div>
        <p>Tradición<br>en cada hoja</p>
      </div>
    </aside>

    <main class="products-main">
      <header class="products-topbar">
        <div>
          <h1>Productos terminados</h1>
          <p>Consulta precios y existencias del catálogo.</p>
        </div>
        <div class="products-user">
          <div class="products-avatar" aria-hidden="true">{{ userInitial }}</div>
          <div class="products-user-info">
            <strong>{{ userName }}</strong>
            <small>{{ userRoleLabel }}</small>
          </div>
          <button class="products-secondary" type="button" @click="handleLogout">Cerrar sesión</button>
        </div>
      </header>

      <section class="products-content">
        <div class="products-toolbar">
          <div>
            <h2>Catálogo de productos</h2>
            <p>{{ products.length }} productos registrados · {{ lowStockCount }} con stock bajo</p>
          </div>
          <div class="products-toolbar-actions">
            <button class="products-secondary" type="button" :disabled="loading" @click="loadProducts">
              {{ loading ? 'Actualizando…' : 'Actualizar' }}
            </button>
            <button
              v-if="canManageProducts"
              class="products-primary"
              type="button"
              @click="formOpen ? closeForm() : startCreate()"
            >
              {{ formOpen ? 'Cerrar formulario' : 'Nuevo producto' }}
            </button>
          </div>
        </div>

        <div v-if="loadError" class="products-alert" role="alert">
          <span>{{ loadError }}</span>
          <button class="products-secondary" type="button" @click="loadProducts">Reintentar</button>
        </div>
        <p v-if="feedback" class="products-feedback" role="status" aria-live="polite">
          {{ feedback }}
        </p>

        <form v-if="formOpen && canManageProducts" class="products-panel products-form" @submit.prevent="saveProduct">
          <div class="products-panel-heading">
            <div>
              <h2>{{ editingProductId ? 'Editar producto' : 'Registrar producto' }}</h2>
              <p>Completa los datos del producto. Las existencias se calculan desde producción.</p>
            </div>
          </div>
          <div class="products-form-grid">
            <label>Nombre *
              <input v-model.trim="productForm.nombre" required maxlength="150" autocomplete="off">
            </label>
            <label>Categoría
              <input v-model.trim="productForm.categoria" maxlength="80">
            </label>
            <label>Precio de venta (COP) *
              <input
                v-model="productForm.precio_venta"
                type="number"
                min="0.01"
                step="0.01"
                required
              >
            </label>
            <label>Stock mínimo *
              <input v-model="productForm.stock_minimo" type="number" min="0" step="0.001" required>
            </label>
            <label class="products-form-wide">Descripción
              <textarea v-model.trim="productForm.descripcion" rows="3"></textarea>
            </label>
          </div>
          <p v-if="formError" class="products-inline-error" role="alert">{{ formError }}</p>
          <div class="products-form-actions">
            <button class="products-secondary" type="button" :disabled="saving" @click="closeForm">Cancelar</button>
            <button class="products-primary" type="submit" :disabled="saving">
              {{ saving ? 'Guardando…' : 'Guardar producto' }}
            </button>
          </div>
        </form>

        <label class="products-search">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="searchTerm"
            type="search"
            aria-label="Buscar productos"
            placeholder="Buscar por nombre, categoría o descripción…"
          >
        </label>

        <section class="products-panel">
          <div class="products-panel-heading">
            <div>
              <h2>Productos registrados</h2>
              <p>{{ filteredProducts.length }} resultados</p>
            </div>
            <span class="products-count">{{ filteredProducts.length }}</span>
          </div>

          <div v-if="loading && !products.length" class="products-empty">Cargando productos…</div>
          <div v-else-if="filteredProducts.length" class="products-table-scroll">
            <table class="products-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>Precio de venta</th>
                  <th>Existencias</th>
                  <th>Stock mínimo</th>
                  <th>Estado</th>
                  <th v-if="canManageProducts">Acciones</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="product in filteredProducts" :key="product.id">
                  <td>
                    <strong>{{ product.nombre }}</strong>
                    <small v-if="product.descripcion">{{ product.descripcion }}</small>
                  </td>
                  <td>{{ product.categoria || 'Sin categoría' }}</td>
                  <td>{{ formatCurrency(product.precio_venta) }}</td>
                  <td>{{ formatQuantity(product.stock_total) }}</td>
                  <td>{{ formatQuantity(product.stock_minimo) }}</td>
                  <td>
                    <span class="products-status" :class="stockStatus(product).className">
                      {{ stockStatus(product).label }}
                    </span>
                  </td>
                  <td v-if="canManageProducts" class="products-row-actions">
                    <button class="products-secondary" type="button" @click="openRecipeEditor(product)">
                      Receta
                    </button>
                    <button class="products-secondary" type="button" @click="startEdit(product)">Editar</button>
                    <button
                      v-if="canDeactivateProducts"
                      class="products-danger"
                      type="button"
                      @click="requestProductDeactivation(product)"
                    >Desactivar</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="products-empty">
            {{ products.length ? 'No hay productos que coincidan con la búsqueda.' : 'Todavía no hay productos registrados.' }}
            <button
              v-if="canManageProducts && !products.length"
              class="products-inline-link"
              type="button"
              @click="startCreate"
            >Registrar el primer producto</button>
          </div>
        </section>
      </section>
    </main>

    <dialog
      ref="deactivationDialog"
      class="products-confirm-dialog"
      aria-labelledby="product-deactivation-title"
      aria-describedby="product-deactivation-description"
      @cancel="handleDeactivationCancel"
      @close="handleDeactivationClose"
    >
      <div class="products-dialog-icon" aria-hidden="true">!</div>
      <h2 id="product-deactivation-title">Confirmar desactivación</h2>
      <p v-if="productToDeactivate" class="products-dialog-product">{{ productToDeactivate.nombre }}</p>
      <p id="product-deactivation-description">
        Al desactivar este producto dejará de estar disponible para nuevas ventas y órdenes.
        Los registros históricos se conservarán.
      </p>
      <p v-if="deactivationError" class="products-inline-error" role="alert">{{ deactivationError }}</p>
      <div class="products-form-actions">
        <button
          class="products-secondary"
          type="button"
          :disabled="deactivating"
          @click="deactivationDialog?.close()"
        >Cancelar</button>
        <button
          class="products-danger"
          type="button"
          :disabled="deactivating"
          @click="deactivateProduct"
        >{{ deactivating ? 'Desactivando…' : 'Sí, desactivar' }}</button>
      </div>
    </dialog>

    <dialog
      ref="recipeDialog"
      class="products-recipe-dialog"
      aria-labelledby="recipe-dialog-title"
      @cancel="handleRecipeCancel"
      @close="handleRecipeClose"
    >
      <div class="products-panel-heading">
        <div>
          <h2 id="recipe-dialog-title">Receta del producto</h2>
          <p v-if="recipeProduct">{{ recipeProduct.nombre }}</p>
        </div>
      </div>
      <p class="products-recipe-note">
        Indica la cantidad de cada materia prima necesaria para producir una unidad.
        Al guardar, la receta anterior se reemplaza.
      </p>

      <div v-if="recipeLoading" class="products-empty">Cargando receta y materias primas…</div>
      <div v-else-if="recipeMaterials.length" class="products-recipe-list">
        <div v-for="(item, index) in recipeItems" :key="index" class="products-recipe-row">
          <label>
            Materia prima *
            <select v-model="item.materia_prima_id" required>
              <option
                v-for="material in recipeMaterials"
                :key="material.id"
                :value="String(material.id)"
                :disabled="recipeItems.some((other, otherIndex) =>
                  otherIndex !== index && other.materia_prima_id === String(material.id))"
              >
                {{ material.nombre }} ({{ material.unidad_medida }})
              </option>
            </select>
          </label>
          <label>
            Cantidad por unidad *
            <input
              v-model="item.cantidad_necesaria"
              type="number"
              min="0.001"
              step="0.001"
              required
            >
          </label>
          <button
            class="products-danger"
            type="button"
            :disabled="recipeItems.length <= 1 || recipeSaving"
            :aria-label="`Quitar ingrediente ${index + 1}`"
            @click="removeRecipeItem(index)"
          >Quitar</button>
        </div>
        <button
          class="products-secondary"
          type="button"
          :disabled="recipeItems.length >= recipeMaterials.length || recipeSaving"
          @click="addRecipeItem"
        >Agregar materia prima</button>
      </div>
      <div v-else-if="!recipeError" class="products-empty">
        No hay materias primas disponibles para crear la receta.
      </div>

      <p v-if="recipeError" class="products-inline-error" role="alert">{{ recipeError }}</p>
      <div class="products-form-actions">
        <button
          class="products-secondary"
          type="button"
          :disabled="recipeSaving"
          @click="recipeDialog?.close()"
        >Cancelar</button>
        <button
          v-if="recipeMaterials.length"
          class="products-primary"
          type="button"
          :disabled="recipeSaving || recipeLoading || recipeLoadFailed"
          @click="saveRecipe"
        >{{ recipeSaving ? 'Guardando…' : 'Guardar receta' }}</button>
      </div>
    </dialog>
  </div>
</template>
