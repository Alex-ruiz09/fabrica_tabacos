import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('../components/login.vue')  

       
        
      
    },
    {
      path: '/',
      name: 'dashboard',
      component: () => import('../components/Dashboard.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/ventas',
      name: 'ventas',
      component: () => import('../components/SalesView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/clientes',
      name: 'clientes',
      component: () => import('../components/ClientesView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/materias-primas',
      name: 'materias-primas',
      component: () => import('../components/MateriasPrimasView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/productos',
      name: 'productos',
      component: () => import('../components/ProductosView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/produccion',
      name: 'produccion',
      component: () => import('../components/ProduccionView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/proveedores',
      name: 'proveedores',
      component: () => import('../components/ProvidersView.vue'),
      meta: { requiresAuth: true }
    }
  ]
})

// Guardia de navegación global
router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()
  
  // Si la ruta requiere autenticación y no está logueado -> al login
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    next('/login')
  } 
  // Si ya está logueado y va al login -> al dashboard
  else if (to.name === 'login' && authStore.isAuthenticated) {
    next('/')
  } 
  else {
    next()
  }
})

export default router