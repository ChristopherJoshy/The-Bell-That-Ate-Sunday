// Node 22.18+ or Node 22.6+ with --experimental-strip-types. See docs/world.md.
import { deepStrictEqual, ok } from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rooms, type Room } from '../src/rooms.ts'

const output = fileURLToPath(new URL('../artifacts/', import.meta.url))
const path = output + 'everwild.ldtk'
const grid = 4
const scale = 60
const floor = 20 * scale
const height = floor + 5 * scale
const px = (v: number) => Math.round(v * scale)
const iid = (id: number) => 'daff0d11-8c77-4248-8e46-' + String(id).padStart(12, '0')

// LDtk stores the editor's typed value separately from the exported value.
function field(uid: number, identifier: string, type: 'String' | 'Int' = 'String') {
  return {
    uid, identifier, __type: type, type: 'F_' + type, isArray: false, canBeNull: false,
    editorDisplayMode: 'NameAndValue', editorDisplayPos: 'Above', editorDisplayScale: 1,
    editorAlwaysShow: false, editorCutLongValues: true, editorShowInWorld: true,
    editorLinkStyle: 'CurvedArrow', useForSmartColor: false, searchable: true, exportToToc: false,
    allowOutOfLevelRef: false, allowedRefTags: [], allowedRefs: 'Any', autoChainRef: false, symmetricalRef: false,
  }
}
function value(def: ReturnType<typeof field>, data: string | number) {
  return {
    defUid: def.uid, __identifier: def.identifier, __type: def.__type, __value: data,
    realEditorValues: [{ id: 'V_' + def.__type, params: [data] }],
  }
}

const title = field(2, 'Name'), style = field(3, 'Scene')
const text = field(4, 'Message'), target = field(5, 'TargetRoom', 'Int')

function entity(uid: number, identifier: string, color: string, width: number, h: number,
                attribute?: ReturnType<typeof field>) {
  const block = identifier === 'Roof' || identifier === 'Ledge'
  const coin = identifier === 'Coin'
  return {
    uid, identifier, color, width, height: h, pivotX: block ? 0 : .5, pivotY: block ? 0 : coin ? .5 : 1,
    resizableX: block, resizableY: block, fieldDefs: attribute ? [attribute] : [], tags: [],
    keepAspectRatio: false, showName: !coin, allowOutOfBounds: false, exportToToc: false,
    renderMode: coin ? 'Ellipse' : 'Rectangle', hollow: false, lineOpacity: 1, fillOpacity: .66,
    tileOpacity: 1, tileRenderMode: 'FitInside', nineSliceBorders: [], maxCount: 0,
    limitBehavior: 'PreventAdding', limitScope: 'PerLevel',
  }
}

const types = {
  Roof: entity(10, 'Roof', '#416373', 180, 300),
  Ledge: entity(11, 'Ledge', '#46B3B1', 180, 27),
  Coin: entity(12, 'Coin', '#FFE08C', 24, 24),
  Crow: entity(13, 'Crow', '#D05362', 66, 68),
  Note: entity(14, 'Note', '#FFBA80', 26, 42, text),
  Door: entity(15, 'Door', '#A7A0F7', 72, 138, target),
  Owl: entity(16, 'Owl', '#FFA775', 94, 118),
  Nell: entity(17, 'Nell', '#FD8172', 72, 94),
  PlateA: entity(18, 'PlateA', '#35F1ED', 114, 12),
  PlateB: entity(19, 'PlateB', '#35F1ED', 114, 12),
  Gate: entity(20, 'Gate', '#F5BF62', 40, 300),
  Entry: entity(21, 'Entry', '#82E6A2', 42, 81),
  Return: entity(22, 'Return', '#82E6A2', 42, 81),
  Warden: entity(23, 'Warden', '#EB475C', 132, 256),
  Start: entity(24, 'Start', '#BAF976', 42, 81),
}
type Kind = keyof typeof types
type Instance = {
  __identifier: Kind, __grid: number[], __pivot: number[], __tags: string[], __smartColor: string,
  iid: string, defUid: number, px: number[], width: number, height: number, fieldInstances: ReturnType<typeof value>[]
}

const layer = {
  uid: 1, identifier: 'Gameplay', type: 'Entities', __type: 'Entities', gridSize: grid,
  displayOpacity: 1, inactiveOpacity: .45, renderInWorldView: true, hideFieldsWhenInactive: false,
  canSelectWhenInactive: true, hideInList: false, requiredTags: [], excludedTags: [], uiFilterTags: [],
  pxOffsetX: 0, pxOffsetY: 0, guideGridWid: 15, guideGridHei: 15, tilePivotX: 0, tilePivotY: 0,
  parallaxFactorX: 0, parallaxFactorY: 0, parallaxScaling: true, useAsyncRender: false,
  autoRuleGroups: [], intGridValues: [], intGridValuesGroups: [],
}

