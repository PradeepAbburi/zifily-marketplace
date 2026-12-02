import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Bookmark,
  Check,
  CheckCircle2,
  Clock3,
  Edit3,
  Eye,
  Flag,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageCircle,
  MoreVertical,
  PackageCheck,
  Plus,
  RotateCw,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { uploadMediaAsset } from '../firebase';
import {
  BROWSE_CATEGORY_GROUP_MAP,
  BROWSE_MARKETPLACE_CATEGORIES,
  BROWSE_PRIMARY_CATEGORY_KEYS,
  INITIAL_MARKETPLACE_FILTERS,
  LISTING_CONDITIONS,
  MARKETPLACE_CATEGORIES,
  SELLABLE_CATEGORIES,
  calcListingDistanceKm,
  formatPriceGBP,
  getCategoryMeta,
  getListingLocationLabel,
  getSubcategoriesForCategory,
  type ListingCondition,
  type ListingCoverageMode,
  type ListingStatus,
  type MarketplaceCategoryKey,
  type MarketplaceFilterState,
  type MarketplaceListing,
  type MarketplacePriceRange,
  type MarketplaceSortBy,
} from '../types/marketplace';

export type MarketplaceReviewSummary = {
  id: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  date: string;
  ownerReply?: string;
};

export type SavedMarketAddress = {
  id: string;
  name: string;
  placeName: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  radiusKm: number;
};

