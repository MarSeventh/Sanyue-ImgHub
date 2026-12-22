import { ref } from 'vue'
import { requestErrorCode, requestErrorMessage } from '@/utils/requestError'
import { createRouter, createWebHistory, START_LOCATION } from 'vue-router'
import { ElMessage } from 'element-plus'
import store from '../store'
import axios from '@/utils/axios'
import i18n from '@/locales'
import { OverlayScrollbars } from 'overlayscrollbars'

export const initialSessionError = ref('')

function sessionGuard(admin) {
  const requiredField = admin ? 'adminRequired' : 'userRequired'
  const loginState = admin ? 'adminLoggedIn' : 'userLoggedIn'
  const updateLogin = admin ? 'setAdminLoggedIn' : 'setUserLoggedIn'

  return async (to, from) => {
    if (from === START_LOCATION) initialSessionError.value = ''
    try {
      const response = await axios.get('/api/auth/sessionCheck', { withCredentials: true })
      const data = response.data
      const required = data?.[requiredField]
      if (requestErrorCode(response) || typeof required !== 'boolean' ||
          typeof data.valid !== 'boolean' || (data.valid && !['admin', 'user'].includes(data.authType))) {
        throw Object.assign(new Error('Invalid session response'), { response })
      }

      if (!required || (data.valid && (!admin || data.authType === 'admin'))) {
        if (admin) {
          const fresh = !['dashboard', 'systemConfig', 'customerConfig'].includes(from.name)
          store.commit('beginAdminAccess', { required, fresh: !required && fresh })
        }
        store.commit(updateLogin, true)
        return true
      }
    } catch (error) {
      if (!error.response || requestErrorCode(error.response) !== 'AUTH_FAILED') {
        const message = requestErrorMessage(error, i18n.global.t('request.INVALID_RESPONSE'))
        // 首次打开页面时没有可退回的视图，保留原地址以便重试。
        if (from === START_LOCATION) initialSessionError.value = message
        else ElMessage.error({ message, grouping: true })
        return false
      }
    }

    if (store.state[loginState]) ElMessage.error(i18n.global.t('request.AUTH_FAILED'))
    store.commit(updateLogin, false)
    return { name: admin ? 'adminLogin' : 'login' }
  }
}

const adminAuthGuard = sessionGuard(true)
const userAuthGuard = sessionGuard(false)

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/UploadHome.vue'),
    beforeEnter: userAuthGuard
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue')
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('../views/AdminDashBoard.vue'),
    beforeEnter: adminAuthGuard
  },
  {
    path: '/customerConfig',
    name: 'customerConfig',
    component: () => import('../views/CustomerConfig.vue'),
    beforeEnter: adminAuthGuard
  },
  {
    path: '/systemConfig',
    name: 'systemConfig',
    component: () => import('../views/SystemConfig.vue'),
    beforeEnter: adminAuthGuard
  },
  {
    path: '/adminLogin',
    name: 'adminLogin',
    component: () => import('../views/AdminLogin.vue'),
  },
  {
    path: '/blockimg',
    name: 'blockimg',
    component: () => import('../views/BlockImage.vue'),
  },
  {
    path: '/whiteliston',
    name: 'whiteliston',
    component: () => import('../views/WhiteListOn.vue'),
  },
  {
    path: '/browse/:dir*',
    name: 'publicBrowse',
    component: () => import('../views/PublicBrowse.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'notFound',
    component: () => import('../views/NotFound.vue'),
  },
]

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (!['dashboard', 'customerConfig', 'systemConfig'].includes(to.name)) return false
    if (to.path === from.path && (to.name !== 'systemConfig' || to.hash === from.hash)) return false

    const position = { ...(savedPosition || { left: 0, top: 0 }), behavior: 'instant' }
    const scroller = OverlayScrollbars(document.body)?.elements().scrollOffsetElement
    if (scroller && scroller !== document.scrollingElement) {
      scroller.scrollTo(position)
      return false
    }
    return position
  }
})

export default router
