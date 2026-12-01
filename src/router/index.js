import { createRouter, createWebHashHistory } from 'vue-router';
import { IS_CN_BOSS_RELEASE } from '../domain/buildProfile';

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      redirect: { name: 'Workbench' },
    },
    {
      path: '/editor',
      redirect: { name: 'Workbench' },
    },
    {
      path: '/workbench',
      name: 'Workbench',
      component: () => import('../views/Workbench.vue'),
    },
    {
      path: '/preset',
      name: 'Preset',
      redirect: {
        name: 'Workbench',
        query: { presets: '1' },
      },
    },
    ...(!IS_CN_BOSS_RELEASE ? [{
      path: '/handbook',
      name: 'Handbook',
      component: () => import('../views/Handbook.vue'),
    },
    {
      path: '/guide',
      name: 'Guide',
      component: () => import('../views/Guide.vue'),
    },
    {
      path: '/data-editor',
      name: 'DataEditor',
      component: () => import('../views/DataEditor.vue'),
    }] : []),
    {
      path: '/:pathMatch(.*)*',
      redirect: '/workbench',
    },
  ],
});

export default router;
