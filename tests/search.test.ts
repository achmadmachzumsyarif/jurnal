import { expect, it } from 'vitest'
import type { Entry } from '../src/db'
import { buildIndex, excerpt, search } from '../src/search'
import { addTag, tagCounts } from '../src/tags'

const e = (id: string, title: string, body: string, tags: string[] = []) => ({ id, title, body, tags }) as Entry
const list = [e('1', 'Kopi sore', 'Mampir di café', ['santai']), e('2', '', 'Kebanyakan kopi, tidur jam dua', ['tidur-malam']), e('3', 'Sawah', 'Sepeda', [])]
const ids = (q: string, f = {}) => search(buildIndex(list), q, f).map((x) => x.id)

it('mencari di judul, isi, dan tag, tanpa membedakan huruf besar atau aksen', () => {
  expect(ids('KOPI')).toEqual(['1', '2'])
  expect(ids('cafe')).toEqual(['1'])
  expect(ids('dua kopi')).toEqual(['2'])
  expect(ids('santai')).toEqual(['1'])
  expect(ids('#tidur')).toEqual(['2'])
  expect(ids('#kopi')).toEqual([])
  expect(ids('xyz')).toEqual([])
})

it('menggabungkan filter tag dan foto', () => {
  expect(ids('kopi', { tag: 'santai' })).toEqual(['1'])
  expect(ids('', { hasPhoto: new Set(['3']) })).toEqual(['3'])
  expect(ids('kopi', { hasPhoto: new Set(['3']) })).toEqual([])
})

it('cuplikan menampilkan kata yang letaknya jauh', () => {
  expect(excerpt(e('x', 'J', 'kata '.repeat(60) + 'harta karun'), 'harta').text).toMatch(/^…kata .*harta karun$/)
})

it('merapikan tag', () => {
  expect(addTag(['a'], ' #Kopi  Pagi, ')).toEqual(['a', 'kopi-pagi'])
  expect(addTag(['a'], 'A')).toEqual(['a'])
  expect(addTag(['a'], ' # ')).toEqual(['a'])
  expect(tagCounts([{ tags: ['b', 'a'] }, { tags: ['b'] }])).toEqual(['b', 'a'])
})
