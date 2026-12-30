import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'
import './composables/useTheme' // before anything is drawn

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
