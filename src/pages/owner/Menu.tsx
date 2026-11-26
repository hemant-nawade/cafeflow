import { useState } from 'react'
import { Image as ImageIcon, Package, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react'
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, PageLoader, Select, Textarea, Toggle, VegMark, cx, useToast } from '../../components/ui'
import { useCafe } from '../../lib/session'
import { useAsync } from '../../lib/hooks'
import { friendly, rpc, supabase } from '../../lib/supabase'
import { inr } from '../../lib/format'
import type { Category, Item } from '../../lib/types'

type Opt = { id?: string; name: string; price: string }

export default function Menu() {
  const { cafe, role, limits } = useCafe()
  const toast = useToast()
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Partial<Item> | null>(null)
  const [catEdit, setCatEdit] = useState<Partial<Category> | null>(null)
  const [stockFor, setStockFor] = useState<Item | null>(null)
  const kitchenOnly = role === 'kitchen'

  const { data, loading, reload } = useAsync(async () => {
    const [c, i] = await Promise.all([
      supabase.from('categories').select('*').eq('cafe_id', cafe.id).order('sort'),
      supabase.from('items').select('*, item_variants(*), item_addons(*)').eq('cafe_id', cafe.id).order('sort'),
    ])
    return { cats: (c.data ?? []) as Category[], items: (i.data ?? []) as Item[] }
  }, [cafe.id])

  if (loading || !data) return <PageLoader />
  const items = data.items.filter((i) => (cat === 'all' || i.category_id === cat) && (!q || i.name.toLowerCase().includes(q.toLowerCase())))

  async function toggleAvail(it: Item) {
    const { error } = await supabase.from('items').update({ is_available: !it.is_available }).eq('id', it.id)
    if (error) toast.error(friendly(error)); else reload()
  }

  return (
    <div>
      <PageHeader title="Menu" subtitle={`${data.items.length} of ${limits.items} items on your plan`}
        actions={!kitchenOnly && <><Button variant="secondary" onClick={() => setCatEdit({ name: '', icon: '', sort: data.cats.length + 1, is_active: true })}><Plus className="h-4 w-4" />Category</Button><Button onClick={() => setEdit({ name: '', price: 0, is_veg: true, is_available: true, category_id: cat !== 'all' ? cat : data.cats[0]?.id, prep_minutes: 10, sort: data.items.length + 1 })}><Plus className="h-4 w-4" />Add item</Button></>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" /></div>
      </div>
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        <button onClick={() => setCat('all')} className={cx('shrink-0 rounded-full border px-4 py-2 text-sm font-semibold', cat === 'all' ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-200 bg-white dark:border-white/10 dark:bg-navy-900')}>All ({data.items.length})</button>
        {data.cats.map((c) => (
          <span key={c.id} className={cx('flex shrink-0 items-center rounded-full border text-sm font-semibold', cat === c.id ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-200 bg-white dark:border-white/10 dark:bg-navy-900', !c.is_active && 'opacity-50')}>
            <button onClick={() => setCat(c.id)} className="py-2 pl-4 pr-2">{c.icon} {c.name} ({data.items.filter((i) => i.category_id === c.id).length})</button>
            {!kitchenOnly && <button onClick={() => setCatEdit(c)} className="py-2 pr-3 opacity-70" aria-label="Edit category"><Pencil className="h-3.5 w-3.5" /></button>}
          </span>
        ))}
      </div>
      {items.length === 0 ? <Card><Empty icon={<UtensilsCrossed className="h-6 w-6" />} title="No items here yet" text="Add your first item with a price." /></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((it) => (
            <Card key={it.id} className={cx('flex gap-3 p-3', !it.is_available && 'opacity-60')}>
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/5">{it.image_url ? <img src={it.image_url} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-slate-300" />}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-1.5"><VegMark veg={it.is_veg} /><p className="line-clamp-1 font-semibold leading-tight">{it.name}</p></div>
                <p className="mt-0.5 text-sm font-bold text-navy-700 dark:text-navy-200">{inr(it.price)}{(it.item_variants?.length ?? 0) > 0 && <span className="font-normal muted"> · {it.item_variants!.length} sizes</span>}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {it.is_featured && <Badge color="amber">★ Bestseller</Badge>}
                  {it.track_stock && <Badge color={Number(it.stock_qty) <= Number(it.low_stock_at) ? 'red' : 'green'}>Stock {Number(it.stock_qty)}</Badge>}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Toggle checked={it.is_available} onChange={() => toggleAvail(it)} label={<span className="text-xs">{it.is_available ? 'Available' : 'Sold out'}</span>} />
                  <span className="flex-1" />
                  {limits.inventory && !kitchenOnly && <button onClick={() => setStockFor(it)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" title="Stock"><Package className="h-4 w-4" /></button>}
                  {!kitchenOnly && <button onClick={() => setEdit(it)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" title="Edit"><Pencil className="h-4 w-4" /></button>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <ItemModal item={edit} cats={data.cats} cafeId={cafe.id} gstOn={cafe.gst_registered && cafe.gst_scheme === 'regular'} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />
      <CategoryModal cat={catEdit} cafeId={cafe.id} onClose={() => setCatEdit(null)} onSaved={() => { setCatEdit(null); reload() }} />
      <StockModal item={stockFor} onClose={() => setStockFor(null)} onSaved={() => { setStockFor(null); reload() }} />
    </div>
  )
}

function ItemModal({ item, cats, cafeId, gstOn, onClose, onSaved }: { item: Partial<Item> | null; cats: Category[]; cafeId: string; gstOn: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [f, setF] = useState<Partial<Item>>({})
  const [variants, setVariants] = useState<Opt[]>([])
  const [addons, setAddons] = useState<Opt[]>([])
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [key, setKey] = useState<unknown>(null)
  if (item !== key) {
    setKey(item)
    if (item) {
      setF(item)
      setVariants((item.item_variants ?? []).sort((a, b) => a.sort - b.sort).map((v) => ({ id: v.id, name: v.name, price: String(v.price) })))
      setAddons((item.item_addons ?? []).sort((a, b) => a.sort - b.sort).map((v) => ({ id: v.id, name: v.name, price: String(v.price) })))
    }
  }
  if (!item) return null
  const set = (k: keyof Item, v: unknown) => setF((x) => ({ ...x, [k]: v }))

  async function upload(file: File) {
    if (file.size > 2 * 1024 * 1024) return toast.error('Image must be under 2 MB')
    setUploading(true)
    const path = `${cafeId}/${crypto.randomUUID()}.${file.name.split('.').pop() || 'jpg'}`
    const { error } = await supabase.storage.from('menu-images').upload(path, file, { upsert: true, contentType: file.type })
    setUploading(false)
    if (error) return toast.error(friendly(error))
    set('image_url', supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl)
  }

  async function save() {
    if (!f.name?.trim()) return toast.error('Enter item name')
    setBusy(true)
    try {
      const row = { cafe_id: cafeId, category_id: f.category_id || null, name: f.name.trim(), description: f.description || null, price: Number(f.price || 0), image_url: f.image_url || null,
        is_veg: f.is_veg ?? true, is_available: f.is_available ?? true, is_featured: f.is_featured ?? false, gst_rate: f.gst_rate === null || f.gst_rate === undefined || String(f.gst_rate) === '' ? null : Number(f.gst_rate),
        hsn_sac: f.hsn_sac || null, prep_minutes: Number(f.prep_minutes || 10), sort: Number(f.sort || 0), low_stock_at: Number(f.low_stock_at ?? 5) }
      let id = f.id
      if (id) { const { error } = await supabase.from('items').update(row).eq('id', id); if (error) throw error }
      else { const { data, error } = await supabase.from('items').insert(row).select('id').single(); if (error) throw error; id = data.id }
      // replace sizes & add-ons
      await supabase.from('item_variants').delete().eq('item_id', id!)
      await supabase.from('item_addons').delete().eq('item_id', id!)
      const vs = variants.filter((v) => v.name.trim()).map((v, i) => ({ item_id: id, cafe_id: cafeId, name: v.name.trim(), price: Number(v.price || 0), sort: i }))
      const as = addons.filter((v) => v.name.trim()).map((v, i) => ({ item_id: id, cafe_id: cafeId, name: v.name.trim(), price: Number(v.price || 0), sort: i }))
      if (vs.length) { const { error } = await supabase.from('item_variants').insert(vs); if (error) throw error }
      if (as.length) { const { error } = await supabase.from('item_addons').insert(as); if (error) throw error }
      toast.success('Saved'); onSaved()
    } catch (e) { toast.error(friendly(e)) } finally { setBusy(false) }
  }
  async function remove() {
    if (!f.id || !confirm(`Delete ${f.name}? Old bills are not affected.`)) return
    const { error } = await supabase.from('items').delete().eq('id', f.id)
    if (error) toast.error(friendly(error)); else { toast.success('Deleted'); onSaved() }
  }

  const optEditor = (label: string, list: Opt[], setList: (o: Opt[]) => void, hint: string) => (
    <div>
      <p className="label">{label}</p><p className="-mt-1 mb-2 text-xs muted">{hint}</p>
      {list.map((o, i) => (
        <div key={i} className="mb-2 flex gap-2">
          <Input value={o.name} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Name" />
          <Input type="number" inputMode="decimal" value={o.price} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} placeholder="₹" className="w-28" />
          <button onClick={() => setList(list.filter((_, j) => j !== i))} className="rounded-lg px-2 text-rose-500"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      <button onClick={() => setList([...list, { name: '', price: '' }])} className="text-sm font-semibold text-navy-600 dark:text-navy-300">+ Add</button>
    </div>
  )

  return (
    <Modal open onClose={onClose} title={f.id ? 'Edit item' : 'New item'} wide
      footer={<>{f.id && <Button variant="ghost" className="mr-auto text-rose-600" onClick={remove}><Trash2 className="h-4 w-4" />Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save item</Button></>}>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <Field label="Name *"><Input value={f.name ?? ''} onChange={(e) => set('name', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price ₹ *"><Input type="number" inputMode="decimal" value={f.price ?? ''} onChange={(e) => set('price', e.target.value)} /></Field>
            <Field label="Category"><Select value={f.category_id ?? ''} onChange={(e) => set('category_id', e.target.value)}><option value="">No category</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          </div>
          <Field label="Description"><Textarea value={f.description ?? ''} onChange={(e) => set('description', e.target.value)} placeholder="Shown on the customer menu" /></Field>
          <div className="flex items-center gap-3">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/5">{f.image_url ? <img src={f.image_url} className="h-full w-full object-cover" alt="" /> : <ImageIcon className="h-6 w-6 text-slate-300" />}</div>
            <label className="cursor-pointer text-sm font-semibold text-navy-600 dark:text-navy-300">{uploading ? 'Uploading…' : 'Upload photo'}<input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
            {f.image_url && <button className="text-sm text-rose-500" onClick={() => set('image_url', null)}>Remove</button>}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            <Toggle checked={f.is_veg ?? true} onChange={(v) => set('is_veg', v)} label="Veg" />
            <Toggle checked={f.is_available ?? true} onChange={(v) => set('is_available', v)} label="Available" />
            <Toggle checked={f.is_featured ?? false} onChange={(v) => set('is_featured', v)} label="Bestseller" />
          </div>
        </div>
        <div className="space-y-5">
          {optEditor('Sizes', variants, setVariants, 'e.g. Regular ₹160, Large ₹200. Size price replaces the item price.')}
          {optEditor('Add-ons', addons, setAddons, 'e.g. Extra shot +₹40, Oat milk +₹50')}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prep time (min)"><Input type="number" value={f.prep_minutes ?? 10} onChange={(e) => set('prep_minutes', e.target.value)} /></Field>
            <Field label="Sort order"><Input type="number" value={f.sort ?? 0} onChange={(e) => set('sort', e.target.value)} /></Field>
            {gstOn && <Field label="GST % (blank = cafe default)"><Input type="number" value={f.gst_rate ?? ''} onChange={(e) => set('gst_rate', e.target.value)} placeholder="5" /></Field>}
            {gstOn && <Field label="HSN / SAC"><Input value={f.hsn_sac ?? ''} onChange={(e) => set('hsn_sac', e.target.value)} placeholder="996331" /></Field>}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function CategoryModal({ cat, cafeId, onClose, onSaved }: { cat: Partial<Category> | null; cafeId: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [f, setF] = useState<Partial<Category>>({})
  const [key, setKey] = useState<unknown>(null)
  if (cat !== key) { setKey(cat); if (cat) setF(cat) }
  if (!cat) return null
  async function save() {
    const row = { cafe_id: cafeId, name: (f.name ?? '').trim(), icon: f.icon || null, sort: Number(f.sort || 0), is_active: f.is_active ?? true }
    if (!row.name) return toast.error('Enter a name')
    const { error } = f.id ? await supabase.from('categories').update(row).eq('id', f.id) : await supabase.from('categories').insert(row)
    if (error) toast.error(friendly(error)); else onSaved()
  }
  async function remove() {
    if (!f.id || !confirm('Delete this category? Items stay, without a category.')) return
    const { error } = await supabase.from('categories').delete().eq('id', f.id)
    if (error) toast.error(friendly(error)); else onSaved()
  }
  return (
    <Modal open onClose={onClose} title={f.id ? 'Edit category' : 'New category'} footer={<>{f.id && <Button variant="ghost" className="mr-auto text-rose-600" onClick={remove}>Delete</Button>}<Button onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-[80px_1fr] gap-3"><Field label="Emoji"><Input value={f.icon ?? ''} maxLength={4} onChange={(e) => setF({ ...f, icon: e.target.value })} placeholder="☕" className="text-center" /></Field><Field label="Name"><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Hot Coffee" /></Field></div>
        <Field label="Sort order"><Input type="number" value={f.sort ?? 0} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} /></Field>
        <Toggle checked={f.is_active ?? true} onChange={(v) => setF({ ...f, is_active: v })} label="Show on menu" />
      </div>
    </Modal>
  )
}

function StockModal({ item, onClose, onSaved }: { item: Item | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('purchase')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  if (!item) return null
  async function save() {
    const n = Number(qty)
    if (!n) return
    setBusy(true)
    try {
      await rpc('adjust_stock', { p_item: item!.id, p_change: reason === 'purchase' ? Math.abs(n) : reason === 'waste' ? -Math.abs(n) : n, p_reason: reason, p_note: note || null })
      toast.success('Stock updated'); setQty(''); setNote(''); onSaved()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  async function stopTracking() {
    const { error } = await supabase.from('items').update({ track_stock: false }).eq('id', item!.id)
    if (error) toast.error(friendly(error)); else onSaved()
  }
  return (
    <Modal open onClose={onClose} title={`Stock · ${item.name}`} footer={<>{item.track_stock && <Button variant="ghost" className="mr-auto" onClick={stopTracking}>Stop tracking</Button>}<Button loading={busy} onClick={save}>Update stock</Button></>}>
      <p className="mb-4 text-sm">Current stock: <b className="text-lg">{item.track_stock ? Number(item.stock_qty) : 'not tracked'}</b></p>
      <div className="space-y-3">
        <Field label="What happened?"><Select value={reason} onChange={(e) => setReason(e.target.value)}><option value="purchase">Received / made more (+)</option><option value="waste">Wasted / spoiled (−)</option><option value="adjust">Correction (+ or −)</option></Select></Field>
        <Field label="Quantity" hint="Stock goes down automatically when an order is accepted."><Input type="number" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
