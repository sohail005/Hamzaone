"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { isProductOutOfStock, type Product } from "@/data/products";
import { ProductImage } from "./ProductImage";
import { AvailabilityChip, StatusChip } from "./StatusChip";
import { PriceDisplay } from "./PriceDisplay";
import { useWishlist } from "@/store/wishlist";
import { cx } from "@/lib/format";

export function ProductCard({ product }: { product: Product }) {
  const wished = useWishlist((state) => state.slugs.includes(product.slug));
  const toggle = useWishlist((state) => state.toggle);
  const isOOS = isProductOutOfStock(product);

  return (
    <div className="group relative flex flex-col gap-3">
      <Link href={`/products/${product.slug}`} className="relative block">
        <ProductImage imageKey={product.imageKeys?.[0]} shape={product.shape} color={product.colors[0].hex} className="aspect-square rounded-card" />
        {product.comingSoon ? (
          <StatusChip tone="accent" className="absolute left-3 top-3">Coming soon</StatusChip>
        ) : (
          <AvailabilityChip status={isOOS ? "out-of-stock" : product.availability} className="absolute left-3 top-3" />
        )}
        <button
          type="button"
          aria-label={wished ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          aria-pressed={wished}
          onClick={(e) => {
            e.preventDefault();
            toggle(product.slug);
          }}
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface"
        >
          <Heart className={cx("h-[18px] w-[18px]", wished ? "fill-accent text-accent" : "text-text")} />
        </button>
      </Link>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/products/${product.slug}`} className="text-[17px] font-semibold leading-tight text-text hover:text-accent-text">
            {product.name}
          </Link>
          <div className="text-sm text-text-muted">{product.material} · {product.colors.length} colours</div>
        </div>
        <PriceDisplay amount={product.price} />
      </div>
      {product.comingSoon ? (
        <Link
          href={`/products/${product.slug}`}
          className="flex h-11 items-center justify-center rounded-full border border-text text-sm font-semibold text-text transition-colors hover:bg-dark hover:text-white"
        >
          Notify me
        </Link>
      ) : isOOS ? (
        <Link
          href={`/products/${product.slug}`}
          className="flex h-11 items-center justify-center rounded-full border border-text text-sm font-semibold text-text transition-colors hover:bg-dark hover:text-white"
        >
          Notify me when back
        </Link>
      ) : (
        <Link
          href={`/products/${product.slug}`}
          className="flex h-11 items-center justify-center rounded-full border border-text text-sm font-semibold text-text transition-colors hover:bg-dark hover:text-white"
        >
          Choose options
        </Link>
      )}
    </div>
  );
}
