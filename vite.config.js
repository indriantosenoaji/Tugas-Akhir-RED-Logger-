import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        login: resolve(__dirname, 'login.html'),
        welcome: resolve(__dirname, 'welcome.html'),
        // TAMBAHKAN BARIS INI
        history: resolve(__dirname, 'history.html'), 
      },
    },
  },
})