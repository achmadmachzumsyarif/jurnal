import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useReducer, useState, type MouseEvent } from 'react'
import { addDays, dateParts, isDate, sheetPart, weekStart } from '../date'
import type { Sheet } from '../db'
import { Draft } from '../draft'
import { storyOn } from '../entries'
import { HabitDots } from '../HabitDots'
import { BackIcon, CloseIcon } from '../icons'
import { Nav } from '../Nav'
import { settled, track } from '../pending'
import { go, openStory } from '../router'
import { getEveningHour } from '../settings'
import { AddForm, ListDialog, TaskDialog } from '../SheetDialogs'
import {
  acceptCarry, addDump, addTask, addTomorrow, dumpToTask, editSheet, habitWeek, loadSheet, MAX_JOY, removeTask, setItems,
  setJoy, skipCarry, tapJoy, toggleHabit, unskipCarry, updateTask, weekSheets,
} from '../sheets'
import { closeDraft, showToast, takeFailedStory } from '../toast'
import { useToday } from '../useToday'

type Save = (change: (s: Sheet) => void) => void
type Part = 'pagi' | 'malam'

export function Lembar({ date: wantedDate, part: wantedPart }: { date: string | null; part: string | null }) {
  const today = useToday()
  const date = isDate(wantedDate) && wantedDate <= today ? wantedDate : today
  const evening = useLiveQuery(getEveningHour)
  const part: Part | null =
    wantedPart === 'pagi' || wantedPart === 'malam' ? wantedPart : evening === undefined ? null : sheetPart(evening)
  const { day, n, month } = dateParts(date)

  const show = (nextDate: string, nextPart: Part | null) =>
    go(`/lembar?${new URLSearchParams({ ...(nextDate < today && { tanggal: nextDate }), ...(nextPart && { bagian: nextPart }) })}`, { replace: true })

  return (
    <>
      <main className="sheet-page">
        <header>
          <h1>{day} <span>{n} {month}</span></h1>
          <div>
            <button type="button" aria-label="Hari sebelumnya" onClick={() => show(addDays(date, -1), part)}><BackIcon /></button>
            <button type="button" className="flip" aria-label="Hari berikutnya" disabled={date >= today} onClick={() => show(addDays(date, 1), part)}><BackIcon /></button>
          </div>
        </header>
        <div className="switch" role="group" aria-label="Bagian Lembar">
          <button type="button" aria-pressed={part === 'pagi'} onClick={() => show(date, 'pagi')}>Pagi</button>
          <button type="button" aria-pressed={part === 'malam'} onClick={() => show(date, 'malam')}>Malam</button>
        </div>
        {part && <Panel key={date} date={date} today={today} part={part} />}
      </main>
      <Nav active="lembar" />
    </>
  )
}

function Panel({ date, today, part }: { date: string; today: string; part: Part }) {
  const sheet = useLiveQuery(() => loadSheet(date), [date])
  const [dialog, setDialog] = useState<string | null>(null)

  const save: Save = (change) =>
    void track(editSheet(date, change)).catch(() => {
      // Pesan tidak terlihat di balik dialog yang terbuka.
      setDialog(null)
      showToast({ text: 'Lembar gagal disimpan', action: { label: 'Coba lagi', run: () => save(change) } })
    })

  return (
    <section className="glass sheet-panel" aria-label={part === 'pagi' ? 'Lembar pagi' : 'Lembar malam'}>
      {sheet && (part === 'pagi'
        ? <Pagi sheet={sheet} save={save} dialog={dialog} setDialog={setDialog} />
        : <Malam sheet={sheet} save={save} dialog={dialog} setDialog={setDialog} today={today} />)}
    </section>
  )
}

interface PartProps {
  sheet: Sheet
  save: Save
  /** 'dump', 'tugas', 'besok', atau id tugas */
  dialog: string | null
  setDialog: (name: string | null) => void
}

// Geser dan miring setiap catatan Isi kepala, mengikuti desain.
const SCATTER = [[0, -6], [38, 5], [0, -4], [0, -5], [36, 5], [2, -3]]

