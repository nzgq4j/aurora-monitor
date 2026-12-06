import type { ComponentType } from 'react';
import { INTERACTIVE } from './interactive';
import { CHARTS } from './charts';

/**
 * Visualizations that are React components (interactive tools and data charts), by id ("v6-1" for V6.1 in
 * the series plan). Static diagrams don't need an entry: they are content/learn/viz/{id}.svg (inlined) or
 * public/learn/viz/{id}.webp|png (images). See components/learn/Figure.tsx.
 */
export const VIZ: Record<string, ComponentType> = { ...INTERACTIVE, ...CHARTS };
