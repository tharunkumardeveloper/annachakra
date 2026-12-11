import React from 'react'
import {
  Sprout, ShoppingBasket, Soup, Banknote, Snowflake, Factory, HeartHandshake, Recycle,
  Utensils, ChefHat, Trash2, CheckCircle2, Eye, AlertTriangle, OctagonAlert, HelpCircle,
} from 'lucide-react'

// One icon language for the whole product: line icons in tinted tiles, never emoji.
export const LENS_ICON = { crop: Sprout, produce: ShoppingBasket, food: Soup }
export const ROUTE_ICON = {
  sell_now: Banknote, store_cool: Snowflake, process: Factory, donate: HeartHandshake,
  compost: Recycle, eat: Utensils, repurpose: ChefHat, discard: Trash2,
}
export const STATUS_ICON = { good: CheckCircle2, watch: Eye, act: AlertTriangle, danger: OctagonAlert, none: HelpCircle }

export function Tile({ icon: Icon, color = 'var(--ac)', size = 34, iconSize, solid = false, className = '', style }) {
  if (!Icon) return null
  return (
    <span aria-hidden className={`tile ${className}`} style={{
      '--tc': color, width: size, height: size, borderRadius: Math.round(size * 0.3),
      background: solid ? color : `color-mix(in srgb, ${color} 14%, transparent)`,
      border: `1px solid color-mix(in srgb, ${color} ${solid ? 100 : 28}%, transparent)`,
      color: solid ? '#0b1510' : color, ...style,
    }}>
      <Icon size={iconSize || Math.round(size * 0.5)} strokeWidth={2.1} />
    </span>
  )
}
