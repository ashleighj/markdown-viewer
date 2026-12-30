import { createRouter, createWebHashHistory } from 'vue-router'
import WelcomeView from './views/WelcomeView.vue'
import WorkspaceView from './views/WorkspaceView.vue'
import FileView from './views/FileView.vue'
import UrlView from './views/UrlView.vue'
import NotFoundView from './views/NotFoundView.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'welcome', component: WelcomeView },
    { path: '/url', name: 'url', component: UrlView },
    { path: '/ws/:workspaceId', name: 'workspace', component: WorkspaceView },
    {
      path: '/ws/:workspaceId/:path(.*)',
      name: 'file',
      component: FileView,
    },
    { path: '/:rest(.*)*', name: 'not-found', component: NotFoundView },
  ],
})

export default router
