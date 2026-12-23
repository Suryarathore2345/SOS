import { BedDouble, Bus, Camera, Coffee, Fuel, Gift, Music, Plane, ShoppingBag, Tag, Ticket, Utensils, type LucideIcon } from 'lucide-react';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, coffee: Coffee, bed: BedDouble, bus: Bus, ticket: Ticket, bag: ShoppingBag,
  tag: Tag, fuel: Fuel, camera: Camera, gift: Gift, plane: Plane, music: Music,
};
export const CATEGORY_COLORS = ['#C0763A', '#8A5A44', '#4B8F91', '#30475E', '#47745E', '#7B6BA8', '#B3402F', '#6B7C8C'];

export function CategoryIcon({ name, color, size = 20 }: { name: string; color: string; size?: number }) {
  const Icon = CATEGORY_ICONS[name] ?? Tag;
  return (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}26`, color }}>
      <Icon size={size} aria-hidden />
    </span>
  );
}