export function MarketplaceCategoryBar({
  activeCategory,
  onSelectCategory,
}: {
  activeCategory: MarketplaceCategoryKey;
  onSelectCategory: (category: MarketplaceCategoryKey) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState<boolean>(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setIsMobile(el.clientWidth > 0 && el.clientWidth <= 600);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const items = BROWSE_MARKETPLACE_CATEGORIES;
  const rows = [items.slice(0, 5), items.slice(5)];

  const renderRow = (rowItems: typeof items, rowIndex: number) => (
    <div
      key={rowIndex}
      className="booking-toggle-bar marketplace-cat-toggle-row"
    >
      {rowItems.map((cat) => {
        const Icon = cat.icon;
        const isSelected = activeCategory === cat.key;
        return (
          <button
            key={cat.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            className={`booking-toggle-btn ${isSelected ? 'active' : ''}`}
            onClick={() =>
              onSelectCategory(isSelected && cat.key !== 'All' ? 'All' : cat.key)
            }
            title={cat.label}
            aria-label={cat.label}
          >
            <Icon
              size={isMobile ? (isSelected ? 16 : 19) : 22}
              className={isSelected ? 'text-[#111111]' : 'text-gray-400'}
            />
            {isSelected && (
              <span className="booking-toggle-label-active">
                <span className="hidden sm:inline">{cat.label}</span>
                <span className="sm:hidden">{cat.shortLabel}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      ref={containerRef}
      className="categories-two-rows marketplace-cat-toggle-rows"
      role="tablist"
      aria-label="Marketplace categories"
    >
      {rows.map((rowItems, idx) => renderRow(rowItems, idx))}
    </div>
  );
}

export function ListingCard({
  listing,
  activeAddress,
  isSaved = false,
  isOwner = false,
  onOpenListing,
  onToggleSave,
  onEnquire,
  onManageAd,
}: {
  listing: MarketplaceListing;
  activeAddress?: SavedMarketAddress | null;
  isSaved?: boolean;
  isOwner?: boolean;
  onOpenListing: (listing: MarketplaceListing) => void;
  onToggleSave: (listing: MarketplaceListing) => void;
  onEnquire: (listing: MarketplaceListing) => void;
  onManageAd?: (listing: MarketplaceListing) => void;
}) {
  const catMeta = getCategoryMeta(listing.category);
  const CatIcon = catMeta.icon;
  const coverImage = listing.images?.[0];
  const distKm =
    listing.coverageMode === 'radius' && activeAddress
      ? calcListingDistanceKm(listing, activeAddress.lat, activeAddress.lng)
      : null;
  const locationText =
    distKm !== null
      ? `${listing.city || listing.locationLabel} · ${distKm < 1 ? Math.max(0.2, distKm).toFixed(1) : distKm.toFixed(1)} km`
      : getListingLocationLabel(listing);

  return (
    <article
      className={`listing-card ${listing.status !== 'active' ? `status-${listing.status}` : ''}`}
      onClick={() => onOpenListing(listing)}
    >
      <div
        className="listing-card-media"
        style={!coverImage ? { background: catMeta.gradient } : undefined}
      >
        {coverImage ? (
          <img
            src={coverImage}
            alt={listing.title}
            loading="lazy"
            className="listing-card-img"
          />
        ) : (
          <div className="listing-card-placeholder">
            <CatIcon size={40} strokeWidth={1.5} style={{ color: catMeta.accentColor }} />
          </div>
        )}

        <div className="listing-card-media-top">
          <span className="listing-card-cat-pill">
            <CatIcon size={12} style={{ color: catMeta.accentColor }} />
            <span>{catMeta.shortLabel}</span>
          </span>

          <button
            type="button"
            className={`listing-save-btn ${isSaved ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(listing);
            }}
            aria-label={isSaved ? 'Remove from saved items' : 'Save item'}
            title={isSaved ? 'Saved' : 'Save item'}
          >
            <Bookmark size={15} fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        </div>

        {listing.status !== 'active' && (
          <div className={`listing-status-ribbon ${listing.status}`}>
            {listing.status === 'sold' ? 'SOLD' : 'RESERVED'}
          </div>
        )}

        {listing.images.length > 1 && (
          <span className="listing-photo-count tabular-nums">
            <ImageIcon size={11} />
            {listing.images.length}
          </span>
        )}
      </div>

      <div className="listing-card-body">
        <div className="listing-card-price-row">
          <strong className="listing-card-price tabular-nums">
            {formatPriceGBP(listing.priceGBP)}
          </strong>
          {listing.negotiable && listing.priceGBP > 0 && (
            <span className="listing-obo-tag">OBO</span>
          )}
          <span className="listing-condition-tag">{listing.condition}</span>
        </div>

        <h3 className="listing-card-title">{listing.title}</h3>

        <p className="listing-card-location">
          {listing.coverageMode === 'online' ? (
            <Globe size={12} />
          ) : (
            <MapPin size={12} />
          )}
          <span>{locationText}</span>
        </p>

        <div className="listing-card-footer">
          <div className="listing-seller-mini">
            <span className={`avatar avatar-${listing.sellerAvatarColor || 'ocean'} listing-seller-mini-avatar`}>
              {(listing.sellerName || 'Z').charAt(0).toUpperCase()}
            </span>
            <span className="listing-seller-mini-name">{listing.sellerName}</span>
            <ShieldCheck size={12} className="listing-verified-icon" />
          </div>

          {isOwner ? (
            <button
              type="button"
              className="listing-card-cta manage"
              onClick={(e) => {
                e.stopPropagation();
                if (onManageAd) {
                  onManageAd(listing);
                } else {
                  onOpenListing(listing);
                }
              }}
            >
              Manage Ad
            </button>
          ) : listing.status === 'sold' ? (
            <button
              type="button"
              className="listing-card-cta muted"
              onClick={(e) => {
                e.stopPropagation();
                onOpenListing(listing);
              }}
            >
              View
            </button>
          ) : (
            <button
              type="button"
              className="listing-card-cta"
              onClick={(e) => {
                e.stopPropagation();
                onEnquire(listing);
              }}
            >
              <MessageCircle size={13} />
              <span>Enquire</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

const POST_AD_BROWSE_CATEGORIES = BROWSE_MARKETPLACE_CATEGORIES.filter(
  (c): c is (typeof BROWSE_MARKETPLACE_CATEGORIES)[number] & {
    key: Exclude<MarketplaceCategoryKey, 'All'>;
  } => c.key !== 'All'
);

const POST_AD_GROUPED_SUBKEYS = new Set<MarketplaceCategoryKey>(
  Object.values(BROWSE_CATEGORY_GROUP_MAP).flat()
);

const POST_AD_OTHER_SPECIALTIES = SELLABLE_CATEGORIES.filter(
  (c) =>
    !BROWSE_PRIMARY_CATEGORY_KEYS.includes(c.key) &&
    !POST_AD_GROUPED_SUBKEYS.has(c.key)
);

function mapCategoryToPostAdGroup(
  cat: Exclude<MarketplaceCategoryKey, 'All'>
): Exclude<MarketplaceCategoryKey, 'All'> {
  if (cat === 'electronics' || cat === 'gaming') return 'electronics';
  if (cat === 'automobiles' || cat === 'bikes') return 'automobiles';
  if (cat === 'furniture' || cat === 'appliances') return 'furniture';
  if (cat === 'jobs' || cat === 'services') return 'services';
  if (BROWSE_PRIMARY_CATEGORY_KEYS.includes(cat)) return cat;
  return 'other';
}

type CropAspectPreset = {
  id: '4:3' | '1:1' | '16:9' | '3:4';
  label: string;
  ratio: number;
};

const CROP_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: '4:3', label: '4:3 Card', ratio: 4 / 3 },
  { id: '1:1', label: '1:1 Square', ratio: 1 },
  { id: '16:9', label: '16:9 Wide', ratio: 16 / 9 },
  { id: '3:4', label: '3:4 Tall', ratio: 3 / 4 },
];

function getCropFrameDimensions(ratio: number, isMobile: boolean) {
  const maxW = isMobile ? 280 : 340;
  const maxH = isMobile ? 230 : 270;
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  return {
    frameW: Math.round(w),
    frameH: Math.round(h),
  };
}

function ImageCropModal({
  file,
  queueIndex,
  queueTotal,
  busy,
  isMobile,
  onCancel,
  onConfirm,
}: {
  file: File | null;
  queueIndex: number;
  queueTotal: number;
  busy: boolean;
  isMobile: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => Promise<void> | void;
}) {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>(CROP_ASPECT_PRESETS[0]);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [imgElement, setImgElement] = useState<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  useEffect(() => {
    if (!file) {
      setImageUrl('');
      setNaturalSize({ w: 0, h: 0 });
      setImgElement(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setAspectPreset(CROP_ASPECT_PRESETS[0]);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file || !imageUrl) return null;

  const { frameW, frameH } = getCropFrameDimensions(aspectPreset.ratio, isMobile);
  const isRotatedOdd = rotation % 180 !== 0;
  const rotW = isRotatedOdd ? naturalSize.h : naturalSize.w;
  const rotH = isRotatedOdd ? naturalSize.w : naturalSize.h;
  const baseScale =
    rotW > 0 && rotH > 0 ? Math.max(frameW / rotW, frameH / rotH) : 1;
  const effectiveScale = baseScale * zoom;

  const clampOffset = (nextX: number, nextY: number, scaleVal: number) => {
    if (rotW <= 0 || rotH <= 0) return { x: 0, y: 0 };
    const maxX = Math.max(0, (rotW * scaleVal - frameW) / 2);
    const maxY = Math.max(0, (rotH * scaleVal - frameH) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nextX)),
      y: Math.min(maxY, Math.max(-maxY, nextY)),
    };
  };

  const clampedOffset = clampOffset(offset.x, offset.y, effectiveScale);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: clampedOffset.x,
      originY: clampedOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy, effectiveScale));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleConfirmCrop = async () => {
    if (!imgElement || naturalSize.w <= 0 || naturalSize.h <= 0 || busy) return;
    const maxOutEdge = 1080;
    const outW =
      aspectPreset.ratio >= 1
        ? Math.min(maxOutEdge, Math.round(frameW * 3))
        : Math.round(Math.min(maxOutEdge, Math.round(frameH * 3)) * aspectPreset.ratio);
    const outH = Math.max(1, Math.round(outW / aspectPreset.ratio));
    const outputFactor = outW / frameW;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, outW, outH);
    ctx.save();
    ctx.translate(
      outW / 2 + clampedOffset.x * outputFactor,
      outH / 2 + clampedOffset.y * outputFactor
    );
    ctx.rotate((rotation * Math.PI) / 180);
    const drawScale = effectiveScale * outputFactor;
    ctx.drawImage(
      imgElement,
      (-naturalSize.w * drawScale) / 2,
      (-naturalSize.h * drawScale) / 2,
      naturalSize.w * drawScale,
      naturalSize.h * drawScale
    );
    ctx.restore();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88);
    });
    if (!blob) return;
    const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'photo';
    const croppedFile = new File([blob], `${cleanName}_cropped.jpg`, {
      type: 'image/jpeg',
    });
    await onConfirm(croppedFile);
  };

  return (
    <div
      className="marketplace-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crop listing photo"
    >
      <div
        className="marketplace-modal-sheet crop-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="crop-modal-header">
          <div>
            <h3>
              Crop Photo{' '}
              {queueTotal > 1 ? (
                <span className="crop-modal-counter tabular-nums">
                  ({queueIndex + 1} of {queueTotal})
                </span>
              ) : null}
            </h3>
            <p className="crop-modal-sub">Drag to reposition, zoom or rotate before adding.</p>
          </div>
          <button
            type="button"
            className="sheet-close-btn"
            onClick={onCancel}
            disabled={busy}
            aria-label="Skip photo"
          >
            <X size={18} />
          </button>
        </div>

        <div className="crop-stage-outer">
          <div
            className="crop-frame"
            style={{ width: frameW, height: frameH }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <img
              src={imageUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setImgElement(el);
                setNaturalSize({
                  w: el.naturalWidth || 800,
                  h: el.naturalHeight || 600,
                });
                setOffset({ x: 0, y: 0 });
              }}
              style={{
                width: naturalSize.w || undefined,
                height: naturalSize.h || undefined,
                maxWidth: 'none',
                maxHeight: 'none',
                transform: `translate(-50%, -50%) translate(${clampedOffset.x}px, ${clampedOffset.y}px) rotate(${rotation}deg) scale(${effectiveScale})`,
              }}
            />
            <div className="crop-grid-overlay" aria-hidden="true" />
          </div>
        </div>

        <div className="crop-controls">
          <div className="crop-aspect-row">
            {CROP_ASPECT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`booking-toggle-btn post-ad-pill-btn ${
                  aspectPreset.id === preset.id ? 'active' : ''
                }`}
                onClick={() => {
                  setAspectPreset(preset);
                  setOffset({ x: 0, y: 0 });
                }}
              >
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          <div className="crop-slider-row">
            <ZoomIn size={15} className="text-gray-400" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => {
                const nextZoom = Number(e.target.value);
                setZoom(nextZoom);
                setOffset((prev) => clampOffset(prev.x, prev.y, baseScale * nextZoom));
              }}
              aria-label="Zoom image"
            />
            <span className="crop-zoom-val tabular-nums">{zoom.toFixed(1)}×</span>
            <button
              type="button"
              className="secondary-button crop-rotate-btn"
              onClick={() => {
                setRotation((prev) => (prev + 90) % 360);
                setOffset({ x: 0, y: 0 });
              }}
              title="Rotate 90°"
            >
              <RotateCw size={14} />
              <span>Rotate</span>
            </button>
          </div>
        </div>

        <div className="crop-modal-footer">
          <button
            type="button"
            className="secondary-button"
            onClick={onCancel}
            disabled={busy}
          >
            {queueTotal > 1 ? 'Skip Photo' : 'Cancel'}
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => void handleConfirmCrop()}
            disabled={busy || naturalSize.w <= 0}
          >
            {busy ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Check size={15} />
            )}
            <span>{busy ? 'Adding...' : 'Crop & Add'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PostAdPage({
  editingListing = null,
  defaultCity = 'London',
  defaultLocationLabel = '',
  defaultLat = 51.5009,
  defaultLng = -0.1927,
  onBack,
  onSave,
}: {
  editingListing?: MarketplaceListing | null;
  defaultCity?: string;
  defaultLocationLabel?: string;
  defaultLat?: number;
  defaultLng?: number;
  onBack: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    description: string;
    category: Exclude<MarketplaceCategoryKey, 'All'>;
    condition: ListingCondition;
    priceGBP: number;
    negotiable: boolean;
    images: string[];
    specs: { label: string; value: string }[];
    locationLabel: string;
    city: string;
    lat?: number;
    lng?: number;
    coverageMode: ListingCoverageMode;
    radiusKm: number;
  }) => Promise<void> | void;
}) {
  const initialCategory: Exclude<MarketplaceCategoryKey, 'All'> =
    editingListing?.category || 'electronics';
  const [category, setCategory] = useState<Exclude<MarketplaceCategoryKey, 'All'>>(
    initialCategory
  );
  const [subcategory, setSubcategory] = useState<string>(() => {
    const savedSub = editingListing?.specs?.find((s) => s.label === 'Subcategory')?.value;
    if (savedSub) return savedSub;
    return getSubcategoriesForCategory(initialCategory)[0] || '';
  });
  const [title, setTitle] = useState(editingListing?.title || '');
  const [condition, setCondition] = useState<ListingCondition>(
    editingListing?.condition || 'Like New'
  );
  const [priceInput, setPriceInput] = useState(
    editingListing ? String(editingListing.priceGBP) : ''
  );
  const [negotiable, setNegotiable] = useState(editingListing?.negotiable ?? true);
  const [locationLabel, setLocationLabel] = useState(
    editingListing?.locationLabel || defaultLocationLabel || defaultCity || 'London'
  );
  const [city, setCity] = useState(editingListing?.city || defaultCity || 'London');
  const [coverageMode, setCoverageMode] = useState<ListingCoverageMode>(
    editingListing?.coverageMode || 'radius'
  );
  const [radiusKm, setRadiusKm] = useState<number>(editingListing?.radiusKm || 25);
  const [description, setDescription] = useState(editingListing?.description || '');
  const [images, setImages] = useState<string[]>(editingListing?.images || []);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [cropTotalCount, setCropTotalCount] = useState<number>(0);
  const [specValues, setSpecValues] = useState<string[]>(['', '', '']);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const catContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = catContainerRef.current;
    if (!el) return;
    const update = () => setIsMobile(el.clientWidth > 0 && el.clientWidth <= 600);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (editingListing) {
      setCategory(editingListing.category);
      const savedSub = editingListing.specs?.find((s) => s.label === 'Subcategory')?.value;
      const availableSubs = getSubcategoriesForCategory(editingListing.category);
      setSubcategory(savedSub || availableSubs[0] || '');
      setTitle(editingListing.title);
      setCondition(editingListing.condition);
      setPriceInput(String(editingListing.priceGBP));
      setNegotiable(editingListing.negotiable);
      setLocationLabel(editingListing.locationLabel);
      setCity(editingListing.city);
      setCoverageMode(editingListing.coverageMode);
      setRadiusKm(editingListing.radiusKm || 25);
      setDescription(editingListing.description);
      setImages(editingListing.images || []);
      const catMeta = getCategoryMeta(editingListing.category);
      const nonSubSpecs = (editingListing.specs || []).filter(
        (s) => s.label !== 'Subcategory'
      );
      setSpecValues(
        catMeta.specLabels.slice(0, 3).map((lbl, idx) => {
          const matched =
            nonSubSpecs.find((s) => s.label === lbl) || nonSubSpecs[idx];
          return matched?.value || '';
        })
      );
    } else {
      setCategory('electronics');
      setSubcategory(getSubcategoriesForCategory('electronics')[0] || '');
      setTitle('');
      setCondition('Like New');
      setPriceInput('');
      setNegotiable(true);
      setLocationLabel(defaultLocationLabel || defaultCity || 'London');
      setCity(defaultCity || 'London');
      setCoverageMode('radius');
      setRadiusKm(25);
      setDescription('');
      setImages([]);
      setSpecValues(['', '', '']);
    }
    setCropQueue([]);
    setCropTotalCount(0);
    setErrorMsg(null);
  }, [editingListing, defaultCity, defaultLocationLabel]);

  const subcategoriesForActive = getSubcategoriesForCategory(category);

  const selectCategory = (nextCat: Exclude<MarketplaceCategoryKey, 'All'>) => {
    setCategory(nextCat);
    const subs = getSubcategoriesForCategory(nextCat);
    setSubcategory((prev) => (prev && subs.includes(prev) ? prev : subs[0] || ''));
  };

  const activeCatMeta = getCategoryMeta(category);
  const ActiveCatIcon = activeCatMeta.icon;
  const activeBrowseGroupKey = mapCategoryToPostAdGroup(category);
  const activeBrowseGroupIndex = POST_AD_BROWSE_CATEGORIES.findIndex(
    (c) => c.key === activeBrowseGroupKey
  );
  const activeBrowseGroupMeta =
    POST_AD_BROWSE_CATEGORIES[activeBrowseGroupIndex] || POST_AD_BROWSE_CATEGORIES[0];

  // Keep 5 categories in first row and remaining in second row
  const catRows = [
    POST_AD_BROWSE_CATEGORIES.slice(0, 5),
    POST_AD_BROWSE_CATEGORIES.slice(5),
  ];

  const groupedSubKeys = BROWSE_CATEGORY_GROUP_MAP[activeBrowseGroupKey];

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - images.length);
    if (remainingSlots === 0) {
      setErrorMsg('You can add up to 6 photos per listing.');
      return;
    }
    setErrorMsg(null);
    const queued = files.slice(0, remainingSlots);
    setCropQueue(queued);
    setCropTotalCount(queued.length);
  };

  const advanceCropQueue = () => {
    setCropQueue((prev) => {
      const next = prev.slice(1);
      if (next.length === 0) setCropTotalCount(0);
      return next;
    });
  };

  const handleCroppedConfirm = async (croppedFile: File) => {
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const res = await uploadMediaAsset(croppedFile, 'listings');
      setImages((prev) => [...prev, res.url].slice(0, 6));
      advanceCropQueue();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process cropped photo.');
      advanceCropQueue();
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedLoc = locationLabel.trim() || city.trim() || 'London';
    const trimmedCity = city.trim() || trimmedLoc;
    const parsedPrice = priceInput.trim() === '' ? 0 : Number(priceInput);

    if (trimmedTitle.length < 3) {
      setErrorMsg('Please add a clear listing title (at least 3 characters).');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg('Please enter a valid price in GBP (£).');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (trimmedDesc.length < 10) {
      setErrorMsg('Please write a short description (at least 10 characters).');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const detailSpecs = activeCatMeta.specLabels
      .slice(0, 3)
      .map((label, idx) => ({
        label,
        value: (specValues[idx] || '').trim(),
      }))
      .filter((s) => s.value.length > 0);

    const cleanSpecs = [
      ...(subcategory.trim()
        ? [{ label: 'Subcategory', value: subcategory.trim() }]
        : []),
      ...detailSpecs,
    ].slice(0, 10);

    setSubmitting(true);
    try {
      await onSave({
        id: editingListing?.id,
        title: trimmedTitle.slice(0, 120),
        description: trimmedDesc.slice(0, 2000),
        category,
        condition,
        priceGBP: Math.round(parsedPrice * 100) / 100,
        negotiable,
        images,
        specs: cleanSpecs,
        locationLabel: trimmedLoc.slice(0, 120),
        city: trimmedCity.slice(0, 80),
        lat: editingListing?.lat ?? defaultLat,
        lng: editingListing?.lng ?? defaultLng,
        coverageMode,
        radiusKm,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not publish listing.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page simple-page post-ad-page">
      {/* Fixed Top Bar with Back */}
      <header className="post-ad-fixed-topbar">
        <div className="post-ad-fixed-inner">
          <button
            type="button"
            className="header-nav-back-btn"
            onClick={onBack}
            aria-label="Back"
          >
            <ArrowLeft size={18} />
            <span className="header-back-text">Back</span>
          </button>

          <div className="listing-detail-top-actions">
            <span className="listing-detail-cat-badge">
              <ActiveCatIcon size={14} style={{ color: activeCatMeta.accentColor }} />
              <span>
                {activeCatMeta.shortLabel}
                {subcategory ? ` · ${subcategory}` : ''}
              </span>
            </span>
          </div>
        </div>
      </header>

      {/* Explore-style Hero Header */}
      <section className="hero-copy marketplace-hero-copy post-ad-hero-copy">
        <p className="eyebrow">
          <span className="eyebrow-dot" /> {editingListing ? 'EDIT LISTING' : 'POST FREE AD'}
        </p>
        <h1>
          {editingListing ? (
            <>
              Update your
              <br />
              <em>listing</em>.
            </>
          ) : (
            <>
              Sell <em>anything</em>
              <br />
              in seconds.
            </>
          )}
        </h1>
        <p className="hero-subtitle">
          {editingListing
            ? 'Refine your photos, pricing, specs, or pickup & delivery coverage.'
            : 'Pick a category & subcategory, crop your photos and publish — buyers enquire directly in Messages.'}
        </p>
      </section>

      <form
        id="post-ad-form"
        className="post-ad-form"
        onSubmit={(e) => void handleSubmit(e)}
      >
        {errorMsg && (
          <div className="auth-error-banner" role="alert">
            <AlertTriangle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Category Picker — Explore 2-row 5-column toggle bar + Subcategories */}
        <section className="post-ad-card">
          <div className="section-heading categories-heading" style={{ marginTop: 0 }}>
            <div>
              <h2>Category</h2>
            </div>
            <span className="text-xs text-gray-400 font-medium">
              {activeBrowseGroupMeta.label}
            </span>
          </div>

          <div
            ref={catContainerRef}
            className="categories-two-rows marketplace-cat-toggle-rows"
            role="radiogroup"
            aria-label="Listing categories"
          >
            {catRows.map((rowItems, rowIndex) => (
              <div
                key={rowIndex}
                className="booking-toggle-bar marketplace-cat-toggle-row"
              >
                {rowItems.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = activeBrowseGroupKey === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={`booking-toggle-btn ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        if (cat.key === 'electronics') {
                          selectCategory(category === 'gaming' ? 'gaming' : 'electronics');
                        } else if (cat.key === 'automobiles') {
                          selectCategory(category === 'bikes' ? 'bikes' : 'automobiles');
                        } else if (cat.key === 'furniture') {
                          selectCategory(category === 'appliances' ? 'appliances' : 'furniture');
                        } else if (cat.key === 'services') {
                          selectCategory(category === 'jobs' ? 'jobs' : 'services');
                        } else if (cat.key === 'other') {
                          const isOtherGroup = POST_AD_OTHER_SPECIALTIES.some(
                            (s) => s.key === category
                          );
                          selectCategory(isOtherGroup ? category : 'other');
                        } else {
                          selectCategory(cat.key);
                        }
                      }}
                      title={cat.label}
                      aria-label={cat.label}
                    >
                      <Icon
                        size={isMobile ? (isSelected ? 16 : 19) : 22}
                        className={isSelected ? 'text-[#111111]' : 'text-gray-400'}
                      />
                      {isSelected && (
                        <span className="booking-toggle-label-active">
                          <span className="hidden sm:inline">{cat.label}</span>
                          <span className="sm:hidden">{cat.shortLabel}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {groupedSubKeys && groupedSubKeys.length > 1 && (
            <div className="post-ad-subcat-block">
              <span className="post-ad-label">Category Type</span>
              <div className="post-ad-pill-row">
                {groupedSubKeys.map((subKey) => {
                  const meta = getCategoryMeta(subKey);
                  const SubIcon = meta.icon;
                  const active = category === subKey;
                  return (
                    <button
                      key={subKey}
                      type="button"
                      className={`booking-toggle-btn post-ad-pill-btn ${active ? 'active' : ''}`}
                      onClick={() =>
                        selectCategory(meta.key as Exclude<MarketplaceCategoryKey, 'All'>)
                      }
                    >
                      <SubIcon size={15} />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeBrowseGroupKey === 'other' && (
            <div className="post-ad-subcat-block">
              <span className="post-ad-label">Specialty Category</span>
              <div className="post-ad-pill-row">
                {POST_AD_OTHER_SPECIALTIES.map((subMeta) => {
                  const SubIcon = subMeta.icon;
                  const active = category === subMeta.key;
                  return (
                    <button
                      key={subMeta.key}
                      type="button"
                      className={`booking-toggle-btn post-ad-pill-btn ${active ? 'active' : ''}`}
                      onClick={() => selectCategory(subMeta.key)}
                    >
                      <SubIcon size={15} />
                      <span>{subMeta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subcategories for EVERY category */}
          {subcategoriesForActive.length > 0 && (
            <div className="post-ad-subcat-block">
              <div className="post-ad-label-row">
                <span className="post-ad-label">
                  Subcategory ({activeCatMeta.shortLabel})
                </span>
                <span className="post-ad-hint">{subcategory || 'Choose one'}</span>
              </div>
              <div className="post-ad-pill-row">
                {subcategoriesForActive.map((subLabel) => {
                  const active = subcategory === subLabel;
                  return (
                    <button
                      key={subLabel}
                      type="button"
                      className={`booking-toggle-btn post-ad-pill-btn ${active ? 'active' : ''}`}
                      onClick={() => setSubcategory(subLabel)}
                    >
                      <span>{subLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Photos Upload with Crop */}
        <section className="post-ad-card">
          <div className="post-ad-label-row">
            <label className="post-ad-label">Photos ({images.length}/6)</label>
            <span className="post-ad-hint">Crop each photo before adding</span>
          </div>
          <div className="post-ad-photos-grid">
            {images.map((url, idx) => (
              <div key={`${idx}-${url.slice(0, 24)}`} className="post-ad-photo-tile">
                <img src={url} alt={`Listing photo ${idx + 1}`} />
                {idx === 0 && <span className="post-ad-cover-tag">Cover</span>}
                <button
                  type="button"
                  className="post-ad-photo-remove"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove photo ${idx + 1}`}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
            {images.length < 6 && (
              <button
                type="button"
                className="post-ad-photo-add"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingImage}
              >
                {uploadingImage ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <Upload size={20} />
                )}
                <span>{uploadingImage ? 'Adding...' : 'Add photo'}</span>
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={handleFilesSelected}
          />
        </section>

        {/* Title, Price, Condition, Specs & Description */}
        <section className="post-ad-card">
          <div className="post-ad-two-col">
            <label className="post-ad-field">
              <span>Listing Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder={`e.g. ${activeCatMeta.tagline.split(',')[0]}`}
                required
              />
            </label>

            <label className="post-ad-field">
              <span>Price (£ GBP)</span>
              <div className="post-ad-price-input-wrap">
                <span className="post-ad-currency">£</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  placeholder="0 for Free"
                  className="tabular-nums"
                />
              </div>
            </label>
          </div>

          <div className="post-ad-inline-toggle">
            <button
              type="button"
              className={`booking-toggle-btn post-ad-pill-btn ${negotiable ? 'active' : ''}`}
              onClick={() => setNegotiable((prev) => !prev)}
              aria-pressed={negotiable}
            >
              <Check size={14} />
              <span>Open to reasonable offers (OBO)</span>
            </button>
          </div>

          {/* Condition */}
          <div className="post-ad-section">
            <label className="post-ad-label">Condition</label>
            <div className="post-ad-pill-row">
              {LISTING_CONDITIONS.map((cond) => (
                <button
                  key={cond}
                  type="button"
                  className={`booking-toggle-btn post-ad-pill-btn ${
                    condition === cond ? 'active' : ''
                  }`}
                  onClick={() => setCondition(cond)}
                >
                  <span>{cond}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Category-Specific Specs */}
          <div className="post-ad-section">
            <div className="post-ad-label-row">
              <label className="post-ad-label">Key Details ({activeCatMeta.shortLabel})</label>
              <span className="post-ad-hint">Optional</span>
            </div>
            <div className="post-ad-specs-grid">
              {activeCatMeta.specLabels.slice(0, 3).map((specLabel, idx) => (
                <label key={specLabel} className="post-ad-field">
                  <span>{specLabel}</span>
                  <input
                    type="text"
                    value={specValues[idx] || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSpecValues((prev) => {
                        const next = [...prev];
                        next[idx] = val;
                        return next;
                      });
                    }}
                    maxLength={60}
                    placeholder={specLabel}
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Description */}
          <label className="post-ad-field">
            <span>Description</span>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              placeholder="Describe the condition, dimensions, history, pickup or shipping details..."
              required
            />
          </label>
        </section>

        {/* Location & Delivery */}
        <section className="post-ad-card">
          <div className="post-ad-two-col">
            <label className="post-ad-field">
              <span>Area / Location</span>
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                maxLength={120}
                placeholder="e.g. Camden Town, Manchester"
                required
              />
            </label>

            <label className="post-ad-field">
              <span>City / Town</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
                placeholder="e.g. London"
              />
            </label>
          </div>

          <div className="post-ad-section">
            <label className="post-ad-label">Pickup &amp; Delivery Coverage</label>
            <div className="post-ad-pill-row">
              {(
                [
                  { mode: 'radius', label: 'Local Pickup / Radius' },
                  { mode: 'country', label: 'UK-wide Delivery' },
                  { mode: 'online', label: 'Online / Ship Anywhere' },
                ] as const
              ).map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  className={`booking-toggle-btn post-ad-pill-btn ${
                    coverageMode === item.mode ? 'active' : ''
                  }`}
                  onClick={() => setCoverageMode(item.mode)}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {coverageMode === 'radius' && (
            <div className="post-ad-section">
              <label className="post-ad-label">Local Radius</label>
              <div className="post-ad-pill-row">
                {[10, 25, 50, 100].map((km) => (
                  <button
                    key={km}
                    type="button"
                    className={`booking-toggle-btn post-ad-pill-btn ${
                      radiusKm === km ? 'active' : ''
                    }`}
                    onClick={() => setRadiusKm(km)}
                  >
                    <span className="tabular-nums">{km} km</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </form>

      {/* Fixed Bottom Action Bar with Cancel & Publish Ad */}
      <footer className="post-ad-fixed-footer">
        <div className="post-ad-fixed-inner post-ad-fixed-footer-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={onBack}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="post-ad-form"
            className="primary-button"
            disabled={submitting || uploadingImage || cropQueue.length > 0}
          >
            {submitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Check size={16} />
            )}
            <span>{editingListing ? 'Save Ad Changes' : 'Publish Ad'}</span>
          </button>
        </div>
      </footer>

      <ImageCropModal
        file={cropQueue[0] || null}
        queueIndex={Math.max(0, cropTotalCount - cropQueue.length)}
        queueTotal={cropTotalCount}
        busy={uploadingImage}
        isMobile={isMobile}
        onCancel={advanceCropQueue}
        onConfirm={handleCroppedConfirm}
      />
    </div>
  );
}

const ENQUIRY_QUICK_CHIPS = [
  'Hi, is this still available?',
  'Would you accept an offer?',
  'Can I arrange a viewing / pickup?',
  'Do you offer delivery or shipping?',
];

export function EnquiryModal({
  listing,
  onClose,
  onSubmitEnquiry,
}: {
  listing: MarketplaceListing | null;
  onClose: () => void;
  onSubmitEnquiry: (
    listing: MarketplaceListing,
    payload: { message: string; offerPriceGBP?: number }
  ) => Promise<void> | void;
}) {
  const [message, setMessage] = useState(ENQUIRY_QUICK_CHIPS[0]);
  const [offerInput, setOfferInput] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (listing) {
      setMessage(ENQUIRY_QUICK_CHIPS[0]);
      setOfferInput('');
    }
  }, [listing]);

  if (!listing) return null;

  const catMeta = getCategoryMeta(listing.category);
  const CatIcon = catMeta.icon;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = message.trim() || ENQUIRY_QUICK_CHIPS[0];
    const parsedOffer =
      offerInput.trim() !== '' && Number(offerInput) > 0
        ? Math.round(Number(offerInput) * 100) / 100
        : undefined;
    setSending(true);
    try {
      await onSubmitEnquiry(listing, {
        message: cleanMsg,
        offerPriceGBP: parsedOffer,
      });
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="marketplace-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Enquire about ${listing.title}`}
      onClick={onClose}
    >
      <div className="marketplace-modal-sheet enquiry-modal" onClick={(e) => e.stopPropagation()}>
        <div className="marketplace-modal-header">
          <div>
            <p className="eyebrow">MESSAGE ENQUIRY</p>
            <h2>Enquire with {listing.sellerName}</h2>
          </div>
          <button
            type="button"
            className="sheet-close-btn"
            onClick={onClose}
            aria-label="Close enquiry"
          >
            <X size={18} />
          </button>
        </div>

        <div className="enquiry-listing-preview">
          <div
            className="enquiry-listing-thumb"
            style={!listing.images?.[0] ? { background: catMeta.gradient } : undefined}
          >
            {listing.images?.[0] ? (
              <img src={listing.images[0]} alt={listing.title} />
            ) : (
              <CatIcon size={22} style={{ color: catMeta.accentColor }} />
            )}
          </div>
          <div className="enquiry-listing-meta">
            <strong>{listing.title}</strong>
            <div className="enquiry-listing-sub">
              <span className="tabular-nums">{formatPriceGBP(listing.priceGBP)}</span>
              {listing.negotiable && listing.priceGBP > 0 && (
                <span className="listing-obo-tag">OBO</span>
              )}
              <span>· {listing.locationLabel || listing.city}</span>
            </div>
          </div>
        </div>

        <form className="enquiry-form" onSubmit={(e) => void handleSubmit(e)}>
          <div>
            <span className="post-ad-label">Quick replies</span>
            <div className="enquiry-quick-chips">
              {ENQUIRY_QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className={`sheet-chip ${message === chip ? 'active' : ''}`}
                  onClick={() => setMessage(chip)}
                >
                  <span>{chip}</span>
                </button>
              ))}
            </div>
          </div>

          {listing.priceGBP > 0 && (
            <label className="post-ad-field">
              <span>Optional Offer (£ GBP)</span>
              <div className="post-ad-price-input-wrap">
                <span className="post-ad-currency">£</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={offerInput}
                  onChange={(e) => setOfferInput(e.target.value)}
                  placeholder={`Listed at ${formatPriceGBP(listing.priceGBP)}`}
                  className="tabular-nums"
                />
              </div>
            </label>
          )}

          <label className="post-ad-field">
            <span>Your message</span>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={800}
              placeholder="Ask about availability, viewing, or delivery..."
              required
            />
          </label>

          <div className="post-ad-footer-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={sending}>
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
              <span>Send Enquiry</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ListingDetailPage({
  listing,
  isOwner = false,
  isSaved = false,
  isBlocked = false,
  activeAddress,
  sellerReviews = [],
  hasUserReviewedSeller = false,
  onBack,
  onToggleSave,
  onOpenEnquiry,
  onMessageSeller,
  onEditListing,
  onUpdateStatus,
  onDeleteListing,
  onPreviewImage,
  onShareListing,
  onWriteSellerReview,
  onToggleBlockSeller,
  onReportSeller,
}: {
  listing: MarketplaceListing;
  isOwner?: boolean;
  isSaved?: boolean;
  isBlocked?: boolean;
  activeAddress?: SavedMarketAddress | null;
  sellerReviews?: MarketplaceReviewSummary[];
  hasUserReviewedSeller?: boolean;
  onBack: () => void;
  onToggleSave: (listing: MarketplaceListing) => void;
  onOpenEnquiry: (listing: MarketplaceListing) => void;
  onMessageSeller: (listing: MarketplaceListing) => void;
  onEditListing: (listing: MarketplaceListing) => void;
  onUpdateStatus: (listing: MarketplaceListing, status: ListingStatus) => Promise<void> | void;
  onDeleteListing: (listing: MarketplaceListing) => Promise<void> | void;
  onPreviewImage?: (url: string, caption?: string) => void;
  onShareListing?: (listing: MarketplaceListing) => void;
  onWriteSellerReview?: (listing: MarketplaceListing) => void;
  onToggleBlockSeller?: (listing: MarketplaceListing) => void;
  onReportSeller?: (listing: MarketplaceListing) => void;
}) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyStatus, setBusyStatus] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActivePhotoIndex(0);
    setConfirmDelete(false);
    setMenuOpen(false);
  }, [listing.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const catMeta = getCategoryMeta(listing.category);
  const CatIcon = catMeta.icon;
  const photos = listing.images || [];
  const currentPhoto = photos[activePhotoIndex] || photos[0] || '';
  const distKm =
    listing.coverageMode === 'radius' && activeAddress
      ? calcListingDistanceKm(listing, activeAddress.lat, activeAddress.lng)
      : null;

  const avgRating =
    sellerReviews.length > 0
      ? (
          sellerReviews.reduce((acc, r) => acc + (r.rating || 5), 0) / sellerReviews.length
        ).toFixed(1)
      : '5.0';

  const handleStatusChange = async (nextStatus: ListingStatus) => {
    setBusyStatus(true);
    try {
      await onUpdateStatus(listing, nextStatus);
    } finally {
      setBusyStatus(false);
    }
  };

  return (
    <div className="page simple-page listing-detail-page">
      {/* Top Bar */}
      <div className="listing-detail-topbar">
        <button
          type="button"
          className="header-nav-back-btn"
          onClick={onBack}
          aria-label="Back to marketplace"
        >
          <ArrowLeft size={18} />
          <span className="header-back-text">Back</span>
        </button>

        <div className="listing-detail-top-actions" ref={menuRef}>
          {onShareListing && (
            <button
              type="button"
              className="banner-circle-btn"
              onClick={() => onShareListing(listing)}
              aria-label="Share listing"
              title="Share listing"
            >
              <Share2 size={17} />
            </button>
          )}
          <button
            type="button"
            className={`banner-circle-btn ${isSaved ? 'active' : ''}`}
            onClick={() => onToggleSave(listing)}
            aria-label={isSaved ? 'Remove from saved' : 'Save listing'}
            title={isSaved ? 'Saved' : 'Save listing'}
          >
            <Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />
          </button>

          {!isOwner && (onToggleBlockSeller || onReportSeller) && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="banner-circle-btn"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Listing options"
              >
                <MoreVertical size={17} />
              </button>
              {menuOpen && (
                <div className="chat-menu-dropdown" role="menu">
                  {onToggleBlockSeller && (
                    <button
                      type="button"
                      className="chat-menu-item"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleBlockSeller(listing);
                      }}
                    >
                      <span className={`menu-row-icon ${isBlocked ? 'tone-green' : 'tone-amber'}`}>
                        <Ban size={14} />
                      </span>
                      <span>{isBlocked ? 'Unblock Seller' : 'Block Seller'}</span>
                    </button>
                  )}
                  {onReportSeller && (
                    <button
                      type="button"
                      className="chat-menu-item danger"
                      onClick={() => {
                        setMenuOpen(false);
                        onReportSeller(listing);
                      }}
                    >
                      <span className="menu-row-icon tone-red">
                        <Flag size={14} />
                      </span>
                      <span>Report Listing / Seller</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Gallery + Summary */}
      <div className="listing-detail-grid">
        <div className="listing-detail-gallery-col">
          <div
            className="listing-detail-hero-media"
            style={!currentPhoto ? { background: catMeta.gradient } : undefined}
            onClick={() => {
              if (currentPhoto && onPreviewImage) {
                onPreviewImage(currentPhoto, listing.title);
              }
            }}
          >
            {currentPhoto ? (
              <img src={currentPhoto} alt={listing.title} />
            ) : (
              <div className="listing-card-placeholder">
                <CatIcon size={64} strokeWidth={1.35} style={{ color: catMeta.accentColor }} />
                <span>{catMeta.label}</span>
              </div>
            )}

            {listing.status !== 'active' && (
              <div className={`listing-status-ribbon large ${listing.status}`}>
                {listing.status === 'sold' ? 'SOLD' : 'RESERVED'}
              </div>
            )}
          </div>

          {photos.length > 1 && (
            <div className="listing-detail-thumbs">
              {photos.map((url, idx) => (
                <button
                  key={`${idx}-${url.slice(0, 16)}`}
                  type="button"
                  className={`listing-detail-thumb-btn ${idx === activePhotoIndex ? 'active' : ''}`}
                  onClick={() => setActivePhotoIndex(idx)}
                >
                  <img src={url} alt={`Thumbnail ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="listing-detail-info-col">
          {listing.status !== 'active' && (
            <div className={`listing-status-banner ${listing.status}`}>
              <PackageCheck size={16} />
              <span>
                {listing.status === 'sold'
                  ? 'This listing has been marked as Sold.'
                  : 'This listing is currently Reserved.'}
              </span>
            </div>
          )}

          <div className="listing-detail-badges">
            <span className="listing-detail-cat-badge">
              <CatIcon size={14} style={{ color: catMeta.accentColor }} />
              <span>{catMeta.label}</span>
            </span>
            <span className="listing-detail-pill">{listing.condition}</span>
            {listing.createdAtLabel && (
              <span className="listing-detail-pill muted">
                <Clock3 size={12} /> {listing.createdAtLabel}
              </span>
            )}
          </div>

          <div className="listing-detail-price-wrap">
            <strong className="listing-detail-price tabular-nums">
              {formatPriceGBP(listing.priceGBP)}
            </strong>
            {listing.negotiable && listing.priceGBP > 0 && (
              <span className="listing-obo-tag">Open to offers (OBO)</span>
            )}
          </div>

          <h1 className="listing-detail-title">{listing.title}</h1>

          <div className="listing-detail-location-row">
            {listing.coverageMode === 'online' ? (
              <Globe size={15} className="text-[#5b9bd5]" />
            ) : (
              <MapPin size={15} className="text-[#5b9bd5]" />
            )}
            <span>
              {getListingLocationLabel(listing)}
              {distKm !== null ? ` · ${distKm < 1 ? Math.max(0.2, distKm).toFixed(1) : distKm.toFixed(1)} km away` : ''}
            </span>
          </div>

          {/* Specs Grid */}
          {listing.specs && listing.specs.length > 0 && (
            <div className="listing-specs-card">
              <h3>Item Specifications</h3>
              <div className="listing-specs-grid">
                {listing.specs.map((spec) => (
                  <div key={`${spec.label}-${spec.value}`} className="listing-spec-item">
                    <span>{spec.label}</span>
                    <strong>{spec.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="listing-description-card">
            <h3>Description</h3>
            <p>{listing.description}</p>
          </div>

          {/* Seller Trust & Reviews Card */}
          <div className="listing-seller-card">
            <div className="listing-seller-card-top">
              <div className="listing-seller-identity">
                <span className={`avatar avatar-${listing.sellerAvatarColor || 'ocean'}`}>
                  {(listing.sellerName || 'Z').charAt(0).toUpperCase()}
                </span>
                <div>
                  <div className="listing-seller-name-row">
                    <strong>{listing.sellerName}</strong>
                    <span className="detail-verified-badge" title="Verified Zifily Member">
                      <Check size={10} strokeWidth={3.5} className="text-white" />
                    </span>
                  </div>
                  <span className="listing-seller-sub">
                    {listing.city || 'UK'} ·{' '}
                    <Star size={12} fill="#ffffff" stroke="#ffffff" style={{ display: 'inline', verticalAlign: '-1px' }} />{' '}
                    <span className="tabular-nums">
                      {avgRating} ({sellerReviews.length})
                    </span>
                  </span>
                </div>
              </div>

              {!isOwner && (
                <div className="listing-seller-quick-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => onMessageSeller(listing)}
                  >
                    <MessageCircle size={14} /> Chat
                  </button>
                  {onWriteSellerReview && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => onWriteSellerReview(listing)}
                    >
                      <Star size={14} /> {hasUserReviewedSeller ? 'Your Review' : 'Review Seller'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {sellerReviews.length > 0 && (
              <div className="listing-seller-reviews-preview">
                {sellerReviews.slice(0, 2).map((rev) => (
                  <div key={rev.id} className="listing-seller-review-item">
                    <div className="listing-seller-review-head">
                      <strong>{rev.authorName}</strong>
                      <span className="tabular-nums">
                        <Star size={12} fill="#ffffff" stroke="#ffffff" /> {rev.rating.toFixed(1)} · {rev.date}
                      </span>
                    </div>
                    <p>{rev.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Footer Action Bar */}
      <div className="listing-detail-sticky-footer">
        {isOwner ? (
          confirmDelete ? (
            <div className="listing-owner-confirm-delete">
              <span>Delete this ad permanently?</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="pro-logout-btn"
                  disabled={busyStatus}
                  onClick={() => {
                    setBusyStatus(true);
                    void Promise.resolve(onDeleteListing(listing)).finally(() => setBusyStatus(false));
                  }}
                >
                  <Trash2 size={15} /> Delete Ad
                </button>
              </div>
            </div>
          ) : (
            <div className="listing-footer-actions owner">
              <button
                type="button"
                className="secondary-button"
                onClick={() => onEditListing(listing)}
              >
                <Edit3 size={15} /> Edit Ad
              </button>
              {listing.status !== 'reserved' && listing.status !== 'sold' && (
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busyStatus}
                  onClick={() => void handleStatusChange('reserved')}
                >
                  Mark Reserved
                </button>
              )}
              {listing.status === 'reserved' && (
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busyStatus}
                  onClick={() => void handleStatusChange('active')}
                >
                  Mark Active
                </button>
              )}
              {listing.status !== 'sold' ? (
                <button
                  type="button"
                  className="primary-button"
                  disabled={busyStatus}
                  onClick={() => void handleStatusChange('sold')}
                >
                  <CheckCircle2 size={15} /> Mark Sold
                </button>
              ) : (
                <button
                  type="button"
                  className="primary-button"
                  disabled={busyStatus}
                  onClick={() => void handleStatusChange('active')}
                >
                  Relist Active
                </button>
              )}
              <button
                type="button"
                className="addr-action-btn danger"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete listing"
                title="Delete listing"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )
        ) : (
          <div className="listing-footer-actions buyer">
            <button
              type="button"
              className="secondary-button"
              onClick={() => onMessageSeller(listing)}
              disabled={isBlocked}
            >
              <MessageCircle size={16} />
              <span>Chat</span>
            </button>
            <button
              type="button"
              className="primary-button listing-enquire-primary-btn"
              onClick={() => onOpenEnquiry(listing)}
              disabled={isBlocked || listing.status === 'sold'}
            >
              <Send size={15} />
              <span>
                {isBlocked
                  ? 'Seller Blocked'
                  : listing.status === 'sold'
                  ? 'Item Sold'
                  : 'Enquire via Message'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function MyAdsPage({
  myListings,
  activeTab,
  isAuthenticated = false,
  onOpenAuth,
  onPostAd,
  onOpenListing,
  onEditListing,
  onUpdateStatus,
  onDeleteListing,
  onExplore,
}: {
  myListings: MarketplaceListing[];
  activeTab: 'active' | 'past';
  isAuthenticated?: boolean;
  onOpenAuth: () => void;
  onPostAd: () => void;
  onOpenListing: (listing: MarketplaceListing) => void;
  onEditListing: (listing: MarketplaceListing) => void;
  onUpdateStatus: (listing: MarketplaceListing, status: ListingStatus) => Promise<void> | void;
  onDeleteListing: (listing: MarketplaceListing) => Promise<void> | void;
  onExplore: () => void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<MarketplaceCategoryKey>('All');

  const tabListings =
    activeTab === 'active'
      ? myListings.filter((l) => l.status === 'active' || l.status === 'reserved')
      : myListings.filter((l) => l.status === 'sold');

  const visibleListings = tabListings.filter((listing) => {
    if (selectedCategory === 'All') return true;
    if (selectedCategory === 'other') {
      const coveredKeys = new Set<MarketplaceCategoryKey>(
        BROWSE_PRIMARY_CATEGORY_KEYS.flatMap(
          (k) => BROWSE_CATEGORY_GROUP_MAP[k] || [k]
        )
      );
      return !coveredKeys.has(listing.category);
    }
    const groupedKeys = BROWSE_CATEGORY_GROUP_MAP[selectedCategory];
    if (groupedKeys) {
      return groupedKeys.includes(listing.category);
    }
    return listing.category === selectedCategory;
  });

  const selectedCategoryMeta =
    BROWSE_MARKETPLACE_CATEGORIES.find((c) => c.key === selectedCategory) ||
    getCategoryMeta(selectedCategory);

  return (
    <div className="page simple-page my-ads-page">
      <div className="my-ads-header-row">
        <div>
          <p className="eyebrow">SELLER HUB</p>
          <h1>{activeTab === 'active' ? 'Active Ads' : 'Past Ads'}</h1>
          <p className="page-subtitle">
            {activeTab === 'active'
              ? 'Manage your live & reserved marketplace listings and buyer enquiries.'
              : 'Items and properties you have marked as sold.'}
          </p>
        </div>

        <button
          type="button"
          className="primary-button my-ads-post-btn"
          onClick={isAuthenticated ? onPostAd : onOpenAuth}
        >
          <Plus size={16} />
          <span>Post Ad</span>
        </button>
      </div>

      {isAuthenticated && (
        <div className="my-ads-category-toggle-wrap">
          <div className="section-heading categories-heading" style={{ marginTop: 0 }}>
            <div>
              <h2>Filter by Category</h2>
            </div>
            <span className="text-xs text-gray-400 font-medium tabular-nums">
              {selectedCategory === 'All'
                ? `${visibleListings.length} ${visibleListings.length === 1 ? 'ad' : 'ads'}`
                : `${selectedCategoryMeta.label} · ${visibleListings.length}`}
            </span>
          </div>
          <MarketplaceCategoryBar
            activeCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </div>
      )}

      {!isAuthenticated ? (
        <div className="empty-action" style={{ marginTop: 20 }}>
          <div className="empty-icon">
            <Tag size={22} />
          </div>
          <h3>Sign in to post and manage your ads</h3>
          <p>Create listings across Properties, Electronics, Cars, Furniture, and more—buyers enquire directly in Messages.</p>
          <button type="button" className="primary-button" onClick={onOpenAuth}>
            Sign in / Join Zifily
          </button>
        </div>
      ) : tabListings.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 20 }}>
          <div className="empty-icon">
            {activeTab === 'active' ? <Tag size={22} /> : <PackageCheck size={22} />}
          </div>
          <h3>{activeTab === 'active' ? 'No active ads yet' : 'No past sold ads yet'}</h3>
          <p>
            {activeTab === 'active'
              ? 'Post an item, vehicle, or property in seconds and receive direct enquiries via Zifily Messages.'
              : 'When you mark an active ad as Sold, it moves here for your records.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {activeTab === 'active' ? (
              <button type="button" className="primary-button" onClick={onPostAd}>
                <Plus size={16} /> Post your first ad
              </button>
            ) : (
              <button type="button" className="secondary-button" onClick={onExplore}>
                Browse Marketplace <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      ) : visibleListings.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 20 }}>
          <div className="empty-icon">
            <Tag size={22} />
          </div>
          <h3>No {activeTab === 'active' ? 'active' : 'past'} ads in {selectedCategoryMeta.label}</h3>
          <p>Switch back to All categories or post a new ad in {selectedCategoryMeta.label}.</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setSelectedCategory('All')}
            >
              Show All Categories
            </button>
            {activeTab === 'active' && (
              <button type="button" className="primary-button" onClick={onPostAd}>
                <Plus size={16} /> Post Ad
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="my-ads-list">
          {visibleListings.map((listing) => {
            const catMeta = getCategoryMeta(listing.category);
            const CatIcon = catMeta.icon;
            const isDeleting = confirmDeleteId === listing.id;
            return (
              <article key={listing.id} className="my-ad-card">
                <div
                  className="my-ad-main"
                  onClick={() => onOpenListing(listing)}
                >
                  <div
                    className="my-ad-thumb"
                    style={!listing.images?.[0] ? { background: catMeta.gradient } : undefined}
                  >
                    {listing.images?.[0] ? (
                      <img src={listing.images[0]} alt={listing.title} />
                    ) : (
                      <CatIcon size={24} style={{ color: catMeta.accentColor }} />
                    )}
                  </div>

                  <div className="my-ad-meta">
                    <div className="my-ad-top-badges">
                      <span className={`my-ad-status-pill ${listing.status}`}>
                        {listing.status === 'active'
                          ? 'Active'
                          : listing.status === 'reserved'
                          ? 'Reserved'
                          : 'Sold'}
                      </span>
                      <span className="my-ad-cat-text">
                        {catMeta.shortLabel} · {listing.condition}
                      </span>
                    </div>
                    <h3 className="my-ad-title">{listing.title}</h3>
                    <div className="my-ad-price-loc">
                      <strong className="tabular-nums">{formatPriceGBP(listing.priceGBP)}</strong>
                      {listing.negotiable && listing.priceGBP > 0 && (
                        <span className="listing-obo-tag">OBO</span>
                      )}
                      <span>· {getListingLocationLabel(listing)}</span>
                    </div>
                  </div>
                </div>

                {isDeleting ? (
                  <div className="my-ad-confirm-row">
                    <span>Delete this ad permanently?</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="pro-logout-btn"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDeleteListing(listing);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="my-ad-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => onOpenListing(listing)}
                    >
                      <Eye size={14} /> View
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => onEditListing(listing)}
                    >
                      <Edit3 size={14} /> Edit
                    </button>
                    {listing.status === 'active' && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void onUpdateStatus(listing, 'reserved')}
                      >
                        Reserve
                      </button>
                    )}
                    {listing.status === 'reserved' && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void onUpdateStatus(listing, 'active')}
                      >
                        Set Active
                      </button>
                    )}
                    {listing.status !== 'sold' ? (
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => void onUpdateStatus(listing, 'sold')}
                      >
                        <CheckCircle2 size={14} /> Mark Sold
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => void onUpdateStatus(listing, 'active')}
                      >
                        Relist Active
                      </button>
                    )}
                    <button
                      type="button"
                      className="addr-action-btn danger"
                      onClick={() => setConfirmDeleteId(listing.id)}
                      aria-label={`Delete ${listing.title}`}
                      title="Delete ad"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MarketplaceFilterSlideUpPopup({
  isOpen,
  onClose,
  filters,
  setFilters,
  totalResults,
}: {
  isOpen: boolean;
  onClose: () => void;
  filters: MarketplaceFilterState;
  setFilters: React.Dispatch<React.SetStateAction<MarketplaceFilterState>>;
  totalResults: number;
}) {
  if (!isOpen) return null;

  const resetFilters = () => {
    setFilters(INITIAL_MARKETPLACE_FILTERS);
  };

  return (
    <div className="filter-popup-backdrop" onClick={onClose}>
      <div className="filter-slideup-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle-bar" />
        <div className="sheet-header">
          <h3>
            <SlidersHorizontal size={17} />
            <span>Filter Marketplace</span>
          </h3>
          <div className="sheet-header-actions">
            <button type="button" className="sheet-reset-btn" onClick={resetFilters}>
              Reset all
            </button>
            <button type="button" className="sheet-close-btn" onClick={onClose} aria-label="Close filters">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="sheet-body">
          <div className="sheet-section">
            <span className="sheet-section-title">Category</span>
            <div className="sheet-chips-row">
              {MARKETPLACE_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    className={`sheet-chip ${filters.category === cat.key ? 'active' : ''}`}
                    onClick={() => setFilters((prev) => ({ ...prev, category: cat.key }))}
                  >
                    <Icon size={14} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sheet-section">
            <span className="sheet-section-title">Condition</span>
            <div className="sheet-chips-row">
              {(['All', ...LISTING_CONDITIONS] as const).map((cond) => (
                <button
                  key={cond}
                  type="button"
                  className={`sheet-chip ${filters.condition === cond ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, condition: cond }))}
                >
                  <Sparkles size={13} />
                  <span>{cond === 'All' ? 'Any condition' : cond}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="sheet-section">
            <span className="sheet-section-title">Price Range (£)</span>
            <div className="sheet-chips-row">
              {(
                [
                  { label: 'All prices', val: 'all' },
                  { label: 'Under £50', val: 'under-50' },
                  { label: '£50 – £500', val: '50-500' },
                  { label: '£500 – £5,000', val: '500-5000' },
                  { label: '£5,000+', val: '5000-plus' },
                ] as { label: string; val: MarketplacePriceRange }[]
              ).map((item) => (
                <button
                  key={item.val}
                  type="button"
                  className={`sheet-chip ${filters.priceRange === item.val ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, priceRange: item.val }))}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="sheet-section">
            <span className="sheet-section-title">Sort By</span>
            <div className="sheet-chips-row">
              {(
                [
                  { label: 'Newest First', val: 'newest' },
                  { label: 'Price: Low to High', val: 'price-asc' },
                  { label: 'Price: High to Low', val: 'price-desc' },
                ] as { label: string; val: MarketplaceSortBy }[]
              ).map((item) => (
                <button
                  key={item.val}
                  type="button"
                  className={`sheet-chip ${filters.sortBy === item.val ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, sortBy: item.val }))}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <button type="button" className="sheet-reset-btn" onClick={resetFilters}>
            Clear all
          </button>
          <button type="button" className="sheet-apply-btn" onClick={onClose}>
            <span>Show {totalResults} {totalResults === 1 ? 'Listing' : 'Listings'}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
