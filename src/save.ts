import {district,districtNames,hasFloor,type StreetPosition} from './district'

export type Save = {
  room: number
  x: number
  hp: number
  coins: number
  seen: number[]
  collected: string[]
  defeated: string[]
  memory: Record<string, number>
  bought: number[]
  gates: number[]
  ended: boolean
  street?: StreetPosition
  fountains?: number[]
}

export function fresh(): Save {
  return {
    room: 0, x: 3, hp: 5, coins: 10, seen: [0], collected: [], defeated: [],
    memory: {}, bought: [], gates: [], ended: false,
  }
}

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const room = (n: number) => count(n) && n <= 9
const ids = (a: unknown) => Array.isArray(a) && a.every(id => typeof id === 'string')
function valid(s: Save) {
  return !!s && room(s.room) && Number.isFinite(s.x) && s.x >= 0 && s.x <= 80 &&
    count(s.coins) && Array.isArray(s.seen) && s.seen.every(room) &&
    ids(s.collected) && ids(s.defeated) && Array.isArray(s.bought) && s.bought.every(count) &&
    count(s.hp) && s.hp>0 && s.hp<=(s.bought.includes(0)?6:5) &&
    Array.isArray(s.gates) && s.gates.every(count) && typeof s.ended === 'boolean' &&
    (s.fountains===undefined||Array.isArray(s.fountains)&&s.fountains.every(i=>count(i)&&districtNames[i]&&s.seen.includes(i))) &&
    (s.street===undefined||!!s.street&&!!districtNames[s.room]&&Number.isFinite(s.street.heading)&&
      Number.isFinite(s.street.x)&&Number.isFinite(s.street.z)&&hasFloor(district(s.room),s.street.x,s.street.z)) &&
    !!s.memory && Object.getPrototypeOf(s.memory) === Object.prototype &&
    Object.values(s.memory).every(Number.isFinite)
}

type Slot = { version: 1; revision: number; data: Save }
const database = 'the-bell-that-ate-sunday'
const store = 'checkpoints'
const current = 'current'
const previous = 'previous'

function local(key: string): Slot | null {
  try { return JSON.parse(localStorage.getItem(database + '.' + key) ?? 'null') }
  catch { return null }
}

function latest(slots: (Slot | null)[]) {
  let best: Slot | null = null
  for (const slot of slots) {
    if (slot?.version === 1 && count(slot.revision) && valid(slot.data) &&
        (!best || slot.revision > best.revision)) best = slot
  }
  return best
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(database, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(store)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
}

async function access(snapshot?: Save, restart = false): Promise<Save | null> {
  // A newer fallback can outlive a temporary loss of IndexedDB access.
  const fallback = latest([local(current), local(previous)])
  let last = fallback
  const record = (): Slot => ({
    version: 1, revision: Math.max(Date.now(), (last?.revision ?? 0) + 1), data: snapshot!,
  })
  let db: IDBDatabase | undefined
  try {
    db = await open()
    await new Promise<void>((resolve, reject) => {
      // Read and rotate inside one transaction so other tabs see a complete pair.
      const tx = db!.transaction(store, snapshot ? 'readwrite' : 'readonly')
      const slots = tx.objectStore(store)
      const request = slots.getAll()
      request.onsuccess = () => {
        last = latest([...request.result, fallback])
        if (!snapshot) return
        if (!restart && last) slots.put(last, previous)
        else slots.delete(previous)
        slots.put(record(), current)
      }
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve()
    })
  } catch {
    if (!snapshot) return last?.data ?? null
    if (!restart && last) localStorage.setItem(database + '.' + previous, JSON.stringify(last))
    else localStorage.removeItem(database + '.' + previous)
    localStorage.setItem(database + '.' + current, JSON.stringify(record()))
    return null
  } finally {
    db?.close()
  }
  // The committed pair supersedes this browser's temporary fallback. In
  // particular, a restart must not revive a discarded save on the next load.
  if (snapshot && fallback) {
    try {
      for (const key of [current, previous]) {
        if ((local(key)?.revision ?? 0) <= fallback.revision) localStorage.removeItem(database + '.' + key)
      }
    } catch { /* IndexedDB committed even if local storage became unavailable. */ }
  }
  return last?.data ?? null
}

// Snapshot before waiting. Movement and pickups can mutate the live save while
// a previous write is still pending. A failed write must not stall later saves.
let writes = Promise.resolve()
function write(data: Save, restart: boolean) {
  const snapshot = structuredClone(data)
  if (!valid(snapshot)) return Promise.reject(new Error('Invalid checkpoint'))
  const result = writes.then(async () => { await access(snapshot, restart) })
  writes = result.catch(() => {})
  return result
}

export async function load(): Promise<Save | null> {
  await writes
  const data=await access()
  if(data?.fountains)data.fountains=[...new Set(data.fountains)]
  return data
}

export async function save(data: Save): Promise<void> { return write(data, false) }
export async function reset(data: Save): Promise<void> { return write(data, true) }