function Pagi({ sheet, save, dialog, setDialog }: PartProps) {
  const [carry] = sheet.carry
  const scattered = sheet.dump.length <= SCATTER.length
  const above = Math.ceil(sheet.dump.length / 2)
  const openTask = sheet.tasks.find((t) => t.id === dialog)

  const note = (d: Sheet['dump'][number], i: number) => (
    <button
      key={d.id}
      type="button"
      className={d.taskId ? 'note used' : 'note'}
      disabled={!!d.taskId}
      aria-label={d.taskId ? `${d.text}, sudah jadi tugas` : `Jadikan tugas: ${d.text}`}
      style={scattered ? { marginLeft: SCATTER[i][0], rotate: `${SCATTER[i][1]}deg` } : undefined}
      onClick={() => { const id: string = crypto.randomUUID(); save(dumpToTask(d.id, id)) }}
    >
      <span>{d.text}</span>
    </button>
  )
  const skip = () => {
    save(skipCarry(carry.id))
    showToast({ text: 'Tugas dilewati', action: { label: 'Urungkan', run: () => { save(unskipCarry(carry)); showToast({ text: 'Tugas dikembalikan' }) } } })
  }

  return (
    <div className="morning">
      {carry && (
        <section className="carry" aria-label="Dari sebelumnya">
          <span>
            <small>Dari sebelumnya, {sheet.carry.length} tugas</small>
            <span>{carry.text}</span>
          </span>
          <button type="button" onClick={() => save(acceptCarry(carry.id))}>Jadikan tugas</button>
          <button type="button" aria-label="Lewati tugas ini" onClick={skip}><CloseIcon /></button>
        </section>
      )}
      <div className="morning-columns">
        <section className={scattered ? 'dump' : 'dump as-list'} aria-label="Isi kepala">
          {!scattered && <h2>Isi kepala</h2>}
          <p>{sheet.dump.length ? 'Ketuk untuk jadi tugas' : 'Keluarkan semua yang terpikir'}</p>
          <div>
            {scattered ? sheet.dump.slice(0, above).map(note) : sheet.dump.map(note)}
            {scattered && (
              <div className="cloud">
                <svg width="126" height="88" viewBox="0 0 126 88" aria-hidden="true"><path d="M30 76 C8 78 0 54 16 44 C4 26 24 8 42 18 C52 0 82 2 86 18 C108 10 124 30 112 46 C126 62 108 80 90 72 C78 88 48 88 30 76Z" fill="#E58BB8" /></svg>
                <h2>Isi<br />kepala</h2>
              </div>
            )}
            {scattered && sheet.dump.slice(above).map((d, i) => note(d, above + i))}
          </div>
          <button type="button" className="add-button" onClick={() => setDialog('dump')}>{sheet.dump.length ? 'Tambah atau ubah' : 'Tambah catatan'}</button>
        </section>
        <section className="tasks" aria-label="Tugas">
          <h2>Tugas</h2>
          <div>
            {sheet.tasks.map((t) => (
              <div key={t.id}>
                <button type="button" role="checkbox" aria-checked={t.done} onClick={() => save(updateTask(t.id, { done: !t.done }))}>
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <rect x="2" y="2" width="16" height="16" rx="3" />
                    {t.done && <path d="M6 6 L14 14 M14 6 L6 14" stroke="#FFC58F" strokeWidth="2.4" />}
                  </svg>
                  <span>{t.text}</span>
                </button>
                <button type="button" className="when" aria-label={`Waktu ${t.text}: ${t.when ?? 'belum dipilih'}`} onClick={() => setDialog(t.id)}>
                  <span className={t.when ? 'set' : undefined}>{t.when ?? 'Pilih waktu'}</span>
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="add-button" onClick={() => setDialog('tugas')}>Tambah tugas</button>
        </section>
      </div>
      {dialog === 'dump' && (
        <ListDialog title="Isi kepala" placeholder="Apa saja yang terpikir" items={sheet.dump} onAdd={(t) => save(addDump(t))} onChange={(id, t) => save(setItems('dump', id, t))} onClose={() => setDialog(null)} />
      )}
      {dialog === 'tugas' && (
        <ListDialog title="Tugas" placeholder="Tugas yang spesifik" items={sheet.tasks} onAdd={(t) => save(addTask(t))} onChange={(id, text) => save(text === null ? removeTask(id) : updateTask(id, { text }))} onClose={() => setDialog(null)} />
      )}
      {openTask && (
        <TaskDialog task={openTask} onChange={(patch) => save(updateTask(openTask.id, patch))} onRemove={() => { save(removeTask(openTask.id)); setDialog(null) }} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

const point = (k: number) => {
  const a = ((k * 360) / MAX_JOY - 90) * (Math.PI / 180)
  return `${(68 + 64 * Math.cos(a)).toFixed(1)} ${(68 + 64 * Math.sin(a)).toFixed(1)}`
}

/** Irisan (1-8) di bawah ketukan; searah jarum jam dari atas. */
function sliceAt(e: MouseEvent<HTMLElement>) {
  const b = e.currentTarget.getBoundingClientRect()
  const angle = (Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180) / Math.PI
  return Math.floor(((angle + 450) % 360) / (360 / MAX_JOY)) + 1
}

function Malam({ sheet, save, dialog, setDialog, today }: PartProps & { today: string }) {
  const { date, joy } = sheet
  const week = useLiveQuery(() => weekSheets(date), [date])
  const start = weekStart(date)
  const later = Array.from({ length: 7 }, (_, i) => addDays(start, i) > today)

  return (
    <div className="evening">
      <section className="joy" aria-label="Bahagia hari ini">
        <button
          type="button"
          aria-label={`Bahagia ${joy === null ? 'belum diisi' : `${joy} dari ${MAX_JOY}`}, ketuk untuk mengubah`}
          // Tanpa sentuhan (misalnya pembaca layar), setiap ketukan menambah satu.
          onClick={(e) => save(e.detail ? tapJoy(sliceAt(e)) : setJoy(((joy ?? -1) + 1) % (MAX_JOY + 1)))}
        >
          <svg width="116" height="116" viewBox="0 0 136 136" aria-hidden="true">
            {Array.from({ length: MAX_JOY }, (_, k) => (
              <path key={k} d={`M68 68 L${point(k)} A64 64 0 0 1 ${point(k + 1)} Z`} fill={k < (joy ?? 0) ? '#E58BB8' : 'rgba(255,255,255,.06)'} stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
            ))}
          </svg>
        </button>
        <div>
          <h2>Bahagia hari ini</h2>
          <strong>{joy === null ? 'Belum diisi' : `${joy} dari ${MAX_JOY}`}</strong>
          {joy === null ? <small>Ketuk irisan untuk mengisi</small> : <button type="button" className="add-button" onClick={() => save(setJoy(null))}>Kosongkan</button>}
        </div>
      </section>
      <Story date={date} />
      <section aria-label="Kebiasaan">
        <div className="habits-head"><h2>Kebiasaan</h2>{sheet.habits.length > 0 && <small>Minggu sampai Sabtu</small>}</div>
        {sheet.habits.map((h) => {
          const days = week ? habitWeek(week, h.id) : []
          return (
            <button key={h.id} type="button" role="checkbox" className="habit" aria-checked={h.done} aria-label={`${h.name}, ${days.filter(Boolean).length} hari minggu ini`} onClick={() => save(toggleHabit(h.id))}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="2" width="20" height="20" rx="5" fill={h.done ? '#FFC58F' : 'none'} />
                {h.done && <path d="M7 12.5 L10.5 16 L17 8.5" stroke="#2A1B45" strokeWidth="2.6" />}
              </svg>
              <span>{h.name}</span>
              <HabitDots week={days} later={later} />
            </button>
          )
        })}
        {!sheet.habits.length && <button type="button" className="add-button" onClick={() => go('/atur-lembar')}>Pilih kebiasaan yang mau dicatat</button>}
      </section>
      <section className="tomorrow" aria-label="Untuk besok">
        <h2>Untuk besok</h2>
        {sheet.tomorrow.length > 0 && (
          <button type="button" aria-label={`Ubah untuk besok: ${sheet.tomorrow.map((t) => t.text).join(', ')}`} onClick={() => setDialog('besok')}>{sheet.tomorrow.map((t) => t.text).join(', ')}</button>
        )}
        <AddForm label="Tugas untuk besok" placeholder="Tugas yang spesifik" onAdd={(t) => save(addTomorrow(t))} />
      </section>
      {dialog === 'besok' && (
        <ListDialog title="Untuk besok" placeholder="Tugas yang spesifik" items={sheet.tomorrow} onAdd={(t) => save(addTomorrow(t))} onChange={(id, t) => save(setItems('tomorrow', id, t))} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

/** Cerita disimpan sebagai catatan biasa, jadi memakai simpan otomatis yang sama dengan Editor. */
function Story({ date }: { date: string }) {
  const [draft, setDraft] = useState<Draft | 'failed' | null>(() => takeFailedStory(date) ?? null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    if (draft) return
    let alive = true
    // Tunggu Editor selesai menyimpan, agar tidak memuat versi lama.
    settled().then(() => storyOn(date)).then(
      (e) => alive && setDraft(e
        ? new Draft(e.id, { entryDate: date, title: e.title, body: e.body, tags: e.tags, source: 'lembar' }, true)
        : new Draft(crypto.randomUUID(), { entryDate: date, title: '', body: '', source: 'lembar' }, false)),
      () => alive && setDraft('failed'),
    )
    return () => void (alive = false)
  }, [])

  useEffect(() => {
    if (!(draft instanceof Draft)) return
    draft.onStatus = redraw
    const save = () => void draft.flush()
    const onHide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      draft.onStatus = () => {}
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
      void closeDraft(draft)
    }
  }, [draft])

  const ready = draft instanceof Draft
  const expand = async () => {
    if (!ready) return
    await draft.flush()
    if (draft.status !== 'error') openStory(draft.id, date, draft.status === 'idle')
  }

  return (
    <section className="story" aria-label="Cerita hari ini">
      <h2>Cerita hari ini</h2>
      <label htmlFor="cerita">Apa yang paling terasa, dan kenapa?</label>
      {draft === 'failed' ? (
        <p role="alert">Cerita gagal dibuka. Tutup aplikasi, lalu buka lagi.</p>
      ) : (
        <textarea
          id="cerita"
          placeholder="Satu atau dua kalimat cukup"
          disabled={!ready}
          value={ready ? draft.value.body : ''}
          onChange={(e) => {
            if (!ready) return
            draft.change({ body: e.target.value })
            redraw()
          }}
        />
      )}
      <div>
        <button type="button" className="add-button" onClick={() => void expand()}>Tulis lebih panjang</button>
        {ready && draft.status === 'error'
          ? <button type="button" className="text-button" onClick={() => void draft.flush()}>Gagal disimpan. Coba lagi</button>
          : <small role="status">{ready && { idle: '', saving: 'Menyimpan…', saved: 'Tersimpan', error: '' }[draft.status]}</small>}
      </div>
    </section>
  )
}