const branches = new Map<number, number>()
rooms.forEach((r, i) => { if (r.door) branches.set(r.door[2], i) })
const main = rooms.flatMap((_, i) => branches.has(i) ? [] : [i])
function level(room: Room, i: number) {
  const uid = 100 + i, pxWid = px(room.width)
  const parent = branches.get(i)
  const worldX = main.filter(n => n < (parent ?? i)).reduce((x, n) => x + px(rooms[n].width), 0)
  const worldY = parent === undefined ? 0 : -height - 120
  const entityInstances: Instance[] = []
  const counts = new Map<Kind, number>()
  function add(kind: Kind, x: number, y: number, data?: string | number, w?: number, h?: number) {
    const def = types[kind]
    const index = counts.get(kind) ?? 0
    counts.set(kind, index + 1)
    const pos = [px(x), floor - px(y)]
    entityInstances.push({
      iid: iid(uid * 1000000 + def.uid * 10000 + index), __identifier: kind, defUid: def.uid,
      __grid: pos.map(p => Math.floor(p/grid)), __pivot: [def.pivotX, def.pivotY], __tags: [],
      __smartColor: def.color, px: pos, width: w ?? def.width, height: h ?? def.height,
      fieldInstances: data === undefined ? [] : [value(def.fieldDefs[0], data)],
    })
  }
  room.platforms.forEach(p => add(p.oneWay ? 'Ledge' : 'Roof', p.x, p.y, undefined, px(p.w), px(p.h)))
  room.coins.forEach(([x,y]) => add('Coin', x, y))
  room.crows.forEach(([x,y]) => add('Crow', x, y))
  room.notes.forEach(([x,y,n]) => add('Note', x, y, n))
  if (room.gate) {
    add('PlateA', room.gate[0], 0)
    add('PlateB', room.gate[1], 0)
    add('Gate', room.gate[2], 0)
  }
  if (room.door) add('Door', ...room.door)
  if (room.owl !== undefined) add('Owl', room.owl, 0)
  if (room.nell !== undefined) add('Nell', room.nell, 0)
  if (room.scene === 'boss') add('Warden', 15, 0)
  if (i === 0) add('Start', 3, 0)
  else add('Entry', 2.5, 0)
  if (parent === undefined && room.nell === undefined) add('Return', room.width - 2.5, 0)

  return {
    uid, iid: iid(uid), identifier: room.name.replaceAll(' ', '_'), useAutoIdentifier: false,
    worldX, worldY, worldDepth: 0, pxWid, pxHei: height, __bgColor: '#142339', __smartColor: '#419996',
    bgPivotX: .5, bgPivotY: .5, fieldInstances: [value(title, room.name), value(style, room.scene)],
    __neighbours: parent !== undefined ? [] : main.filter(j => Math.abs(j-i) === 1)
      .map(j => ({ dir: j < i ? 'w' : 'e', levelIid: iid(100+j) })),
    layerInstances: [{
      iid: iid(10000+i), __identifier: layer.identifier, __type: layer.type, __gridSize: grid,
      layerDefUid: layer.uid, levelId: uid, __cWid: pxWid/grid, __cHei: height/grid, __opacity: 1,
      __pxTotalOffsetX: 0, __pxTotalOffsetY: 0, pxOffsetX: 0, pxOffsetY: 0, visible: true,
      gridTiles: [], autoLayerTiles: [], intGridCsv: [], optionalRules: [], seed: uid, entityInstances,
    }],
  }
}

const project = {
  iid: iid(1), dummyWorldIid: iid(2), jsonVersion: '1.5.3', appBuildId: 473702, nextUid: 100 + rooms.length,
  worldLayout: 'Free', worldGridWidth: 1200, worldGridHeight: height, defaultGridSize: grid,
  defaultLevelWidth: 1200, defaultLevelHeight: height, defaultEntityWidth: 60, defaultEntityHeight: 60,
  defaultPivotX: .5, defaultPivotY: 1, bgColor: '#0B1221', defaultLevelBgColor: '#142339',
  defs: { layers: [layer], entities: Object.values(types), levelFields: [title, style], enums: [], externalEnums: [], tilesets: [] },
  levels: rooms.map(level), worlds: [], toc: [], flags: [], customCommands: [], identifierStyle: 'Capitalize',
  levelNamePattern: 'Room_%idx', backupLimit: 10, backupOnSave: true, externalLevels: false,
  simplifiedExport: false, exportTiled: false, imageExportMode: 'None', exportLevelBg: false, minifyJson: false,
}

