import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Tulis dist/sw.js berisi daftar semua berkas hasil build. Versinya berubah jika isinya berubah. */
function serviceWorker(): Plugin {
  let out = 'dist'
  return {
    name: 'jurnal-sw',
    apply: 'build',
    configResolved: (config) => void (out = config.build.outDir),
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1))
        .sort()
      const template = readFileSync('sw.template.js', 'utf8')
      const hash = createHash('sha256').update(template)
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)))
      const urls = files.map((f) => (f === 'index.html' ? './' : `./${f}`))
      writeFileSync(
        join(out, 'sw.js'),
        template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(urls)),
      )
    },
  }
}

export default defineConfig({
  // Alamat relatif agar aplikasi berjalan di subfolder GitHub Pages.
  base: './',
  plugins: [react(), serviceWorker()],
  test: {
    include: ['tests/**/*.test.ts'],
    // Semua tes dijalankan dua kali: tanpa kunci, dan dengan isi terenkripsi.
    projects: [
      { extends: true, test: { name: 'biasa', env: { TZ: 'Asia/Jakarta' } } },
      { extends: true, test: { name: 'terkunci', env: { TZ: 'Asia/Jakarta' }, setupFiles: ['tests/dengan-kunci.ts'], exclude: ['tests/vault.test.ts'] } },
    ],
  },
})
