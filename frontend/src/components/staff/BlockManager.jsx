import { Ban, Plus, Trash2 } from "lucide-react";
import { RESOURCES, TIME_SLOTS } from "../../mock";

const todayStr = () => new Date().toISOString().slice(0, 10);
const resourceLabel = (rid) => RESOURCES.find((r) => r.id === rid)?.label || rid;

export default function BlockManager({ block, setBlock, addBlock, blocks, removeBlock }) {
  return (
    <form onSubmit={addBlock} className="bg-white rounded-2xl border border-slate-100 shadow-card p-6">
      <div className="flex items-center gap-2 text-navy mb-4">
        <Ban className="h-5 w-5 text-bright" />
        <h4 className="font-heading font-semibold">Block a vehicle / service time</h4>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink lg:col-span-2">
          Resource
          <select className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" value={block.resource} onChange={(e) => setBlock((b) => ({ ...b, resource: e.target.value }))}>
            {RESOURCES.map((r) => (<option key={r.id} value={r.id}>{r.label}</option>))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Date
          <input type="date" min={todayStr()} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" value={block.date} onChange={(e) => setBlock((b) => ({ ...b, date: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Slot
          <select className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" value={block.slot} onChange={(e) => setBlock((b) => ({ ...b, slot: e.target.value }))}>
            {TIME_SLOTS.map((s) => (<option key={s}>{s}</option>))}
          </select>
        </label>
        <button type="submit" className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-4 py-2.5 rounded-lg transition-colors">
          <Plus className="h-4 w-4" /> Add Block
        </button>
      </div>
      <input className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" placeholder="Note: maintenance, private booking, driver unavailable..." value={block.note} onChange={(e) => setBlock((b) => ({ ...b, note: e.target.value }))} />

      {blocks.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {blocks.map((b) => (
            <span key={b.id} className="inline-flex items-center gap-2 bg-rose-50 text-rose-700 text-xs font-medium px-3 py-1.5 rounded-full">
              {resourceLabel(b.resource)} • {b.date} • {b.slot.split(" ")[0]}
              <button onClick={() => removeBlock(b.id)} className="hover:text-rose-900"><Trash2 className="h-3.5 w-3.5" /></button>
            </span>
          ))}
        </div>
      )}
    </form>
  );
}
