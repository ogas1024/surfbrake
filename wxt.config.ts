import { defineConfig } from 'wxt'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  suppressWarnings: {
    firefoxDataCollection: true,
  },
  manifest: {
    name: 'SurfBrake',
    description: '浏览时间管理 — 用真实的时间预算约束浏览行为',
    permissions: ['tabs', 'storage', 'idle'],
    browser_specific_settings: {
      gecko: {
        id: 'surfbrake@ogas.dev',
      },
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
})