// Match against regenerated IDs, never the editor's stacking order. Saved games
// identify crows and coins by source index, so deletion or renumbering is unsafe.
function review(input: typeof project): Room[] {
  ok(input.iid === project.iid && !input.externalLevels && input.levels.length === rooms.length, 'Unexpected project layout')
  return project.levels.map((original, i) => {
    const room = structuredClone(rooms[i])
    const l = input.levels.find(v => v.iid === original.iid)
    ok(l && l.pxWid === original.pxWid && l.pxHei === height && l.layerInstances.length === 1, room.name)
    for (const f of original.fieldInstances)
      ok(l.fieldInstances.find(v => v.defUid === f.defUid)?.__value === f.__value, 'Keep room name and scene fixed')
    const edit = l.layerInstances[0]
    const baseline = original.layerInstances[0].entityInstances
    ok(edit.layerDefUid === layer.uid && edit.__pxTotalOffsetX === 0 && edit.__pxTotalOffsetY === 0 &&
       edit.entityInstances.length === baseline.length, 'Keep the Gameplay layer and entity count intact')
    const entities = new Map(edit.entityInstances.map(e => [e.iid, e]))
    let platform = 0, coin = 0, crow = 0, note = 0
    for (const ref of baseline) {
      const e = entities.get(ref.iid)
      const label = room.name + ' / ' + ref.__identifier
      ok(e && e.defUid === ref.defUid && e.__identifier === ref.__identifier, label)
      deepStrictEqual(e.__pivot, ref.__pivot, label)
      ok(Array.isArray(e.px) && e.px.length === 2 && e.px.every(Number.isInteger), label)
      const [left, top] = e.px
      const x = left / scale, y = (floor - top) / scale
      ok(left >= 0 && top >= 0 && left <= l.pxWid && top <= floor, label)
      if (e.__identifier === 'Roof' || e.__identifier === 'Ledge') {
        ok(Number.isInteger(e.width) && Number.isInteger(e.height) && e.width > 0 && e.height > 0 &&
           left + e.width <= l.pxWid && top + e.height <= height, label)
        Object.assign(room.platforms[platform++], { x, y, w: e.width/scale, h: e.height/scale })
        continue
      }
      ok(e.width === ref.width && e.height === ref.height, label)
      switch (e.__identifier) {
        case 'Coin': room.coins[coin++] = [x,y]; break
        case 'Crow': room.crows[crow++] = [x,y]; break
        case 'Note': {
          const message = e.fieldInstances.find(f => f.defUid === text.uid)?.__value
          ok(typeof message === 'string' && message.trim(), label)
          room.notes[note++] = [x,y,message]
          break
        }
        case 'Door':
          ok(e.fieldInstances.find(f => f.defUid === target.uid)?.__value === room.door![2], label)
          room.door = [x,y,room.door![2]]
          break
        case 'Owl': case 'Nell':
          ok(y === 0, label)
          room[e.__identifier === 'Owl' ? 'owl' : 'nell'] = x
          break
        case 'PlateA': case 'PlateB': case 'Gate':
          ok(y === 0, label)
          room.gate![e.__identifier === 'PlateA' ? 0 : e.__identifier === 'PlateB' ? 1 : 2] = x
          break
        default: deepStrictEqual(e.px, ref.px, 'Fixed marker ' + label)
      }
    }
    if (room.gate) {
      const [a,b,end] = room.gate
      ok(a < b && b < end, 'Keep plate A, plate B and the gate in order')
    }
    return room
  })
}

const [action = 'export', arg] = process.argv.slice(2)
mkdirSync(output, { recursive: true })
if (action === 'export') {
  deepStrictEqual(review(project), rooms, 'LDtk round trip changed room data')
  const data = JSON.stringify(project, null, 2) + '\n'
  if (existsSync(path) && readFileSync(path, 'utf8') !== data && arg !== '--force')
    throw new Error('Keep a copy of the existing project first. Use export --force to replace it.')
  writeFileSync(path, data)
  console.log('Verified', rooms.length, 'rooms. Wrote', path)
} else if (action === 'review') {
  const result = review(JSON.parse(readFileSync(arg ?? path, 'utf8')))
  writeFileSync(output + 'rooms-reviewed.json', JSON.stringify(result, null, 2) + '\n')
  console.log('Wrote', output + 'rooms-reviewed.json')
} else {
  throw new Error('Use export [--force] or review [project.ldtk]')
}
