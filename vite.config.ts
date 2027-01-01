import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Alamat relatif agar aplikasi berjalan di subfolder mana pun (misalnya GitHub Pages).
  base: './',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    env: { TZ: 'Asia/Jakarta' },
  },
})
