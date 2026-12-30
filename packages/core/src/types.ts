/** A `category` master key (Admin → Master config). */
export type CategoryId = string;

export interface ProductVariant {
  /** Stable id, unique within a product (used in cart line keys). */
  id: string;
  /** Human label shown in the selector, e.g. "100g · Pack of 2". */
  label: string;
  price: number;
  mrp: number;
}

export interface Product {
  slug: string;
  name: string;
  category: CategoryId;
  tagline: string;
  shortDescription: string;
  description: string[];
  highlights: string[];
  ingredients?: string;
  howToUse?: string[];
  /** Default (lowest) price — kept in sync with the first variant when present. */
  price: number;
  mrp: number;
  rating: number;
  reviewCount: number;
  /** Units in stock. Omit/undefined = treated as in stock. 0 = sold out. */
  stock?: number;
  /** Primary image path under /public (used on cards & as gallery cover). */
  image: string;
  /** Additional gallery images (PDP). Includes the primary image first. */
  gallery?: string[];
  badges?: string[];
  /** Present when the product is sold in multiple sizes / packs. */
  variants?: ProductVariant[];
  featured?: boolean;
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  blurb: string;
  /** Tile image; empty = the first product's photo. */
  image?: string;
}
