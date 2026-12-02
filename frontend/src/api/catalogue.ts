/** Stock photos used by the interface itself (sign-in, 404, product gallery). */
const IMG = { poultry: 26625882, poultry2: 2253583, warehouse: 29519165, farm1: 35069664 } as const;
export const photo = (key: keyof typeof IMG, w = 1600) => `https://images.pexels.com/photos/${IMG[key]}/pexels-photo-${IMG[key]}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;

/** Defaults for a new product. */
export const SHELF_LIFE = '90 days from manufacture';
export const STORAGE = 'Cool, dry place on pallets, away from sunlight';
