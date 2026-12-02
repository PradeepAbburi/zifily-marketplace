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
} from 'lucide-react';
import { uploadMediaAsset } from '../firebase';
import {
  INITIAL_MARKETPLACE_FILTERS,
  LISTING_CONDITIONS,
  MARKETPLACE_CATEGORIES,
  SELLABLE_CATEGORIES,
  calcListingDistanceKm,
  formatPriceGBP,
  getCategoryMeta,
  getListingLocationLabel,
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
  return (
    <div
      className="marketplace-categories-bar"
      role="tablist"
      aria-label="Marketplace categories"
    >
      {MARKETPLACE_CATEGORIES.map((cat) => {
        const Icon = cat.icon;
        const isActive = activeCategory === cat.key;
        return (
          <button
            key={cat.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`marketplace-cat-chip ${isActive ? 'active' : ''}`}
            onClick={() => onSelectCategory(cat.key)}
            title={cat.label}
          >
            <span
              className="marketplace-cat-icon"
              style={!isActive ? { color: cat.accentColor } : undefined}
            >
              <Icon size={16} strokeWidth={2} />
            </span>
            <span className="marketplace-cat-label">{cat.label}</span>
          </button>
        );
      })}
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

export function PostAdModal({
  isOpen,
  editingListing = null,
  defaultCity = 'London',
  defaultLocationLabel = '',
  defaultLat = 51.5009,
  defaultLng = -0.1927,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  editingListing?: MarketplaceListing | null;
  defaultCity?: string;
  defaultLocationLabel?: string;
  defaultLat?: number;
  defaultLng?: number;
  onClose: () => void;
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
  const [category, setCategory] = useState<Exclude<MarketplaceCategoryKey, 'All'>>(
    editingListing?.category || 'electronics'
  );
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
  const [specValues, setSpecValues] = useState<string[]>(['', '', '']);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingListing) {
      setCategory(editingListing.category);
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
      setSpecValues(
        catMeta.specLabels.slice(0, 3).map((lbl, idx) => {
          const matched = editingListing.specs.find((s) => s.label === lbl) || editingListing.specs[idx];
          return matched?.value || '';
        })
      );
    } else {
      setCategory('electronics');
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
    setErrorMsg(null);
  }, [isOpen, editingListing, defaultCity, defaultLocationLabel]);

  if (!isOpen) return null;

  const activeCatMeta = getCategoryMeta(category);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - images.length);
    if (remainingSlots === 0) {
      setErrorMsg('You can add up to 6 photos per listing.');
      return;
    }
    setErrorMsg(null);
    setUploadingImage(true);
    try {
      const addedUrls: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const res = await uploadMediaAsset(file, 'listings');
        addedUrls.push(res.url);
      }
      setImages((prev) => [...prev, ...addedUrls].slice(0, 6));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process image.');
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
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg('Please enter a valid price in GBP (£).');
      return;
    }
    if (trimmedDesc.length < 10) {
      setErrorMsg('Please write a short description (at least 10 characters).');
      return;
    }

    const cleanSpecs = activeCatMeta.specLabels
      .slice(0, 3)
      .map((label, idx) => ({
        label,
        value: (specValues[idx] || '').trim(),
      }))
      .filter((s) => s.value.length > 0);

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
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not publish listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="marketplace-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={editingListing ? 'Edit Ad' : 'Post an Ad'}
      onClick={onClose}
    >
      <div className="marketplace-modal-sheet post-ad-modal" onClick={(e) => e.stopPropagation()}>
        <div className="marketplace-modal-header">
          <div>
            <p className="eyebrow">MARKETPLACE LISTING</p>
            <h2>{editingListing ? 'Edit your ad' : 'Sell an item or property'}</h2>
          </div>
          <button
            type="button"
            className="sheet-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form className="post-ad-form" onSubmit={(e) => void handleSubmit(e)}>
          {errorMsg && (
            <div className="auth-error-banner" role="alert">
              <AlertTriangle size={15} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Category Picker */}
          <div className="post-ad-section">
            <label className="post-ad-label">Category</label>
            <div className="post-ad-cat-grid">
              {SELLABLE_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    className={`post-ad-cat-btn ${active ? 'active' : ''}`}
                    onClick={() => setCategory(cat.key)}
                  >
                    <Icon
                      size={16}
                      style={{ color: active ? '#111111' : cat.accentColor }}
                    />
                    <span>{cat.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photos Upload */}
          <div className="post-ad-section">
            <div className="post-ad-label-row">
              <label className="post-ad-label">Photos ({images.length}/6)</label>
              <span className="post-ad-hint">Clear photos attract faster enquiries</span>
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
              onChange={(e) => void handleFilesSelected(e)}
            />
          </div>

          {/* Title & Price */}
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
            <label className="report-also-block-row" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={negotiable}
                onChange={(e) => setNegotiable(e.target.checked)}
              />
              <span>Open to reasonable offers (OBO)</span>
            </label>
          </div>

          {/* Condition */}
          <div className="post-ad-section">
            <label className="post-ad-label">Condition</label>
            <div className="post-ad-pill-row">
              {LISTING_CONDITIONS.map((cond) => (
                <button
                  key={cond}
                  type="button"
                  className={`sheet-chip ${condition === cond ? 'active' : ''}`}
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

          {/* Location & Delivery */}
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
                  className={`sheet-chip ${coverageMode === item.mode ? 'active' : ''}`}
                  onClick={() => setCoverageMode(item.mode)}
                >
                  <span>{item.label}</span>
                </button>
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

          <div className="post-ad-footer-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting || uploadingImage}
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Check size={16} />
              )}
              <span>{editingListing ? 'Save Ad Changes' : 'Publish Ad'}</span>
            </button>
          </div>
        </form>
      </div>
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

  const visibleListings =
    activeTab === 'active'
      ? myListings.filter((l) => l.status === 'active' || l.status === 'reserved')
      : myListings.filter((l) => l.status === 'sold');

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
      ) : visibleListings.length === 0 ? (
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
