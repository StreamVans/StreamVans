import { Truck } from "lucide-react";
import { vehicleKey, vehicleImage, VEHICLE_LABEL } from "../../mock";

export default function VehiclePreview({ pkg, className = "" }) {
  const key = vehicleKey(pkg);
  const src = vehicleImage(pkg);
  if (!src) return null;
  return (
    <div data-testid="vehicle-preview" className={`rounded-xl overflow-hidden border border-slate-200 bg-white ${className}`}>
      <img src={src} alt={VEHICLE_LABEL[key]} className="w-full h-44 object-contain bg-slate-50" loading="lazy" />
      <div className="px-3.5 py-2.5 flex items-center gap-2">
        <Truck className="h-4 w-4 text-bright" />
        <span className="text-sm font-semibold text-navy">{VEHICLE_LABEL[key]}</span>
      </div>
    </div>
  );
}
