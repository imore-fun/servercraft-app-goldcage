import { createApp } from 'vue'
import App from './App.vue'
import sc from './api/sdk'
import './lib/core'
import './styles.css'

function ensureMountPoint(): HTMLElement {
  const existing = document.getElementById('app')
  if (existing) return existing
  const created = document.createElement('div')
  created.id = 'app'
  document.body.appendChild(created)
  return created
}

createApp(App).mount(ensureMountPoint())

// 宿主用它确认 bundle 真的启动过。
;(window as unknown as { __SC_APP_BOOTED?: boolean }).__SC_APP_BOOTED = true

sc.ready
  .then((info) => {
    const theme = info?.theme === 'light' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    document.documentElement.lang = info?.locale === 'en' ? 'en' : 'zh-CN'
  })
  .catch(() => {
    document.documentElement.dataset.theme = 'dark'
  })
