import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import { handleUnauthorized, session } from './lib/api'
import './lib/theme'
import './style.css'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { public: true } },
    { path: '/', name: 'overview', component: () => import('./views/OverviewView.vue') },
    { path: '/geraete', name: 'devices', component: () => import('./views/DevicesView.vue') },
    { path: '/adressbuecher/:ab?', name: 'books', component: () => import('./views/AddressBooksView.vue') },
    { path: '/verbindungen', name: 'connections', component: () => import('./views/ConnectionsView.vue') },
    { path: '/benutzer', name: 'users', component: () => import('./views/UsersView.vue'), meta: { admin: true } },
    { path: '/gruppen', name: 'groups', component: () => import('./views/GroupsView.vue'), meta: { admin: true } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

router.beforeEach((to) => {
  if (to.meta.public) return session.token ? { name: 'overview' } : true
  if (!session.token) return { name: 'login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} }
  if (to.meta.admin && !session.user?.admin) return { name: 'overview' }
  return true
})

handleUnauthorized(() => router.push({ name: 'login' }))

createApp(App).use(router).mount('#app')

// After a new version is rolled out, an open tab still asks for the old chunk names (404).
// Reload once so the tab picks up the new build instead of showing an empty page.
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  if (sessionStorage.getItem('reloaded') !== '1') {
    sessionStorage.setItem('reloaded', '1')
    location.reload()
  }
})
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('reloaded'), 5000))
