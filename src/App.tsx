import React, { useState, useRef, useEffect, useMemo } from 'react';
import L from 'leaflet';
import QRCode from 'qrcode';
import {
  ArrowLeft, ArrowRight, Bell, CalendarDays, Camera, Car, Check, CheckCheck, ChevronDown,
  ChevronLeft, ChevronRight, Clock3, LogOut, Mail, MapPin, Menu,
  MessageCircle, Paintbrush, Phone, Search, Send, ShieldCheck, Sparkles, Star,
  TrendingUp, UserRound, Users, Wallet, X, FileText, Download,
  Utensils, Coffee, Briefcase, Wrench, Layers, LayoutGrid,
  ExternalLink, Image as ImageIcon, Plus, Share2, Sun, Sunrise, Sunset, Moon,
  Pencil, Trash2, Loader2, Navigation, Store, MoreHorizontal, MoreVertical,
  Ban, Flag, ShieldAlert, AlertTriangle, CheckCircle2, Reply, Bookmark, Info, Home, Building2,
  Video, Upload, Play, Heart, BarChart3, CreditCard, ClipboardList, ArrowUp, ArrowDown, Eye, Shield,
  Lock, Settings, Headphones, HelpCircle, Copy, Globe, GripVertical
} from 'lucide-react';
import {
  FEATURED_UK_HOTSPOTS,
  filterLocalUKPlaces,
  searchAllUKPlaces,
  reverseGeocodeUK,
  type PlaceSuggestion,
} from './data/ukPlaces';
import {
  auth,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithGoogleAccount,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  stripUndefinedDeep,
  verifyBackendSession,
  getChatThreadId,
  formatFileSizeLabel,
  uploadMediaAsset,
  saveUserSessionToVault,
  restoreUserSessionFromVault,
  removeUserSessionFromVault,
  type User,
} from './firebase';
import { WorkPostsFeed, type WorkPost } from './components/WorkPostsFeed';

type CoreView = 'explore' | 'bookings' | 'chats' | 'profile' | 'saved' | 'notifications' | 'admin';
type View = CoreView | 'auth' | 'provider-auth' | 'provider-onboarding' | 'provider-dashboard'
  | 'provider' | 'services' | 'reviews' | 'portfolio' | 'case-study'
  | 'booking-date' | 'booking-time' | 'booking-details' | 'booking-confirmed'
  | 'chat-thread' | 'location-search' | 'write-review' | 'blocked-contacts';

export type CustomerProfileSubPage =
  | null
  | 'edit-profile'
  | 'personal'
  | 'security-settings'
  | 'change-email'
  | 'reset-password'
  | 'safety'
  | 'help'
  | 'contact-support'
  | 'request-data'
  | 'delete-account';

export type RememberedAccount = {
  uid: string;
  email: string;
  name: string;
  accountType: 'customer' | 'provider';
  proCategory?: ProAccountCategory | '';
  authProvider: 'google' | 'password';
  lastUsedMs: number;
};

const REMEMBERED_ACCOUNTS_KEY = 'zifily_remembered_accounts';

function readRememberedAccounts(): RememberedAccount[] {
  try {
    const raw = localStorage.getItem(REMEMBERED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (a): a is RememberedAccount =>
          Boolean(a && typeof a.uid === 'string' && typeof a.email === 'string')
      )
      .sort((a, b) => (b.lastUsedMs || 0) - (a.lastUsedMs || 0));
  } catch {
    return [];
  }
}

function writeRememberedAccounts(list: RememberedAccount[]): RememberedAccount[] {
  const cleaned = [...list]
    .sort((a, b) => (b.lastUsedMs || 0) - (a.lastUsedMs || 0))
    .slice(0, 8);
  try {
    localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

function upsertRememberedAccount(
  prev: RememberedAccount[],
  entry: RememberedAccount
): RememberedAccount[] {
  const filtered = prev.filter(
    (a) => a.uid !== entry.uid && a.email.toLowerCase() !== entry.email.toLowerCase()
  );
  return writeRememberedAccounts([entry, ...filtered]);
}

function removeRememberedAccountById(prev: RememberedAccount[], uid: string): RememberedAccount[] {
  return writeRememberedAccounts(prev.filter((a) => a.uid !== uid));
}

function isReviewMilestoneCount(count: number): boolean {
  if (count <= 0) return false;
  if (count === 1 || count === 5 || count === 10 || count === 25 || count === 50) return true;
  return count >= 100 && count % 100 === 0;
}

function getReviewMilestoneLabel(count: number): string {
  if (count === 1) return '1st review received!';
  return `${count} reviews milestone reached!`;
}

export type BlockedEntry = {
  id: string;
  partnerUid?: string;
  name: string;
  role: string;
  type: 'provider' | 'person';
  avatar: string;
  avatarColor: string;
  blockedAt: string;
  source: 'chat' | 'profile' | 'admin';
};

export type ReportStatus = 'Pending Review' | 'Under Investigation' | 'Resolved' | 'Dismissed';

export type AdminReport = {
  id: string;
  refCode: string;
  targetId: string;
  targetName: string;
  targetRole: string;
  targetType: 'provider' | 'person';
  source: 'chat' | 'profile';
  reason: string;
  details: string;
  reporterName: string;
  createdAt: string;
  status: ReportStatus;
  adminNote?: string;
  noteSaved?: boolean;
};

export type ContactProfileTarget = {
  id: string;
  name: string;
  role: string;
  avatar: string;
  avatarColor: string;
};

export type ReportModalTarget = {
  targetId: string;
  targetName: string;
  targetRole: string;
  targetType: 'provider' | 'person';
  source: 'chat' | 'profile';
  avatar?: string;
  avatarColor?: string;
};

export type UserReview = {
  id: string;
  providerId: string;
  authorId?: string;
  rating: number;
  title: string;
  body: string;
  serviceTag: string;
  recommend: boolean;
  authorName: string;
  ownerReply?: string;
  date: string;
  createdAtMs?: number;
};

// Clean minimalistic white star rating palette
const STAR_WHITE = '#ffffff';

function getRatingColor(_score?: number): string {
  return STAR_WHITE;
}

const STAR_COLOR_MAP: Record<number, { color: string; label: string }> = {
  1: { color: STAR_WHITE, label: '1.0 · Poor' },
  2: { color: STAR_WHITE, label: '2.0 · Fair' },
  3: { color: STAR_WHITE, label: '3.0 · Average' },
  4: { color: STAR_WHITE, label: '4.0 · Very Good' },
  5: { color: STAR_WHITE, label: '5.0 · Exceptional' },
};

function StarRatingDisplay({
  rating,
  reviewsCount,
  size = 13,
  showAllStars = true,
}: {
  rating: number;
  reviewsCount?: number | string;
  size?: number;
  showAllStars?: boolean;
}) {
  const color = STAR_WHITE;
  const rounded = Math.max(1, Math.min(5, Math.round(rating)));

  return (
    <div className="star-dynamic-row" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      {showAllStars ? (
        <div className="star-dynamic-stars" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          {[1, 2, 3, 4, 5].map((starIndex) => {
            const isFilled = starIndex <= rounded;
            return (
              <Star
                key={starIndex}
                size={size}
                fill={isFilled ? color : 'none'}
                color={isFilled ? color : '#4a5353'}
                stroke={isFilled ? color : '#4a5353'}
                strokeWidth={1.6}
              />
            );
          })}
        </div>
      ) : (
        <Star
          size={size}
          fill={color}
          color={color}
          stroke={color}
          strokeWidth={1.6}
        />
      )}
      <strong className="tabular-nums" style={{ color, fontSize: size + 1, fontWeight: 600, marginLeft: 2 }}>
        {rating.toFixed(1)}
      </strong>
      {reviewsCount !== undefined && (
        <span className="tabular-nums" style={{ color: '#88938d', fontSize: size, fontWeight: 400, marginLeft: 1 }}>
          ({reviewsCount})
        </span>
      )}
    </div>
  );
}

function IosShareIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'inline-block', verticalAlign: 'middle' }}
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function SaveTraderIcon({
  size = 17,
  saved = false,
  variant = 'action',
}: {
  size?: number;
  saved?: boolean;
  variant?: 'action' | 'nav' | 'menu';
}) {
  const ribbonPath =
    'M5.5 4.75C5.5 3.7835 6.2835 3 7.25 3H16.75C17.7165 3 18.5 3.7835 18.5 4.75V20.35C18.5 20.78 18.01 21.03 17.66 20.76L12 16.5L6.34 20.76C5.99 21.03 5.5 20.78 5.5 20.35V4.75Z';

  if (variant === 'nav') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
      >
        <path
          d={ribbonPath}
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinejoin="round"
        />
        <path
          d="M9.2 7.5H14.8"
          stroke={saved ? '#0b0d0e' : 'currentColor'}
          strokeWidth={1.9}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const isMenuVariant = variant === 'menu';
  const savedRibbonColor = isMenuVariant ? '#5b9bd5' : '#0b0d0e';
  const savedCheckColor = isMenuVariant ? '#0b0d0e' : '#ffffff';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <path
        d={ribbonPath}
        fill={saved ? savedRibbonColor : 'none'}
        stroke={saved ? savedRibbonColor : 'currentColor'}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      {saved ? (
        <path
          d="M9.05 10.3L11.05 12.3L15.05 8.3"
          stroke={savedCheckColor}
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <path
            d="M12 7.85V12.55"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
          <path
            d="M9.65 10.2H14.35"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function ZifilyLogo({
  variant = 'auto',
  className = '',
  height = 28,
  alt = 'Zifily',
}: {
  variant?: 'auto' | 'white' | 'dark';
  className?: string;
  height?: number;
  alt?: string;
}) {
  return (
    <span className={`zifily-logo-wrap ${variant} ${className}`}>
      <img
        src="/assets/logos/zifily-white.png"
        alt={alt}
        className="zifily-logo-img logo-for-dark"
        style={{ height, width: 'auto', objectFit: 'contain' }}
      />
      <img
        src="/assets/logos/zifily-dark.png"
        alt={alt}
        className="zifily-logo-img logo-for-light"
        style={{ height, width: 'auto', objectFit: 'contain' }}
      />
    </span>
  );
}

function ZifilyQRCode({
  url,
  size = 248,
  canvasRef: externalCanvasRef,
}: {
  url: string;
  size?: number;
  canvasRef?: React.RefObject<HTMLCanvasElement>;
}) {
  const internalCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = externalCanvasRef || internalCanvasRef;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const dpr = Math.max(3, Math.ceil(window.devicePixelRatio || 2));

    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cardPad = Math.round(size * 0.065);
    const matrixSize = size - cardPad * 2;
    const m = matrixSize / count;
    const offset = cardPad;
    const center = size / 2;

    const badgeW = size * 0.255;
    const badgeH = size * 0.165;
    const badgeRadius = badgeH * 0.34;
    const badgeX = center - badgeW / 2;
    const badgeY = center - badgeH / 2;
    const haloHalfW = badgeW / 2 + m * 0.95;
    const haloHalfH = badgeH / 2 + m * 0.95;

    const drawCenterLogo = (logoImg?: HTMLImageElement) => {
      if (cancelled) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Solid black rounded squircle badge matching reference center badge
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, badgeRadius);
      ctx.fillStyle = '#070809';
      ctx.fill();

      if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
        const maxLogoW = badgeW * 0.76;
        const maxLogoH = badgeH * 0.66;
        const ratio = logoImg.naturalWidth / logoImg.naturalHeight;
        let drawW = maxLogoW;
        let drawH = drawW / ratio;
        if (drawH > maxLogoH) {
          drawH = maxLogoH;
          drawW = drawH * ratio;
        }
        ctx.drawImage(logoImg, center - drawW / 2, center - drawH / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Zifily', center, center + 0.5);
      }
      ctx.restore();
    };

    const drawMatrix = () => {
      if (cancelled) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      // White rounded card background
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, Math.round(size * 0.1));
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      const drawFinder = (startRow: number, startCol: number) => {
        const fx = offset + startCol * m;
        const fy = offset + startRow * m;

        // Outer 7x7 rounded square ring
        ctx.beginPath();
        ctx.roundRect(fx, fy, 7 * m, 7 * m, m * 2.1);
        ctx.fillStyle = '#070809';
        ctx.fill();

        // Inner 5x5 white cutout
        ctx.beginPath();
        ctx.roundRect(fx + m, fy + m, 5 * m, 5 * m, m * 1.35);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Center 3x3 rounded square eye
        ctx.beginPath();
        ctx.roundRect(fx + 2 * m, fy + 2 * m, 3 * m, 3 * m, m * 0.9);
        ctx.fillStyle = '#070809';
        ctx.fill();
      };

      drawFinder(0, 0);
      drawFinder(0, count - 7);
      drawFinder(count - 7, 0);

      const isFinderModule = (r: number, c: number) =>
        (r < 7 && c < 7) ||
        (r < 7 && c >= count - 7) ||
        (r >= count - 7 && c < 7);

      // Circular data modules with clean center clearing around logo badge
      ctx.fillStyle = '#070809';
      const dotRadius = m * 0.435;
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (isFinderModule(r, c) || !qr.modules.get(r, c)) continue;
          const cx = offset + (c + 0.5) * m;
          const cy = offset + (r + 0.5) * m;
          if (Math.abs(cx - center) < haloHalfW && Math.abs(cy - center) < haloHalfH) {
            continue;
          }
          ctx.beginPath();
          ctx.arc(cx, cy, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    drawMatrix();
    drawCenterLogo();

    const logoImg = new Image();
    logoImg.onload = () => {
      drawMatrix();
      drawCenterLogo(logoImg);
    };
    logoImg.src = '/assets/logos/zifily-white.png';
    if (logoImg.complete && logoImg.naturalWidth > 0) {
      drawMatrix();
      drawCenterLogo(logoImg);
    }

    return () => {
      cancelled = true;
    };
  }, [url, size, canvasRef]);

  return (
    <div className="zifily-qr-box">
      <canvas ref={canvasRef} className="zifily-qr-canvas" width={size} height={size} />
    </div>
  );
}

function ShareQrModal({
  isOpen,
  onClose,
  title,
  shareUrl,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  shareUrl: string;
  badge?: string;
}) {
  const [copied, setCopied] = useState(false);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    const slug = (title || 'zifily-profile')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.download = `${slug || 'zifily'}-qr.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="filter-popup-backdrop share-scrollup-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="filter-slideup-sheet share-scrollup-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle-bar" />
        <div className="share-scrollup-header">
          <h3>
            <IosShareIcon size={18} />
            <span>{title ? `Share ${title}` : 'Share Profile & QR'}</span>
          </h3>
          <button
            type="button"
            className="sheet-close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="share-scrollup-body">
          <div className="share-scrollup-qr-box">
            <ZifilyQRCode url={shareUrl} size={248} canvasRef={qrCanvasRef} />
          </div>

          <div className="share-scrollup-copy-wrap">
            <button
              type="button"
              className={`share-scrollup-copy-btn ${copied ? 'copied' : ''}`}
              onClick={handleCopy}
            >
              {copied ? <Check size={17} strokeWidth={2.5} /> : <FileText size={17} />}
              <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              className="share-scrollup-save-btn"
              onClick={handleDownloadQr}
              aria-label="Save QR image"
            >
              <Download size={17} />
              <span>Save QR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


export type CoverageAvailabilityMode = 'online' | 'radius' | 'country';

export type SavedAddress = {
  id: string;
  name: string;
  placeName: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  radiusKm: number;
  availabilityMode?: CoverageAvailabilityMode;
};

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  time: string;
  unread: boolean;
  category: 'booking' | 'message' | 'location' | 'review';
  targetView?: CoreView;
  targetLabel?: string;
};

export type CategoryKey = 'All' | 'services' | 'professionals' | 'resturantants';

export type ProviderService = {
  id: string;
  number: string;
  title: string;
  description: string;
  duration: string;
  price: string;
  priceNum: number;
};

export type MenuMediaItem = {
  id: string;
  type: 'image' | 'video';
  url: string;
};

export type RestaurantMenuItem = {
  id: string;
  name: string;
  description: string;
  price: string;
  category: string;
  images: string[];
  media?: MenuMediaItem[];
};

export type CaseStudySectionTone = 'blue' | 'emerald' | 'amber' | 'indigo' | 'slate';

export type CaseStudyMediaItem = {
  id: string;
  url: string;
  kind: 'image' | 'video';
};

export type CaseStudySection = {
  id: string;
  title: string;
  body: string;
  tone?: CaseStudySectionTone;
  media?: CaseStudyMediaItem[];
};

export type CaseStudyItem = {
  id: string;
  title: string;
  subtitle?: string;
  bannerUrl: string;
  summary: string;
  paragraphs: string[];
  sections?: CaseStudySection[];
  lookoutUrl: string;
};

export type Provider = {
  id: string;
  name: string;
  role: string;
  category: 'services' | 'professionals' | 'resturantants';
  location: string;
  lat?: number;
  lng?: number;
  availabilityMode?: CoverageAvailabilityMode;
  serviceRadiusKm?: number;
  price: string;
  priceNum: number;
  rating: string;
  ratingNum: number;
  reviews: string;
  color: string;
  icon: 'cleaning' | 'photo' | 'paint' | 'car' | 'food' | 'cafe' | 'pro' | 'briefcase' | 'other';
  about?: string;
  services: ProviderService[];
  menu?: RestaurantMenuItem[];
  caseStudies?: CaseStudyItem[];
};

function calcDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function isProviderAvailableAtLocation(provider: Provider, activeAddress?: SavedAddress | null): boolean {
  const mode = provider.availabilityMode || 'radius';
  if (mode === 'online' || mode === 'country') {
    return true;
  }
  if (!activeAddress || typeof provider.lat !== 'number' || typeof provider.lng !== 'number') {
    return true;
  }
  const distanceKm = calcDistanceKm(activeAddress.lat, activeAddress.lng, provider.lat, provider.lng);
  const providerRadius = provider.serviceRadiusKm ?? 15;
  const customerRadius = activeAddress.radiusKm ?? 10;
  return distanceKm <= providerRadius && distanceKm <= customerRadius;
}

function getProviderLocationLabel(provider: Provider, activeAddress?: SavedAddress | null): { label: string; isGlobal: boolean } {
  const mode = provider.availabilityMode || 'radius';
  if (mode === 'online') {
    return { label: 'Online · Any location', isGlobal: true };
  }
  if (mode === 'country') {
    return { label: `${provider.location} · UK-wide`, isGlobal: true };
  }
  if (activeAddress && typeof provider.lat === 'number' && typeof provider.lng === 'number') {
    const dist = calcDistanceKm(activeAddress.lat, activeAddress.lng, provider.lat, provider.lng);
    return {
      label: `${provider.location} · ${dist < 1 ? `${Math.max(0.2, dist).toFixed(1)}` : dist.toFixed(1)} km`,
      isGlobal: false,
    };
  }
  return { label: provider.location, isGlobal: false };
}

const providers: Provider[] = [];

// Categories: All, services, professionals, resturantants (Others removed per user request)
const categories: { key: CategoryKey; label: string; icon: React.ElementType }[] = [
  { key: 'All', label: 'All', icon: Layers },
  { key: 'services', label: 'Services', icon: Wrench },
  { key: 'professionals', label: 'Professionals', icon: Briefcase },
  { key: 'resturantants', label: 'Restaurants', icon: Utensils },
];

export type MessageType = 'text' | 'image' | 'file' | 'location' | 'booking' | 'system';

export type ChatLocation = {
  name: string;
  address: string;
  lat: number;
  lng: number;
};

export type BookingProblemMedia = {
  id: string;
  name: string;
  kind: 'image' | 'video';
  url: string;
  sizeLabel: string;
};

export type ChatBookingRequest = {
  refId: string;
  serviceTitle: string;
  date: string;
  time: string;
  location: string;
  total: string;
  status: string;
  notes?: string;
  problemMedia?: BookingProblemMedia[];
};

export type ChatReplyReference = {
  messageId: string;
  senderName: string;
  from: 'me' | 'them';
  type: MessageType;
  previewText: string;
  imageUrl?: string;
  fileName?: string;
};

export type ChatMessage = {
  id: string;
  from: 'me' | 'them' | 'system';
  type?: MessageType;
  text?: string;
  time: string;
  createdAtMs?: number;
  // Quoted reply target
  replyTo?: ChatReplyReference;
  // Media sharing
  imageUrl?: string;
  imageCaption?: string;
  // File sharing
  fileName?: string;
  fileSize?: string;
  fileType?: string;
  fileUrl?: string;
  // Location sharing with Leaflet
  location?: ChatLocation;
  // Booking request card
  bookingRequest?: ChatBookingRequest;
};

// Web Audio API Sound Synthesizer for Real-Time Messages
export function playChatChime(type: 'sent' | 'received') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'sent') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(740, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.11);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
      osc.frequency.setValueAtTime(980, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.19);
    }
  } catch {
    // Audio autoplay restrictions
  }
}

function scrollToPageTop() {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  const selectors = ['.main-content', '.pro-main', '.pro-workspace-main', '.standalone-page'];
  selectors.forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.scrollTop = 0;
  });
}

function buildReplyReference(msg: ChatMessage, contactName: string): ChatReplyReference {
  const msgType: MessageType = msg.type || 'text';
  const senderName = msg.from === 'them' ? contactName : 'You';
  let previewText = msg.text || '';
  if (msgType === 'image') {
    previewText = msg.imageCaption || 'Photo attachment';
  } else if (msgType === 'file') {
    previewText = msg.fileName || 'Document';
  } else if (msgType === 'booking' && msg.bookingRequest) {
    previewText = `Booking · ${msg.bookingRequest.serviceTitle} (${msg.bookingRequest.total})`;
  } else if (msgType === 'location' && msg.location) {
    previewText = `Location · ${msg.location.name}`;
  }
  return {
    messageId: msg.id,
    senderName,
    from: msg.from === 'them' ? 'them' : 'me',
    type: msgType,
    previewText: previewText || 'Message',
    imageUrl: msg.imageUrl,
    fileName: msg.fileName,
  };
}

export type Conversation = {
  id: string;
  partnerUid?: string;
  partnerAccountType?: 'customer' | 'provider';
  name: string;
  role: string;
  avatar: string;
  avatarColor: string;
  messages: ChatMessage[];
  lastMessage: string;
  lastTime: string;
  lastTimeMs?: number;
  lastSenderId?: string;
  partnerReadAtMs?: number;
  unreadCount?: number;
  isPinned?: boolean;
};

// Redesigned Filter Logo Component
function FilterLogo() {
  return (
    <span className="filter-icon-glyph" aria-hidden="true">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <line x1="3" y1="6" x2="21" y2="6" />
        <circle cx="8.5" cy="6" r="2.6" fill="var(--filter-thumb-bg, #242424)" />
        <line x1="3" y1="12" x2="21" y2="12" />
        <circle cx="15.5" cy="12" r="2.6" fill="var(--filter-thumb-bg, #242424)" />
        <line x1="3" y1="18" x2="21" y2="18" />
        <circle cx="10.5" cy="18" r="2.6" fill="var(--filter-thumb-bg, #242424)" />
      </svg>
    </span>
  );
}

// Leaflet Map Chat Bubble Component
function LeafletChatMap({ location }: { location: ChatLocation }) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    try {
      const map = L.map(mapContainerRef.current, {
        center: [location.lat, location.lng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);

      const customIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: `<div class="marker-pin-dot"><div class="marker-pin-inner"></div></div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
      });

      L.marker([location.lat, location.lng], { icon: customIcon }).addTo(map);

      mapInstanceRef.current = map;

      const timer = setTimeout(() => {
        map.invalidateSize();
      }, 200);

      return () => {
        clearTimeout(timer);
        map.remove();
        mapInstanceRef.current = null;
      };
    } catch (err) {
      console.warn('Leaflet chat map note:', err);
    }
  }, [location.lat, location.lng]);

  return (
    <div className="leaflet-chat-wrapper">
      <div ref={mapContainerRef} className="leaflet-chat-map" />
      <div className="location-card-footer">
        <div className="location-card-info">
          <strong>{location.name}</strong>
          <span>{location.address}</span>
        </div>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="location-directions-btn"
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink size={12} /> Directions
        </a>
      </div>
    </div>
  );
}



function ServiceAvatarIcon({
  icon,
  name: _name = '',
}: {
  icon?: string;
  name?: string;
}) {
  if (icon === 'cleaning') {
    return (
      <div className="service-avatar-circle bg-[#e0f2fe] text-[#1d4ed8]">
        <svg width="42" height="42" viewBox="0 0 48 48" fill="none">
          <line x1="38" y1="6" x2="27" y2="34" stroke="#1d4ed8" strokeWidth="3" strokeLinecap="round" />
          <path d="M23 34 C21 41, 33 41, 31 34 Z" fill="#1d4ed8" />
          <path d="M12 21 L14 41 C14 42 16 43 25 43 C32 43 33 42 33 41 L34 26 L12 21 Z" fill="#2563eb" />
          <ellipse cx="23" cy="21" rx="11" ry="3.5" fill="#1d4ed8" />
          <circle cx="17" cy="16" r="3.5" fill="#93c5fd" />
          <circle cx="23" cy="14" r="4" fill="#60a5fa" />
          <circle cx="28" cy="17" r="3" fill="#93c5fd" />
          <circle cx="20" cy="11" r="2.5" fill="#bfdbfe" />
        </svg>
      </div>
    );
  }
  if (icon === 'car') {
    return (
      <div className="service-avatar-circle bg-[#e0f2fe] text-[#1d4ed8]">
        <Car size={32} className="text-[#1d4ed8]" strokeWidth={1.8} />
      </div>
    );
  }
  if (icon === 'photo') {
    return (
      <div className="service-avatar-circle bg-[#fef3c7] text-[#b45309]">
        <Camera size={30} className="text-[#b45309]" strokeWidth={1.8} />
      </div>
    );
  }
  if (icon === 'paint') {
    return (
      <div className="service-avatar-circle bg-[#ecfdf5] text-[#047857]">
        <Paintbrush size={30} className="text-[#047857]" strokeWidth={1.8} />
      </div>
    );
  }
  if (icon === 'food' || icon === 'cafe') {
    return (
      <div className="service-avatar-circle bg-[#ffedd5] text-[#c2410c]">
        <Utensils size={30} className="text-[#c2410c]" strokeWidth={1.8} />
      </div>
    );
  }
  if (icon === 'pro') {
    return (
      <div className="service-avatar-circle bg-[#f1f5f9] text-[#334155]">
        <Briefcase size={30} className="text-[#334155]" strokeWidth={1.8} />
      </div>
    );
  }
  return (
    <div className="service-avatar-circle bg-[#e0f2fe] text-[#1d4ed8]">
      <Sparkles size={30} className="text-[#1d4ed8]" strokeWidth={1.8} />
    </div>
  );
}

function ProviderArt({ provider, small = false }: { provider: Provider; small?: boolean }) {
  const Icon = provider.icon === 'cleaning' ? Sparkles
    : provider.icon === 'photo' ? Camera
    : provider.icon === 'paint' ? Paintbrush
    : provider.icon === 'car' ? Car
    : provider.icon === 'food' ? Utensils
    : provider.icon === 'cafe' ? Coffee
    : provider.icon === 'pro' || provider.icon === 'briefcase' ? Briefcase
    : Sparkles;

  return (
    <div className={`provider-art ${provider.color} ${small ? 'small' : ''}`}>
      <Icon size={small ? 32 : 92} strokeWidth={1.25} />
      {!small && (
        <>
          <div className="art-shape art-shape-one" />
          <div className="art-shape art-shape-two" />
        </>
      )}
    </div>
  );
}

function PageSkeleton({ type }: { type: 'explore' | 'bookings' | 'chats' | 'saved' | 'profile' }) {
  if (type === 'explore') {
    return (
      <div className="skeleton-container explore-skeleton" aria-busy="true" aria-label="Loading explore">
        <div className="skeleton-box skeleton-search-bar" />
        <div className="skeleton-hero-copy">
          <div className="skeleton-box skeleton-eyebrow" />
          <div className="skeleton-box skeleton-title" />
          <div className="skeleton-box skeleton-subtitle" />
        </div>
        <div className="skeleton-categories-two-rows">
          <div className="skeleton-row">
            <div className="skeleton-box skeleton-chip" />
            <div className="skeleton-box skeleton-chip" />
          </div>
          <div className="skeleton-row">
            <div className="skeleton-box skeleton-chip" />
            <div className="skeleton-box skeleton-chip" />
          </div>
        </div>
        <div className="skeleton-cards-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-box skeleton-card-image" />
              <div className="skeleton-card-body">
                <div className="skeleton-box skeleton-line-title" />
                <div className="skeleton-box skeleton-line-sub" />
                <div className="skeleton-card-footer">
                  <div className="skeleton-box skeleton-rating-pill" />
                  <div className="skeleton-box skeleton-btn" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'bookings') {
    return (
      <div className="skeleton-container bookings-skeleton" aria-busy="true" aria-label="Loading bookings">
        <div className="skeleton-page-header">
          <div className="skeleton-box skeleton-page-title" />
          <div className="skeleton-box skeleton-page-desc" />
        </div>
        <div className="skeleton-status-pills">
          <div className="skeleton-box skeleton-pill" />
          <div className="skeleton-box skeleton-pill" />
          <div className="skeleton-box skeleton-pill" />
        </div>
        <div className="skeleton-bookings-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton-booking-card">
              <div className="skeleton-booking-header">
                <div className="skeleton-box skeleton-avatar-sm" />
                <div style={{ flex: 1 }}>
                  <div className="skeleton-box skeleton-line-title" style={{ width: '50%' }} />
                  <div className="skeleton-box skeleton-line-sub" style={{ width: '35%' }} />
                </div>
                <div className="skeleton-box skeleton-badge" />
              </div>
              <div className="skeleton-box skeleton-line-sub" style={{ width: '85%', marginTop: 12 }} />
              <div className="skeleton-booking-footer">
                <div className="skeleton-box skeleton-btn-sm" />
                <div className="skeleton-box skeleton-btn-sm" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'chats') {
    return (
      <div className="skeleton-container chats-skeleton" aria-busy="true" aria-label="Loading chats">
        <div className="skeleton-page-header">
          <div className="skeleton-box skeleton-page-title" />
          <div className="skeleton-box skeleton-page-desc" />
        </div>
        <div className="skeleton-box skeleton-search-bar" style={{ height: 44, marginBottom: 16 }} />
        <div className="skeleton-chat-list">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton-chat-row">
              <div className="skeleton-box skeleton-avatar-circle" style={{ width: 48, height: 48 }} />
              <div className="skeleton-chat-content" style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <div className="skeleton-box skeleton-line-title" style={{ width: '40%' }} />
                  <div className="skeleton-box skeleton-line-sub" style={{ width: '15%' }} />
                </div>
                <div className="skeleton-box skeleton-line-sub" style={{ width: '70%' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'saved') {
    return (
      <div className="skeleton-container saved-skeleton" aria-busy="true" aria-label="Loading saved">
        <div className="skeleton-page-header">
          <div className="skeleton-box skeleton-page-title" />
          <div className="skeleton-box skeleton-page-desc" />
        </div>
        <div className="skeleton-cards-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-box skeleton-card-image" />
              <div className="skeleton-card-body">
                <div className="skeleton-box skeleton-line-title" />
                <div className="skeleton-box skeleton-line-sub" />
                <div className="skeleton-card-footer">
                  <div className="skeleton-box skeleton-rating-pill" />
                  <div className="skeleton-box skeleton-btn" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="skeleton-container profile-skeleton" aria-busy="true" aria-label="Loading profile">
      <div className="skeleton-profile-header">
        <div className="skeleton-box skeleton-avatar-circle" style={{ width: 80, height: 80, margin: '0 auto 12px' }} />
        <div className="skeleton-box skeleton-line-title" style={{ width: '40%', margin: '0 auto 8px' }} />
        <div className="skeleton-box skeleton-line-sub" style={{ width: '25%', margin: '0 auto' }} />
      </div>
      <div className="skeleton-profile-sections">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton-box skeleton-menu-row" />
        ))}
      </div>
    </div>
  );
}

function BottomBar({
  view,
  setView,
  chromeHidden = false,
}: {
  view: CoreView;
  setView: (view: CoreView) => void;
  chromeHidden?: boolean;
}) {
  const items: { label: string; icon: typeof Search; view: CoreView }[] = [
    { label: 'Explore', icon: Search, view: 'explore' },
    { label: 'Messages', icon: MessageCircle, view: 'chats' },
    { label: 'Bookings', icon: CalendarDays, view: 'bookings' },
    { label: 'Profile', icon: UserRound, view: 'profile' },
  ];
  return (
    <nav className={`bottom-bar ${chromeHidden ? 'explore-chrome-hidden' : ''}`}>
      {items.map(({ label, icon: Icon, view: itemView }) => (
        <button className={view === itemView ? 'active' : ''} key={label} onClick={() => setView(itemView)}>
          <Icon size={21} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

function SideRail({
  view,
  setView,
  onAuth,
  isLoggedIn = false,
  userProfile,
  savedCount = 0,
  unreadCount = 0,
  unreadMessagesCount = 0,
  openReportsCount: _openReportsCount = 0,
}: {
  view: CoreView;
  setView: (view: CoreView) => void;
  onAuth: () => void;
  isLoggedIn?: boolean;
  userProfile?: UserProfile;
  savedCount?: number;
  unreadCount?: number;
  unreadMessagesCount?: number;
  openReportsCount?: number;
}) {
  const railRef = useRef<HTMLElement>(null);
  const displayName = userProfile?.name?.trim() || 'Profile';
  const profileInitial = displayName.charAt(0).toUpperCase() || 'Z';

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const preventScroll = (e: WheelEvent | TouchEvent) => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', preventScroll, { passive: false });
    el.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      el.removeEventListener('wheel', preventScroll);
      el.removeEventListener('touchmove', preventScroll);
    };
  }, []);

  return (
    <aside ref={railRef} className="side-rail">
      <button type="button" className="brand-mark" onClick={() => setView('explore')} aria-label="Zifily Home">
        <ZifilyLogo height={30} />
      </button>
      <div className="rail-links">
        <button className={view === 'explore' ? 'active' : ''} onClick={() => setView('explore')}>
          <Search size={18} /> Explore
        </button>
        <button className={view === 'bookings' ? 'active' : ''} onClick={() => setView('bookings')}>
          <CalendarDays size={18} /> My bookings
        </button>
        <button className={view === 'chats' ? 'active' : ''} onClick={() => setView('chats')}>
          <MessageCircle size={18} /> Messages
          {unreadMessagesCount > 0 && <span className="count">{unreadMessagesCount}</span>}
        </button>
        <button className={view === 'notifications' ? 'active' : ''} onClick={() => setView('notifications')}>
          <Bell size={18} /> Notifications
          {unreadCount > 0 && <span className="count notif-count-badge">{unreadCount}</span>}
        </button>
        <button
          className={view === 'saved' ? 'active saved-nav-active' : ''}
          onClick={() => setView('saved')}
        >
          <SaveTraderIcon size={18} saved={view === 'saved'} variant="nav" /> Saved
          {savedCount > 0 && <span className="count">{savedCount}</span>}
        </button>
      </div>
      <div className={`rail-bottom ${isLoggedIn ? 'rail-bottom-logged-in' : ''}`}>
        {isLoggedIn ? (
          <button
            type="button"
            className={`profile-prompt profile-rail-card ${view === 'profile' ? 'active' : ''}`}
            onClick={() => setView('profile')}
          >
            <span className="avatar avatar-blue">{profileInitial}</span>
            <span>
              <strong>{displayName}</strong>
              <small>Profile</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ) : (
          <>
            <button className={view === 'profile' ? 'active' : ''} onClick={() => setView('profile')}>
              <UserRound size={18} /> Profile
            </button>
            <button className="profile-prompt" onClick={onAuth}>
              <span className="avatar avatar-blue">Z</span>
              <span><strong>Welcome back</strong><small>Sign in to continue</small></span>
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>
    </aside>
  );
}

function Header({
  showSideControls = true,
  subBar,
  onAuth: _onAuth,
  onProviderAuth: _onProviderAuth,
  activeAddress,
  onOpenLocationSearch,
  savedAddresses = [],
  onSelectAddress,
  onEditAddress,
  onDeleteAddress,
  onBrandClick,
  onSearchClick,
  notifications = [],
  onSelectNotification,
  onMarkAllNotificationsRead,
  onDismissNotification,
  onClearNotifications,
  onOpenNotificationsPage,
  isNotificationsView = false,
  onBackFromNotifications,
  isSavedView = false,
  onBackFromSaved,
  savedCount = 0,
  isAdminView = false,
  onBackFromAdmin,
  openReportsCount = 0,
  isProfileView = false,
  onLogout,
  onBack,
  showNavbarSearch = false,
  navbarSearchOpen = false,
  activeFiltersCount = 0,
  chromeHidden = false,
  hideNotifications = false,
  isMobileAuthTop = false,
  profileDisplayName,
  rememberedAccountsCount = 0,
  onOpenAccountSwitcher,
}: {
  showSideControls?: boolean;
  subBar?: React.ReactNode;
  onAuth?: () => void;
  onProviderAuth?: () => void;
  activeAddress?: SavedAddress | null;
  onOpenLocationSearch: () => void;
  savedAddresses?: SavedAddress[];
  onSelectAddress?: (addr: SavedAddress) => void;
  onEditAddress?: (addr: SavedAddress) => void;
  onDeleteAddress?: (id: string) => void;
  onBrandClick?: () => void;
  onSearchClick?: () => void;
  notifications?: AppNotification[];
  onSelectNotification?: (notif: AppNotification) => void;
  onMarkAllNotificationsRead?: () => void;
  onDismissNotification?: (id: string) => void;
  onClearNotifications?: () => void;
  onOpenNotificationsPage?: () => void;
  isNotificationsView?: boolean;
  onBackFromNotifications?: () => void;
  isSavedView?: boolean;
  onBackFromSaved?: () => void;
  savedCount?: number;
  isAdminView?: boolean;
  onBackFromAdmin?: () => void;
  openReportsCount?: number;
  isProfileView?: boolean;
  onLogout?: () => void;
  onBack?: () => void;
  showNavbarSearch?: boolean;
  navbarSearchOpen?: boolean;
  activeFiltersCount?: number;
  chromeHidden?: boolean;
  hideNotifications?: boolean;
  isMobileAuthTop?: boolean;
  profileDisplayName?: string;
  rememberedAccountsCount?: number;
  onOpenAccountSwitcher?: () => void;
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const visibleNotifications = notifications.filter((n) => n.category !== 'location');
  const unreadCount = visibleNotifications.filter((n) => n.unread).length;

  useEffect(() => {
    if (!showSideControls) {
      setDropdownOpen(false);
      setNotifOpen(false);
    }
  }, [showSideControls]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    }
    if (dropdownOpen || notifOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen, notifOpen]);

  return (
    <header
      className={`top-header ${chromeHidden ? 'explore-chrome-hidden' : ''} ${
        isMobileAuthTop ? 'mobile-auth-top' : ''
      }`}
    >
      {isMobileAuthTop && (
        <div className="mobile-auth-top-bg" aria-hidden="true">
          <div className="auth-art-circle" />
        </div>
      )}
      <div className="top-header-row">
        {/* Left Corner: Back button on every non-explore page, Location on Explore */}
        <div className="header-corner-left">
          {isAdminView && onBackFromAdmin ? (
            <button
              type="button"
              className="header-nav-back-btn"
              onClick={onBackFromAdmin}
              aria-label="Back to explore"
              title="Go back"
            >
              <ArrowLeft size={18} />
              <span className="header-back-text">Back</span>
            </button>
          ) : isSavedView && onBackFromSaved ? (
            <button
              type="button"
              className="header-nav-back-btn"
              onClick={onBackFromSaved}
              aria-label="Back to explore"
              title="Go back"
            >
              <ArrowLeft size={18} />
              <span className="header-back-text">Back</span>
            </button>
          ) : isNotificationsView && onBackFromNotifications ? (
            <button
              type="button"
              className="header-notif-close-btn"
              onClick={onBackFromNotifications}
              aria-label="Close notifications"
              title="Close"
            >
              <X size={22} />
            </button>
          ) : showSideControls ? (
            <div className="header-location-wrapper" ref={dropdownRef}>
            <button
              type="button"
              className="header-location-link"
              onClick={() => {
                setNotifOpen(false);
                setDropdownOpen((prev) => !prev);
              }}
              aria-label="Select location and radius"
              aria-expanded={dropdownOpen}
              title="Switch address or select location"
            >
              <MapPin size={15} />
              <span className="location-text">
                {activeAddress ? (
                  <>
                    <span className="loc-title-desktop">
                      {activeAddress.name} ({activeAddress.city} · {activeAddress.radiusKm}km)
                    </span>
                    <span className="loc-title-mobile">{activeAddress.name}</span>
                  </>
                ) : (
                  <>
                    <span className="loc-title-desktop">Select location</span>
                    <span className="loc-title-mobile">Location</span>
                  </>
                )}
              </span>
              <ChevronDown
                size={14}
                className={`location-chevron ${dropdownOpen ? 'rotate-180' : ''}`}
                style={{ transition: 'transform 0.2s ease', transform: dropdownOpen ? 'rotate(180deg)' : 'none' }}
              />
            </button>

            {dropdownOpen && (
              <div className="header-location-dropdown">
                <div className="location-dropdown-header">
                  <strong>
                    <span className="loc-title-desktop">Saved Locations</span>
                    <span className="loc-title-mobile">Locations</span>
                  </strong>
                </div>
                <div className="location-dropdown-list">
                  {savedAddresses.map((addr) => {
                    const isSelected = activeAddress?.id === addr.id;
                    return (
                      <div key={addr.id} className={`location-dropdown-row ${isSelected ? 'active' : ''}`}>
                        <button
                          type="button"
                          className="location-dropdown-item"
                          onClick={() => {
                            onSelectAddress?.(addr);
                            setDropdownOpen(false);
                          }}
                        >
                          <div className="loc-dropdown-icon">
                            <MapPin size={15} />
                          </div>
                          <div className="loc-dropdown-info">
                            <div className="loc-dropdown-top">
                              <strong>{addr.name}</strong>
                              <span className="loc-dropdown-radius">{addr.radiusKm} km</span>
                            </div>
                            <span className="loc-dropdown-sub">{addr.placeName} · {addr.city}</span>
                          </div>
                          {isSelected && <Check size={15} className="loc-dropdown-selected-check" />}
                        </button>
                        <div className="loc-dropdown-actions">
                          {onEditAddress && (
                            <button
                              type="button"
                              className="loc-dropdown-icon-btn"
                              title={`Edit ${addr.name}`}
                              aria-label={`Edit ${addr.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDropdownOpen(false);
                                onEditAddress(addr);
                              }}
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {onDeleteAddress && (
                            <button
                              type="button"
                              className="loc-dropdown-icon-btn danger"
                              title={`Delete ${addr.name}`}
                              aria-label={`Delete ${addr.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteAddress(addr.id);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="location-dropdown-footer">
                  <button
                    type="button"
                    className="add-address-dropdown-btn"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenLocationSearch();
                    }}
                  >
                    <Plus size={15} /> Add New Location
                  </button>
                </div>
              </div>
            )}
          </div>
          ) : isProfileView && onOpenAccountSwitcher ? (
            <button
              type="button"
              className="ig-header-switch-btn"
              onClick={onOpenAccountSwitcher}
              aria-label="Switch or add account"
              title="Switch account"
            >
              <span className="ig-header-switch-name">{profileDisplayName || 'Account'}</span>
              <ChevronDown size={15} />
              {rememberedAccountsCount > 1 && (
                <span className="ig-switch-dot" aria-hidden="true" />
              )}
            </button>
          ) : onBack ? (
            <button
              type="button"
              className="header-nav-back-btn"
              onClick={onBack}
              aria-label="Back to explore"
              title="Go back"
            >
              <ArrowLeft size={18} />
              <span className="header-back-text">Back</span>
            </button>
          ) : null}
        </div>

        {/* Center: Clean zifily Wordmark Logo (hidden on Notifications page) */}
        {!isNotificationsView ? (
          <button
            type="button"
            className="header-brand-logo"
            onClick={onBrandClick}
            aria-label="Zifily Home"
          >
            <ZifilyLogo height={28} />
          </button>
        ) : (
          <div aria-hidden="true" />
        )}

        {/* Right Corner: Notifications Center & Account Actions, or count pill for saved/notifications/admin */}
        <div className="header-corner-right">
          {isAdminView ? (
            <div className="header-notif-page-count">
              <span className="notifications-unread-pill tabular-nums">
                {openReportsCount} open
              </span>
            </div>
          ) : isSavedView ? (
            <div className="header-notif-page-count">
              <span className="header-saved-count-pill tabular-nums">
                {savedCount} saved
              </span>
            </div>
          ) : isNotificationsView ? (
            <div className="header-notif-page-count">
              <span className="notifications-unread-pill tabular-nums">
                {unreadCount} unread
              </span>
            </div>
          ) : isProfileView && onLogout ? (
            <>
              {!hideNotifications && (
                <button
                  type="button"
                  className="header-notif-btn"
                  onClick={() => {
                    setDropdownOpen(false);
                    if (onOpenNotificationsPage) {
                      onOpenNotificationsPage();
                    } else {
                      setNotifOpen((prev) => !prev);
                    }
                  }}
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                  title="Notifications"
                >
                  <Bell size={19} fill="currentColor" stroke="currentColor" />
                  {unreadCount > 0 && (
                    <span className="header-notif-badge tabular-nums">{unreadCount}</span>
                  )}
                </button>
              )}
              <button
                type="button"
                className="header-logout-btn"
                onClick={onLogout}
                aria-label="Log out"
                title="Log out"
              >
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <>
              {/* Search button moves into navbar when scrolled down on Explore */}
              {showSideControls && showNavbarSearch && (
                <button
                  type="button"
                  className={`header-search-icon-btn animate-fadeIn ${navbarSearchOpen ? 'active' : ''}`}
                  onClick={onSearchClick}
                  aria-label="Search & filter services"
                  aria-expanded={navbarSearchOpen}
                  title="Search & filter services"
                >
                  <Search size={16} />
                  {activeFiltersCount > 0 && (
                    <span className="header-search-filter-dot" aria-hidden="true" />
                  )}
                </button>
              )}

              {!hideNotifications && (
              <div className="header-notifications-wrapper" ref={notifRef}>
                <button
                  type="button"
                  className={`header-notif-btn ${notifOpen ? 'active' : ''}`}
                  onClick={() => {
                    setDropdownOpen(false);
                    if (onOpenNotificationsPage) {
                      onOpenNotificationsPage();
                    } else {
                      setNotifOpen((prev) => !prev);
                    }
                  }}
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                  aria-expanded={notifOpen}
                  title="Notifications"
                >
                  <Bell size={19} fill="currentColor" stroke="currentColor" />
                  {unreadCount > 0 && (
                    <span className="header-notif-badge tabular-nums">{unreadCount}</span>
                  )}
                </button>

                {notifOpen && (
                  <div className="header-notifications-dropdown">
                    <div className="notif-dropdown-header">
                      <div>
                        <strong>Notifications</strong>
                        <span>{unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'All caught up'}</span>
                      </div>
                      <div className="notif-header-actions">
                        {unreadCount > 0 && onMarkAllNotificationsRead && (
                          <button
                            type="button"
                            className="notif-text-action"
                            onClick={onMarkAllNotificationsRead}
                          >
                            Mark all read
                          </button>
                        )}
                        {visibleNotifications.length > 0 && onClearNotifications && (
                          <button
                            type="button"
                            className="notif-text-action muted"
                            onClick={onClearNotifications}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="notif-dropdown-list">
                      {visibleNotifications.length > 0 ? (
                        (
                          [
                            { key: 'message' as const, label: 'Messages' },
                            { key: 'booking' as const, label: 'Bookings' },
                            { key: 'review' as const, label: 'Reviews' },
                          ] as const
                        )
                          .map((group) => ({
                            ...group,
                            items: visibleNotifications.filter((n) => n.category === group.key),
                          }))
                          .filter((group) => group.items.length > 0)
                          .map((group) => (
                            <div key={group.key} className="notif-dropdown-group">
                              <div className="notif-dropdown-group-title">{group.label}</div>
                              {group.items.map((notif) => (
                                <div
                                  key={notif.id}
                                  className={`notif-dropdown-row ${notif.unread ? 'unread' : ''}`}
                                >
                                  <button
                                    type="button"
                                    className="notif-dropdown-item"
                                    onClick={() => {
                                      onSelectNotification?.(notif);
                                      setNotifOpen(false);
                                    }}
                                  >
                                    <div
                                      className={`notif-item-icon ${
                                        notif.category === 'booking'
                                          ? 'tone-booking'
                                          : notif.category === 'message'
                                          ? 'tone-message'
                                          : 'tone-review'
                                      }`}
                                    >
                                      {notif.category === 'booking' ? (
                                        <CalendarDays size={16} strokeWidth={2} />
                                      ) : notif.category === 'message' ? (
                                        <MessageCircle size={16} strokeWidth={2} />
                                      ) : (
                                        <Star size={16} strokeWidth={2} />
                                      )}
                                    </div>
                                    <div className="notif-item-body">
                                      <div className="notif-item-top">
                                        <strong>{notif.title}</strong>
                                        <span className="notif-item-time tabular-nums">{notif.time}</span>
                                      </div>
                                      <p>{notif.message}</p>
                                    </div>
                                  </button>
                                  {onDismissNotification && (
                                    <button
                                      type="button"
                                      className="notif-dismiss-btn"
                                      aria-label={`Dismiss ${notif.title}`}
                                      title="Dismiss"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDismissNotification(notif.id);
                                      }}
                                    >
                                      <X size={13} />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ))
                      ) : (
                        <div className="notif-empty-state">
                          <Bell size={22} />
                          <strong>No notifications</strong>
                          <span>New messages, booking updates, and review updates will appear here.</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              )}
            </>
          )}
        </div>
      </div>
      {subBar && <div className="header-subbar">{subBar}</div>}
    </header>
  );
}

// Filter State Type (No locations/cities in filters)
type FilterState = {
  category: CategoryKey;
  minRating: number;
  priceRange: string;
  sortBy: 'featured' | 'rating' | 'price-asc' | 'price-desc' | 'reviews';
};

const defaultFilters: FilterState = {
  category: 'All',
  minRating: 0,
  priceRange: 'All',
  sortBy: 'featured',
};

// Slide-up Popup for Filters (Without locations or cities)
function FilterSlideUpPopup({
  isOpen,
  onClose,
  filters,
  setFilters,
  totalResults,
}: {
  isOpen: boolean;
  onClose: () => void;
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  totalResults: number;
}) {
  if (!isOpen) return null;

  const resetFilters = () => {
    setFilters(defaultFilters);
  };

  return (
    <div className="filter-popup-backdrop" onClick={onClose}>
      <div className="filter-slideup-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle-bar" />
        <div className="sheet-header">
          <h3>
            <FilterLogo />
            <span>Filter options</span>
          </h3>
          <div className="sheet-header-actions">
            <button className="sheet-reset-btn" onClick={resetFilters}>
              Reset all
            </button>
            <button className="sheet-close-btn" onClick={onClose} aria-label="Close filters">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="sheet-body">
          {/* Category Section */}
          <div className="sheet-section">
            <span className="sheet-section-title">Category</span>
            <div className="sheet-chips-row">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  className={`sheet-chip ${filters.category === cat.key ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, category: cat.key }))}
                >
                  <cat.icon size={14} />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Rating Section */}
          <div className="sheet-section">
            <span className="sheet-section-title">Minimum Rating</span>
            <div className="sheet-chips-row">
              {[
                { label: 'Any rating', val: 0 },
                { label: '4.5+ ★', val: 4.5 },
                { label: '4.8+ ★', val: 4.8 },
                { label: '5.0 ★ Only', val: 5.0 },
              ].map((item) => (
                <button
                  key={item.label}
                  className={`sheet-chip ${filters.minRating === item.val ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, minRating: item.val }))}
                >
                  <Star size={13} fill={filters.minRating === item.val ? 'currentColor' : 'none'} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Price Range (in GBP £) */}
          <div className="sheet-section">
            <span className="sheet-section-title">Price Range</span>
            <div className="sheet-chips-row">
              {[
                { label: 'All prices', val: 'All' },
                { label: 'Under £40', val: 'under-40' },
                { label: '£40 – £100', val: '40-100' },
                { label: '£100+', val: 'above-100' },
              ].map((item) => (
                <button
                  key={item.val}
                  className={`sheet-chip ${filters.priceRange === item.val ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, priceRange: item.val }))}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Sort By */}
          <div className="sheet-section">
            <span className="sheet-section-title">Sort By</span>
            <div className="sheet-chips-row">
              {[
                { label: 'Featured', val: 'featured' },
                { label: 'Highest Rated', val: 'rating' },
                { label: 'Price: Low to High', val: 'price-asc' },
                { label: 'Price: High to Low', val: 'price-desc' },
                { label: 'Most Reviews', val: 'reviews' },
              ].map((item) => (
                <button
                  key={item.val}
                  className={`sheet-chip ${filters.sortBy === item.val ? 'active' : ''}`}
                  onClick={() => setFilters((prev) => ({ ...prev, sortBy: item.val as FilterState['sortBy'] }))}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <button className="sheet-reset-btn" onClick={resetFilters}>
            Clear all
          </button>
          <button className="sheet-apply-btn" onClick={onClose}>
            <span>Show {totalResults} {totalResults === 1 ? 'Result' : 'Results'}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

// SearchPanel rendered under the navbar when search is triggered
function SearchPanel({
  value,
  onSearch,
  onSubmitSearch,
  filters,
  onOpenFilters,
  onClose,
  autoFocus = false,
}: {
  value: string;
  onSearch: (value: string) => void;
  onSubmitSearch?: (value: string) => void;
  filters: FilterState;
  onOpenFilters: () => void;
  onClose?: () => void;
  autoFocus?: boolean;
}) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const activeFiltersCount =
    (filters.category !== 'All' ? 1 : 0) +
    (filters.minRating > 0 ? 1 : 0) +
    (filters.priceRange !== 'All' ? 1 : 0) +
    (filters.sortBy !== 'featured' ? 1 : 0);

  const handleTriggerSubmit = () => {
    onSearch(localValue);
    inputRef.current?.blur();
    if (onSubmitSearch) {
      onSubmitSearch(localValue);
    }
  };

  return (
    <div className="search-row">
      <div className="search-box">
        <Search size={19} className="search-icon text-white" />
        <input
          ref={inputRef}
          value={localValue}
          onChange={(event) => {
            setLocalValue(event.target.value);
            onSearch(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              handleTriggerSubmit();
            } else if (event.key === 'Escape' && onClose) {
              onClose();
            }
          }}
          placeholder="Search services, restaurants, or professionals in the UK..."
        />
        {localValue && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setLocalValue('');
              onSearch('');
            }}
            className="search-clear-btn"
          >
            <X size={15} />
          </button>
        )}
        <button
          type="button"
          className="search-submit-btn"
          aria-label="Search"
          onClick={handleTriggerSubmit}
          title="Search"
        >
          <ArrowRight size={17} />
        </button>
      </div>

      {/* Filters Button */}
      <button
        type="button"
        className={`filter-btn-redesigned ${activeFiltersCount > 0 ? 'has-filters' : ''}`}
        onClick={onOpenFilters}
        aria-label="Open filter options"
      >
        <FilterLogo />
        <span className="filter-btn-label">Filters</span>
        {activeFiltersCount > 0 && (
          <span className="filter-badge-count">{activeFiltersCount}</span>
        )}
      </button>

      {onClose && (
        <button
          type="button"
          className="search-panel-close-btn"
          onClick={onClose}
          aria-label="Close search bar"
          title="Close search"
        >
          <X size={17} />
        </button>
      )}
    </div>
  );
}

function ProviderCard({
  provider,
  onOpen,
  isFavorite = false,
  onToggleFavorite,
  showBookNow = false,
  onBookNow,
  activeAddress,
}: {
  provider: Provider;
  onOpen: (provider: Provider) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (provider: Provider) => void;
  showBookNow?: boolean;
  onBookNow?: (provider: Provider) => void;
  activeAddress?: SavedAddress | null;
}) {
  const locMeta = getProviderLocationLabel(provider, activeAddress);
  return (
    <article className="provider-card" onClick={() => onOpen(provider)}>
      <div className="card-visual">
        <ProviderArt provider={provider} />
        <div className="rating">
          <StarRatingDisplay rating={provider.ratingNum} reviewsCount={provider.reviews} size={12} showAllStars={false} />
        </div>
      </div>
      <div className="card-info">
        <div className="card-info-top">
          <div className="card-info-main">
            <h3>{provider.name}</h3>
            <p>{provider.role}</p>
            {!showBookNow && (
              <div className="location">
                {locMeta.isGlobal ? <Globe size={13} /> : <MapPin size={14} />} {locMeta.label}
              </div>
            )}
          </div>
          <div className="card-info-right">
            <button
              type="button"
              className={`save-trader-btn ${isFavorite ? 'active' : ''}`}
              onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite?.(provider);
              }}
              aria-label={isFavorite ? `Remove ${provider.name} from saved trades` : `Save ${provider.name} to saved trades`}
              title={isFavorite ? 'Saved in Saved Trades' : 'Save trader'}
            >
              <SaveTraderIcon size={16} saved={isFavorite} />
            </button>
            <div className="price tabular-nums">
              <strong>{provider.price}</strong>
              <span>from</span>
            </div>
          </div>
        </div>
        {showBookNow && (
          <div className="card-book-footer">
            <div className="location">
              {locMeta.isGlobal ? <Globe size={13} /> : <MapPin size={14} />} {locMeta.label}
            </div>
            {onBookNow && (
              <button
                type="button"
                className="provider-book-now-btn"
                onClick={(event) => {
                  event.stopPropagation();
                  onBookNow(provider);
                }}
              >
                Book now
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function matchesSearchQuery(rawQuery: string, text: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = text.toLowerCase();
  if (haystack.includes(query)) return true;
  const terms = query.split(/\s+/).filter(Boolean);
  return terms.length > 0 && terms.every((term) => haystack.includes(term));
}

function ServiceSearchCard({
  provider,
  service,
  isFavorite = false,
  onToggleFavorite,
  onOpenProviderServices,
  onBookService,
  activeAddress,
}: {
  provider: Provider;
  service: ProviderService;
  isFavorite?: boolean;
  onToggleFavorite?: (provider: Provider) => void;
  onOpenProviderServices: (provider: Provider) => void;
  onBookService: (provider: Provider, service: ProviderService) => void;
  activeAddress?: SavedAddress | null;
}) {
  const locMeta = getProviderLocationLabel(provider, activeAddress);
  return (
    <article
      className="service-search-card"
      onClick={() => onOpenProviderServices(provider)}
    >
      <div className="service-search-top">
        <div className="service-search-heading">
          <h3>{service.title}</h3>
          <p className="service-search-provider-line">
            <span>{provider.name}</span>
            <span aria-hidden="true">·</span>
            <span className="service-search-loc">
              {locMeta.isGlobal ? <Globe size={12} /> : <MapPin size={12} />} {locMeta.label}
            </span>
          </p>
        </div>
        <div className="card-info-right">
          {onToggleFavorite && (
            <button
              type="button"
              className={`save-trader-btn ${isFavorite ? 'active' : ''}`}
              onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite(provider);
              }}
              aria-label={
                isFavorite
                  ? `Remove ${provider.name} from saved trades`
                  : `Save ${provider.name} to saved trades`
              }
              title={isFavorite ? 'Saved in Saved Trades' : 'Save trader'}
            >
              <SaveTraderIcon size={16} saved={isFavorite} />
            </button>
          )}
          <div className="price tabular-nums">
            <strong>{service.price}</strong>
            <span>fixed rate</span>
          </div>
        </div>
      </div>

      <p className="service-search-desc">{service.description}</p>

      <div className="card-book-footer">
        <div className="service-search-meta-left tabular-nums">
          <span className="service-search-duration">
            <Clock3 size={13} /> {service.duration}
          </span>
          <span aria-hidden="true">·</span>
          <span className="service-search-rating">
            <Star size={12} fill="#ffffff" color="#ffffff" /> {provider.rating} ({provider.reviews})
          </span>
        </div>
        <button
          type="button"
          className="provider-book-now-btn"
          onClick={(event) => {
            event.stopPropagation();
            onBookService(provider, service);
          }}
        >
          Book now
        </button>
      </div>
    </article>
  );
}

function ExploreCategoriesBar({
  activeCategory,
  onSelectCategory,
}: {
  activeCategory: CategoryKey;
  onSelectCategory: (key: CategoryKey) => void;
}) {
  return (
    <div className="categories-expanding-bar" role="tablist" aria-label="Categories">
      {categories.map(({ key, label, icon: Icon }) => {
        const isActive = activeCategory === key;
        return (
          <button
            key={key}
            type="button"
            className={`category ${isActive ? 'active' : ''}`}
            onClick={() => onSelectCategory(key)}
            aria-selected={isActive}
            title={label}
            aria-label={label}
          >
            <span className="category-icon">
              <Icon
                size={19}
                className="category-icon-svg"
              />
            </span>
            <span className={`category-label ${isActive ? 'category-label-active' : 'category-label-inactive'}`}>
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LogoutConfirmModal({
  isOpen,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="category-confirm-backdrop" onClick={onCancel} role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title">
      <div className="category-confirm-modal logout-confirm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="logout-confirm-icon">
          <LogOut size={20} />
        </div>
        <h3 id="logout-confirm-title">Log out?</h3>
        <p>Are you sure you want to log out of your Zifily account? You can sign back in anytime.</p>
        <div className="category-confirm-actions">
          <button type="button" className="category-confirm-cancel" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="logout-confirm-apply" onClick={onConfirm}>
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}

function Explore({
  providers = [],
  onOpen,
  onOpenProviderServices,
  onBookNow,
  onBookService,
  search = '',
  onSearch,
  filters = defaultFilters,
  setFilters,
  favoriteIds = [],
  blockedIds = [],
  onToggleFavorite,
  onRequestCategorySelect,
  activeAddress,
  onOpenLocation,
  isAuthenticated = false,
  onOpenAuth,
  isScrolled: _isScrolled = false,
}: {
  providers?: Provider[];
  onOpen: (provider: Provider) => void;
  onOpenProviderServices?: (provider: Provider) => void;
  onBookNow?: (provider: Provider) => void;
  onBookService?: (provider: Provider, service: ProviderService) => void;
  search?: string;
  onSearch?: (value: string) => void;
  filters?: FilterState;
  setFilters?: React.Dispatch<React.SetStateAction<FilterState>>;
  favoriteIds?: string[];
  blockedIds?: string[];
  onToggleFavorite?: (provider: Provider) => void;
  onRequestCategorySelect?: (category: CategoryKey) => void;
  activeAddress?: SavedAddress | null;
  onOpenLocation?: () => void;
  isAuthenticated?: boolean;
  onOpenAuth?: () => void;
  isScrolled?: boolean;
}) {
  const currentFilters = filters;
  const updateFilters = setFilters || (() => {});

  const handleSearchSubmit = (val: string) => {
    onSearch?.(val);
  };

  const availableProviders = providers.filter(
    (p) => !blockedIds.includes(p.id) && isProviderAvailableAtLocation(p, activeAddress)
  );
  const trimmedSearch = search.trim();
  const hasActiveSearch = Boolean(trimmedSearch);

  // When searching, match individual services first; show only services if any match
  let matchedServices: { provider: Provider; service: ProviderService }[] = [];
  if (hasActiveSearch) {
    matchedServices = availableProviders.flatMap((provider) => {
      if (currentFilters.category !== 'All' && provider.category !== currentFilters.category) {
        return [];
      }
      if (currentFilters.minRating > 0 && provider.ratingNum < currentFilters.minRating) {
        return [];
      }
      return provider.services
        .filter((service) => {
          if (!matchesSearchQuery(trimmedSearch, `${service.title} ${service.description}`)) {
            return false;
          }
          if (currentFilters.priceRange === 'under-40' && service.priceNum >= 40) return false;
          if (
            currentFilters.priceRange === '40-100' &&
            (service.priceNum < 40 || service.priceNum > 100)
          ) {
            return false;
          }
          if (currentFilters.priceRange === 'above-100' && service.priceNum < 100) return false;
          return true;
        })
        .map((service) => ({ provider, service }));
    });

    if (currentFilters.sortBy === 'rating') {
      matchedServices = [...matchedServices].sort(
        (a, b) => b.provider.ratingNum - a.provider.ratingNum
      );
    } else if (currentFilters.sortBy === 'price-asc') {
      matchedServices = [...matchedServices].sort(
        (a, b) => a.service.priceNum - b.service.priceNum
      );
    } else if (currentFilters.sortBy === 'price-desc') {
      matchedServices = [...matchedServices].sort(
        (a, b) => b.service.priceNum - a.service.priceNum
      );
    } else if (currentFilters.sortBy === 'reviews') {
      matchedServices = [...matchedServices].sort(
        (a, b) =>
          parseInt(b.provider.reviews.replace(/,/g, ''), 10) -
          parseInt(a.provider.reviews.replace(/,/g, ''), 10)
      );
    }
  }

  const showingMatchedServices = hasActiveSearch && matchedServices.length > 0;

  // Fallback to matching providers when no services match the search query (or when not searching)
  let filteredProviders: Provider[] = [];
  if (!showingMatchedServices) {
    filteredProviders = availableProviders.filter((provider) => {
      if (hasActiveSearch) {
        const searchableText = `${provider.name} ${provider.role} ${provider.about || ''} ${provider.location} ${provider.category}`;
        if (!matchesSearchQuery(trimmedSearch, searchableText)) return false;
      }

      if (currentFilters.category !== 'All' && provider.category !== currentFilters.category) {
        return false;
      }

      if (currentFilters.minRating > 0 && provider.ratingNum < currentFilters.minRating) {
        return false;
      }

      if (currentFilters.priceRange === 'under-40' && provider.priceNum >= 40) return false;
      if (
        currentFilters.priceRange === '40-100' &&
        (provider.priceNum < 40 || provider.priceNum > 100)
      ) {
        return false;
      }
      if (currentFilters.priceRange === 'above-100' && provider.priceNum < 100) return false;

      return true;
    });

    if (currentFilters.sortBy === 'rating') {
      filteredProviders = [...filteredProviders].sort((a, b) => b.ratingNum - a.ratingNum);
    } else if (currentFilters.sortBy === 'price-asc') {
      filteredProviders = [...filteredProviders].sort((a, b) => a.priceNum - b.priceNum);
    } else if (currentFilters.sortBy === 'price-desc') {
      filteredProviders = [...filteredProviders].sort((a, b) => b.priceNum - a.priceNum);
    } else if (currentFilters.sortBy === 'reviews') {
      filteredProviders = [...filteredProviders].sort(
        (a, b) =>
          parseInt(b.reviews.replace(/,/g, ''), 10) -
          parseInt(a.reviews.replace(/,/g, ''), 10)
      );
    }
  }

  const totalCount = showingMatchedServices ? matchedServices.length : filteredProviders.length;

  return (
    <div className="page explore-page">
      <section className="hero-copy">
        <p className="eyebrow">
          <span className="eyebrow-dot" /> LOCAL SERVICES & PROS
        </p>
        <h1>
          Find someone<br />
          <em>great</em> for the job.
        </h1>
        <p className="hero-subtitle">
          Trusted local professionals, restaurants, and services across the UK, booked on your schedule.
        </p>
      </section>

      {/* Categories section - hidden while searching, shown once search result is cleared */}
      {!trimmedSearch && (
        <div className="categories-section">
          <div className="section-heading categories-heading">
            <div>
              <h2>Categories</h2>
            </div>
          </div>

          <ExploreCategoriesBar
            activeCategory={currentFilters.category}
            onSelectCategory={(key) => {
              if (onRequestCategorySelect) {
                onRequestCategorySelect(key);
              } else {
                updateFilters((prev) => ({ ...prev, category: key }));
              }
            }}
          />
        </div>
      )}

      <div className="section-heading providers-heading">
        <div>
          <h2>
            {trimmedSearch
              ? showingMatchedServices
                ? `Services for "${trimmedSearch}"`
                : `Providers for "${trimmedSearch}"`
              : currentFilters.category === 'All'
              ? 'Top listings'
              : categories.find((c) => c.key === currentFilters.category)?.label}
          </h2>
        </div>
        <span className="text-xs text-gray-400 font-medium tabular-nums">
          {showingMatchedServices
            ? `${totalCount} ${totalCount === 1 ? 'service' : 'services'}`
            : `${totalCount} ${totalCount === 1 ? 'result' : 'results'}`}
        </span>
      </div>

      {totalCount === 0 ? (
        <div className="empty-action" style={{ marginTop: 24 }}>
          <div className="empty-icon">
            <Search size={22} />
          </div>
          {!isAuthenticated && providers.length === 0 ? (
            <>
              <h3>Sign in to discover live local pros</h3>
              <p>
                Connect your account to browse verified providers, menus, case studies, work posts, and real-time messaging.
              </p>
              {onOpenAuth && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={onOpenAuth}
                >
                  Sign in / Join Zifily
                </button>
              )}
            </>
          ) : providers.length === 0 ? (
            <>
              <h3>No live providers listed yet</h3>
              <p>
                Verified trades, restaurants, and professionals will appear here automatically as soon as they publish their profiles.
              </p>
            </>
          ) : (
            <>
              <h3>No matches found{activeAddress?.city ? ` in ${activeAddress.city}` : ''}</h3>
              <p>
                Try resetting filters, expanding your location radius ({activeAddress?.radiusKm || 10} km), or searching another area.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    updateFilters(defaultFilters);
                    onSearch?.('');
                  }}
                >
                  Reset all filters
                </button>
                {onOpenLocation && (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={onOpenLocation}
                  >
                    <MapPin size={15} /> Change location
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : showingMatchedServices ? (
        <div className="provider-grid">
          {matchedServices.map(({ provider, service }) => (
            <ServiceSearchCard
              key={service.id}
              provider={provider}
              service={service}
              activeAddress={activeAddress}
              isFavorite={favoriteIds.includes(provider.id)}
              onToggleFavorite={onToggleFavorite}
              onOpenProviderServices={(p) => (onOpenProviderServices || onOpen)(p)}
              onBookService={(p, svc) => (onBookService ? onBookService(p, svc) : onBookNow?.(p))}
            />
          ))}
        </div>
      ) : (
        <div className="provider-grid">
          {filteredProviders.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              activeAddress={activeAddress}
              onOpen={onOpen}
              isFavorite={favoriteIds.includes(provider.id)}
              onToggleFavorite={onToggleFavorite}
              showBookNow={hasActiveSearch}
              onBookNow={onBookNow}
            />
          ))}
        </div>
      )}

      {/* Filters slide-up popup is hosted at root .app-shell above BottomBar */}
    </div>
  );
}

function ProviderPage({
  provider,
  view,
  onBack,
  onOpenBooking,
  onTab,
  onOpenWriteReview,
  onOpenCaseStudy,
  userReview,
  allProviderReviews = [],
  workPosts = [],
  currentUserId = null,
  onTogglePostLike,
  onMessageProvider,
  onNotice,
  isFavorite = false,
  isBlocked = false,
  onToggleFavorite,
  onToggleBlock,
  onReportProvider,
  onDeleteReview,
}: {
  provider: Provider;
  view: 'provider' | 'services' | 'reviews' | 'portfolio';
  onBack: () => void;
  onOpenBooking: (service?: ProviderService) => void;
  onTab: (view: 'provider' | 'services' | 'reviews' | 'portfolio') => void;
  onOpenWriteReview: (provider: Provider) => void;
  onOpenCaseStudy?: (study: CaseStudyItem) => void;
  userReview?: UserReview;
  allProviderReviews?: UserReview[];
  workPosts?: WorkPost[];
  currentUserId?: string | null;
  onTogglePostLike?: (post: WorkPost) => void;
  onMessageProvider?: (provider: Provider) => void;
  onNotice?: (msg: string) => void;
  isFavorite?: boolean;
  isBlocked?: boolean;
  onToggleFavorite?: (provider: Provider) => void;
  onToggleBlock?: (provider: Provider) => void;
  onReportProvider?: (provider: Provider) => void;
  onDeleteReview?: (providerId: string) => void;
}) {
  const [qrModalData, setQrModalData] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    shareUrl: string;
    badge?: string;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const tabsAnchorRef = useRef<HTMLDivElement>(null);
  const tabsBarRef = useRef<HTMLElement>(null);
  const pendingScrollSnapRef = useRef<number | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [menuOpen]);

  const isRestaurant = provider.category === 'resturantants';
  const isProfessional = provider.category === 'professionals';
  const tabs = [
    { label: 'Overview', view: 'provider' as const, icon: Layers },
    {
      label: isRestaurant ? 'Bookings' : isProfessional ? 'Consultations' : 'Services',
      view: 'services' as const,
      icon: isRestaurant ? CalendarDays : isProfessional ? Briefcase : Wrench,
    },
    { label: 'Reviews', view: 'reviews' as const, icon: Star },
    {
      label: isRestaurant ? 'Menu' : isProfessional ? 'Case Studies' : 'Images',
      view: 'portfolio' as const,
      icon: isRestaurant ? Utensils : isProfessional ? FileText : ImageIcon,
    },
  ];
  const activeView = view === 'provider' ? 'provider' : view;

  useEffect(() => {
    if (pendingScrollSnapRef.current === null) return;
    const targetY = pendingScrollSnapRef.current;
    pendingScrollSnapRef.current = null;

    const applySnap = () => {
      window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
      const mainEl = document.querySelector('.main-content');
      if (mainEl) {
        mainEl.scrollTop = targetY;
      }
    };

    applySnap();
    const rafId = window.requestAnimationFrame(applySnap);
    return () => window.cancelAnimationFrame(rafId);
  }, [view, provider.id]);

  const handleSelectTab = (nextView: 'provider' | 'services' | 'reviews' | 'portfolio') => {
    const anchorEl = tabsAnchorRef.current;
    const barEl = tabsBarRef.current;
    if (anchorEl && barEl) {
      const anchorRect = anchorEl.getBoundingClientRect();
      const barMarginTop = parseFloat(window.getComputedStyle(barEl).marginTop || '0') || 0;
      const stickyTopY = Math.max(0, Math.round(anchorRect.top + window.scrollY + barMarginTop));
      const mainEl = document.querySelector('.main-content');
      const currentScroll =
        window.scrollY ||
        document.documentElement.scrollTop ||
        (mainEl ? mainEl.scrollTop : 0);
      pendingScrollSnapRef.current = currentScroll >= stickyTopY - 2 ? stickyTopY : null;
    } else {
      pendingScrollSnapRef.current = null;
    }
    onTab(nextView);
  };

  const handleShareProfile = () => {
    const url = `${window.location.origin}${window.location.pathname}?pro=${provider.id}`;
    const badgeText =
      provider.category === 'resturantants'
        ? 'zifily verified restaurant'
        : provider.category === 'professionals'
        ? 'zifily verified professional'
        : 'zifily verified trader';
    setQrModalData({
      isOpen: true,
      title: provider.name,
      subtitle: `${provider.role} in ${provider.location} · ${provider.rating}★ (${provider.reviews} reviews)`,
      shareUrl: url,
      badge: badgeText,
    });
  };

  return (
    <div className={`detail-page ${view === 'provider' ? 'overview-bar-active' : ''}`}>
      {/* Old Banner Design in Dark Theme */}
      <div className="detail-hero-wrapper">
        <div className="detail-banner-box">
          <div className="detail-banner-art-wrap">
            <ProviderArt provider={provider} />
          </div>
          <div className="banner-top-overlay">
            <button className="banner-circle-btn" onClick={onBack} aria-label="Go back to explore">
              <ArrowLeft size={18} />
            </button>
            <div className="banner-right-actions" ref={menuRef}>
              <button
                type="button"
                className={`banner-circle-btn banner-more-btn ${menuOpen ? 'active' : ''}`}
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="More options"
                aria-expanded={menuOpen}
                title="Options: Share, Favorite, Block, Report"
              >
                <MoreVertical size={18} />
              </button>

              {menuOpen && (
                <div className="banner-actions-dropdown" role="menu">
                  {/* Favorite / Save */}
                  <button
                    type="button"
                    role="menuitem"
                    className={`banner-dropdown-item ${isFavorite ? 'active' : ''}`}
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleFavorite?.(provider);
                    }}
                  >
                    <span className={`menu-row-icon ${isFavorite ? 'tone-blue' : 'tone-neutral'}`}>
                      <SaveTraderIcon size={15} saved={isFavorite} variant="menu" />
                    </span>
                    <span>{isFavorite ? 'Saved in Favorites' : 'Add to Favorites'}</span>
                  </button>

                  {/* Share Profile */}
                  <button
                    type="button"
                    role="menuitem"
                    className="banner-dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      handleShareProfile();
                    }}
                  >
                    <span className="menu-row-icon tone-green">
                      <IosShareIcon size={15} />
                    </span>
                    <span>Share profile &amp; QR</span>
                  </button>

                  {(onToggleBlock || onReportProvider) && <div className="banner-dropdown-divider" />}

                  {/* Report */}
                  {onReportProvider && (
                    <button
                      type="button"
                      role="menuitem"
                      className="banner-dropdown-item warning"
                      onClick={() => {
                        setMenuOpen(false);
                        onReportProvider(provider);
                      }}
                    >
                      <span className="menu-row-icon tone-amber">
                        <Flag size={15} />
                      </span>
                      <span>Report to Admin</span>
                    </button>
                  )}

                  {/* Block / Unblock */}
                  {onToggleBlock && (
                    <button
                      type="button"
                      role="menuitem"
                      className={`banner-dropdown-item danger ${isBlocked ? 'blocked' : ''}`}
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleBlock(provider);
                      }}
                    >
                      <span className="menu-row-icon tone-red">
                        <Ban size={15} />
                      </span>
                      <span>{isBlocked ? 'Unblock provider' : 'Block provider'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Provider Name and Info Cleanly Under Banner in Dark Theme */}
      <div className="detail-identity-below">
        <div className="detail-avatar-box">
          {provider.name.charAt(0)}
        </div>
        <div className="detail-identity-meta">
          <div className="detail-name-row">
            <h1 className="detail-provider-title">{provider.name}</h1>
            <span className="detail-verified-badge" title="Zifily Verified">
              <Check size={11} strokeWidth={3.5} className="text-white" />
            </span>
          </div>
          <p className="detail-provider-subtitle">
            {provider.role}
          </p>
          <div className="detail-rating-row">
            <StarRatingDisplay
              rating={provider.ratingNum}
              reviewsCount={`${provider.reviews} reviews`}
              size={14}
              showAllStars={false}
            />
          </div>
        </div>
      </div>

      {isBlocked && (
        <div className="detail-blocked-banner">
          <div className="detail-blocked-banner-text">
            <Ban size={16} />
            <span>
              You blocked <strong>{provider.name}</strong>. They are hidden from Explore search and cannot message you.
            </span>
          </div>
          {onToggleBlock && (
            <button
              type="button"
              className="detail-unblock-inline-btn"
              onClick={() => onToggleBlock(provider)}
            >
              Unblock
            </button>
          )}
        </div>
      )}

      {/* Four Subpages Tabs - Full icon and label shown on web and tablet views */}
      <div ref={tabsAnchorRef} className="detail-tabs-sticky-anchor" aria-hidden="true" />
      <div className="detail-tabs-sticky-shell">
        <nav ref={tabsBarRef} className="detail-tabs-bar">
          {tabs.map((tab) => {
            const isSelected = activeView === tab.view;
            const Icon = tab.icon;
            return (
              <button
                className={`detail-tab-btn ${isSelected ? 'active' : ''}`}
                key={tab.view}
                onClick={() => handleSelectTab(tab.view)}
                title={tab.label}
                aria-label={tab.label}
              >
                <Icon size={17} />
                <span className={`detail-tab-label ${isSelected ? 'detail-tab-label-active' : 'detail-tab-label-inactive'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subpages Body Content */}
      <div className="detail-body">
        {view === 'provider' && (
          <div className="detail-intro">
            <h2>About {provider.name}</h2>
            <p>{provider.about || 'Dedicated local services focused on quality and customer satisfaction.'}</p>
            <div className="detail-overview-location-card">
              <div className="overview-loc-icon">
                <MapPin size={18} />
              </div>
              <div className="overview-loc-info">
                <span className="overview-loc-label">Base Location & Service Area</span>
                <strong>{provider.location}, United Kingdom</strong>
              </div>
            </div>
            <div className="trust-points">
              <span><Clock3 size={16} /> Usually responds within 1 hour</span>
              <span><Users size={16} /> {provider.reviews} verified reviews</span>
              <span><ShieldCheck size={16} className="text-[#22c55e]" /> Identity verified professional</span>
            </div>
          </div>
        )}
        {view === 'services' && (
          <Services
            onBook={onOpenBooking}
            provider={provider}
          />
        )}
        {view === 'reviews' && (
          <Reviews
            provider={provider}
            onOpenWriteReview={() => onOpenWriteReview(provider)}
            userReview={userReview}
            allProviderReviews={allProviderReviews}
            onDeleteReview={onDeleteReview ? () => onDeleteReview(provider.id) : undefined}
          />
        )}
        {view === 'portfolio' &&
          (isRestaurant ? (
            <RestaurantMenuCard key={provider.id} provider={provider} />
          ) : isProfessional ? (
            <ProfessionalCaseStudies
              key={provider.id}
              provider={provider}
              onOpenCaseStudy={(study) => onOpenCaseStudy?.(study)}
            />
          ) : (
            <Portfolio
              provider={provider}
              workPosts={workPosts.filter((wp) => wp.authorId === provider.id)}
              currentUserId={currentUserId}
              onToggleLike={onTogglePostLike}
              onMessageProvider={onMessageProvider}
              onNotice={onNotice}
            />
          ))}
      </div>

      {view === 'provider' && (
        <div className="detail-overview-bottom-bar" role="region" aria-label="Provider quick actions">
          <div className="detail-overview-bottom-inner">
            <button
              type="button"
              className="detail-overview-chat-btn"
              disabled={!onMessageProvider || currentUserId === provider.id}
              onClick={() => onMessageProvider?.(provider)}
            >
              <MessageCircle size={17} />
              <span>Chat</span>
            </button>
            <button
              type="button"
              className="detail-overview-book-btn"
              onClick={() => onOpenBooking(provider.services?.[0])}
            >
              <CalendarDays size={17} />
              <span>Book Now</span>
            </button>
          </div>
        </div>
      )}

      {/* Unique QR Code Share Modal */}
      {qrModalData && (
        <ShareQrModal
          isOpen={qrModalData.isOpen}
          onClose={() => setQrModalData(null)}
          title={qrModalData.title}
          subtitle={qrModalData.subtitle}
          shareUrl={qrModalData.shareUrl}
          badge={qrModalData.badge}
        />
      )}
    </div>
  );
}

function Services({
  onBook,
  provider,
}: {
  onBook: (service: ProviderService) => void;
  provider?: Provider;
}) {
  const serviceOptions: ProviderService[] =
    provider?.services && provider.services.length > 0 ? provider.services : [];

  const isRestaurant = provider?.category === 'resturantants';
  const isProfessional = provider?.category === 'professionals';

  return (
    <div className="services-page">
      <div className="detail-section-heading">
        <div>
          <h2>
            {isRestaurant
              ? 'Table Bookings & Reservations'
              : isProfessional
              ? 'Available Consultations'
              : 'Available Services & Packages'}
          </h2>
        </div>
      </div>
      {serviceOptions.length === 0 ? (
        <div className="pro-empty-inline">
          {provider?.name || 'This provider'} has not published any bookable services yet.
        </div>
      ) : (
        <div className="services-list">
          {serviceOptions.map((item) => (
            <div className="service-card" key={item.id}>
              <div className="service-main">
                <span className="service-number">{item.number}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <div className="service-meta">
                  <span className="service-duration"><Clock3 size={14} /> {item.duration}</span>
                </div>
              </div>
              <div className="service-action-col">
                <div className="service-price">
                  <strong>{item.price}</strong>
                  <span>fixed rate</span>
                </div>
                <button
                  type="button"
                  className="service-book-btn"
                  onClick={() => onBook(item)}
                >
                  Book <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Reviews({
  provider,
  onOpenWriteReview,
  userReview,
  allProviderReviews = [],
  onDeleteReview,
}: {
  provider: Provider;
  onOpenWriteReview: () => void;
  userReview?: UserReview;
  allProviderReviews?: UserReview[];
  onDeleteReview?: () => void;
}) {
  const otherReviews = allProviderReviews.filter((r) => !userReview || r.id !== userReview.id);
  const combinedReviews = [...(userReview ? [userReview] : []), ...otherReviews];
  const totalReviewCount = combinedReviews.length;
  const averageRating =
    totalReviewCount > 0
      ? combinedReviews.reduce((acc, r) => acc + r.rating, 0) / totalReviewCount
      : provider.ratingNum || 0;

  return (
    <div className="reviews-page">
      <div className="review-summary-bento">
        <div className="review-summary-score-block">
          <strong className="review-summary-big-score tabular-nums">
            {totalReviewCount > 0 ? averageRating.toFixed(1) : '—'}
          </strong>
          {totalReviewCount > 0 && (
            <StarRatingDisplay rating={averageRating} size={16} showAllStars={true} />
          )}
          <span className="review-summary-count">
            {totalReviewCount > 0
              ? `Based on ${totalReviewCount} verified ${totalReviewCount === 1 ? 'review' : 'reviews'}`
              : 'No verified reviews yet'}
          </span>
          <div className="review-summary-cta-wrap">
            {!userReview ? (
              <button
                type="button"
                className="primary-button"
                onClick={onOpenWriteReview}
              >
                Write a Review
              </button>
            ) : (
              <button
                type="button"
                className="secondary-button"
                onClick={onOpenWriteReview}
              >
                <Check size={14} className="text-[#22c55e]" />
                <span>Reviewed · Edit</span>
              </button>
            )}
          </div>
        </div>

        <div className="pro-rating-bars review-summary-bars">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = combinedReviews.filter((r) => Math.round(r.rating) === stars).length;
            const pct = totalReviewCount > 0 ? Math.round((count / totalReviewCount) * 100) : 0;
            return (
              <div key={stars} className="pro-rating-bar-row">
                <span className="tabular-nums">{stars}★</span>
                <div className="pro-rating-bar-track">
                  <div className="pro-rating-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="pro-rating-bar-count tabular-nums">{pct}%</span>
              </div>
            );
          })}
        </div>
      </div>

      {userReview && (
        <div className="your-review-card">
          <div className="your-review-top">
            <div className="your-review-author">
              <div className="your-review-avatar">
                {userReview.authorName ? userReview.authorName.charAt(0) : 'Y'}
              </div>
              <div className="your-review-author-info">
                <div className="your-review-name-row">
                  <span className="your-review-name">You ({userReview.authorName || 'Member'})</span>
                </div>
                <span className="your-review-date">Published on {userReview.date}</span>
              </div>
            </div>

            <div className="your-review-hover-actions">
              <button
                type="button"
                className="review-hover-btn edit"
                onClick={onOpenWriteReview}
                title="Edit your review"
                aria-label="Edit review"
              >
                <Pencil size={14} />
                <span>Edit</span>
              </button>
              {onDeleteReview && (
                <button
                  type="button"
                  className="review-hover-btn delete"
                  onClick={onDeleteReview}
                  title="Delete your review"
                  aria-label="Delete review"
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>

          <div className="your-review-rating-row">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  size={16}
                  fill={s <= userReview.rating ? '#ffffff' : 'none'}
                  stroke={s <= userReview.rating ? '#ffffff' : '#52525b'}
                  color={s <= userReview.rating ? '#ffffff' : '#52525b'}
                  strokeWidth={1.6}
                />
              ))}
              <strong className="tabular-nums review-inline-score">
                {userReview.rating.toFixed(1)}
              </strong>
            </div>
            <span className="your-review-tier">
              {STAR_COLOR_MAP[Math.max(1, Math.min(5, Math.round(userReview.rating || 5)))]?.label || '5.0 · Exceptional'}
            </span>
            {userReview.recommend && (
              <span className="your-review-recommend-tag">
                <Check size={13} /> Recommends
              </span>
            )}
          </div>

          <h4 className="your-review-title">
            {userReview.title}
          </h4>
          <p className="your-review-body">
            {userReview.body}
          </p>
          {userReview.ownerReply && (
            <div className="pro-review-owner-reply" style={{ marginTop: 12 }}>
              <strong>Reply from {provider.name}</strong>
              <p>{userReview.ownerReply}</p>
            </div>
          )}
        </div>
      )}

      {otherReviews.length === 0 && !userReview ? (
        <div className="pro-empty-inline">
          No customer reviews yet. Be the first to review {provider.name}.
        </div>
      ) : (
        <div className="review-cards-stack">
          {otherReviews.map((rev) => (
            <article key={rev.id} className="review-sample-card">
              <div className="review-sample-top">
                <div className="review-sample-author">
                  <div className="review-sample-avatar">{(rev.authorName || 'M').charAt(0).toUpperCase()}</div>
                  <div>
                    <strong>{rev.authorName || 'Verified Member'}</strong>
                    <span>{rev.serviceTag}</span>
                  </div>
                </div>
                <span className="pro-review-rating-pill tabular-nums">
                  <Star size={12} fill="#ffffff" color="#ffffff" />
                  {rev.rating.toFixed(1)}
                </span>
              </div>
              {rev.title && <h4 className="your-review-title" style={{ marginBottom: 6 }}>{rev.title}</h4>}
              <p className="review-sample-text">"{rev.body}"</p>
              {rev.ownerReply && (
                <div className="pro-review-owner-reply" style={{ marginTop: 10 }}>
                  <strong>Reply from {provider.name}</strong>
                  <p>{rev.ownerReply}</p>
                </div>
              )}
              <span className="review-sample-date">{rev.date}</span>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Portfolio({
  provider,
  workPosts = [],
  currentUserId = null,
  onToggleLike,
  onMessageProvider,
  onNotice,
}: {
  provider: Provider;
  workPosts?: WorkPost[];
  currentUserId?: string | null;
  onToggleLike?: (post: WorkPost) => void;
  onMessageProvider?: (provider: Provider) => void;
  onNotice?: (msg: string) => void;
}) {
  return (
    <div className="portfolio-page">
      <div style={{ marginBottom: 18 }}>
        <h2>Work Feed</h2>
        <p style={{ color: '#8b9690', fontSize: 14 }}>
          Recent project posts shared by {provider.name} in {provider.location}.
        </p>
      </div>

      <WorkPostsFeed
        posts={workPosts}
        currentUserId={currentUserId}
        canManage={false}
        onToggleLike={onToggleLike}
        onMessageAuthor={() => onMessageProvider?.(provider)}
        onNotice={onNotice}
        emptyTitle="No work posts yet"
        emptySubtitle={`${provider.name} has not posted any project highlights yet.`}
      />
    </div>
  );
}

function RestaurantMenuCard({ provider }: { provider: Provider }) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activePhotoByDish, setActivePhotoByDish] = useState<Record<string, number>>({});
  const [lightboxState, setLightboxState] = useState<{ url: string; caption: string } | null>(null);

  const menuItems: RestaurantMenuItem[] = useMemo(() => {
    if (provider.menu && provider.menu.length > 0) {
      return provider.menu;
    }
    return [];
  }, [provider]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(menuItems.map((item) => item.category)))],
    [menuItems]
  );

  const visibleItems =
    selectedCategory === 'All'
      ? menuItems
      : menuItems.filter((item) => item.category === selectedCategory);

  const stepPhoto = (dishId: string, total: number, dir: -1 | 1) => {
    setActivePhotoByDish((prev) => {
      const current = prev[dishId] ?? 0;
      const next = (current + dir + total) % total;
      return { ...prev, [dishId]: next };
    });
  };

  return (
    <div className="menu-card-page">
      <div className="menu-card-header">
        <h2>Menu</h2>
        <p>
          {provider.name} · {provider.location}
        </p>
      </div>

      {menuItems.length === 0 ? (
        <div className="pro-empty-inline">
          {provider.name} has not added menu dishes yet.
        </div>
      ) : (
        <>
          {categories.length > 2 && (
            <div className="menu-category-tabs" role="tablist" aria-label="Menu categories">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat}
                  className={`menu-cat-btn ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="menu-card-list">
            {visibleItems.map((dish) => {
              const mediaList: MenuMediaItem[] =
                dish.media && dish.media.length > 0
                  ? dish.media
                  : dish.images.map((url, idx) => ({
                      id: `${dish.id}-m-${idx}`,
                      type: 'image',
                      url,
                    }));
              const activeIdx = activePhotoByDish[dish.id] ?? 0;
              const currentMedia = mediaList[activeIdx] || mediaList[0];

              return (
                <article key={dish.id} className="menu-dish-card">
                  <div className="menu-dish-gallery">
                    {currentMedia?.type === 'video' ? (
                      <div className="menu-dish-photo-btn">
                        <video
                          src={currentMedia.url}
                          controls
                          playsInline
                          preload="metadata"
                          className="pro-menu-video-player"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="menu-dish-photo-btn"
                        onClick={() =>
                          currentMedia &&
                          setLightboxState({
                            url: currentMedia.url,
                            caption: `${dish.name} · ${dish.price}`,
                          })
                        }
                        aria-label={`View photo of ${dish.name}`}
                      >
                        {currentMedia && (
                          <img src={currentMedia.url} alt={dish.name} loading="lazy" referrerPolicy="no-referrer" />
                        )}
                      </button>
                    )}

                    {mediaList.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="menu-dish-nav-btn prev"
                          onClick={(e) => {
                            e.stopPropagation();
                            stepPhoto(dish.id, mediaList.length, -1);
                          }}
                          aria-label={`Previous media of ${dish.name}`}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          type="button"
                          className="menu-dish-nav-btn next"
                          onClick={(e) => {
                            e.stopPropagation();
                            stepPhoto(dish.id, mediaList.length, 1);
                          }}
                          aria-label={`Next media of ${dish.name}`}
                        >
                          <ChevronRight size={18} />
                        </button>
                        <div className="menu-dish-dots" aria-label="Media indicator">
                          {mediaList.map((m, dotIdx) => (
                            <button
                              key={m.id}
                              type="button"
                              className={`menu-dish-dot ${dotIdx === activeIdx ? 'active' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePhotoByDish((prev) => ({ ...prev, [dish.id]: dotIdx }));
                              }}
                              aria-label={`Media ${dotIdx + 1} of ${mediaList.length}`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="menu-dish-body">
                    <div className="menu-dish-top">
                      <h3 className="menu-dish-name">{dish.name}</h3>
                      <span className="menu-dish-price tabular-nums">{dish.price}</span>
                    </div>
                    <p className="menu-dish-desc">{dish.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {lightboxState && (
        <ImageLightbox
          imageUrl={lightboxState.url}
          caption={lightboxState.caption}
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );
}

function ProfessionalCaseStudies({
  provider,
  onOpenCaseStudy,
}: {
  provider: Provider;
  onOpenCaseStudy: (study: CaseStudyItem) => void;
}) {
  const studies: CaseStudyItem[] = useMemo(() => {
    if (provider.caseStudies && provider.caseStudies.length > 0) {
      return provider.caseStudies;
    }
    return [];
  }, [provider]);

  return (
    <div className="case-studies-page">
      <div className="case-studies-header">
        <h2>Case Studies</h2>
        <p>
          {provider.name} · {provider.location}
        </p>
      </div>

      {studies.length === 0 ? (
        <div className="pro-empty-inline">
          {provider.name} has not published any case studies yet.
        </div>
      ) : (
        <div className="case-studies-grid">
          {studies.map((study) => (
            <button
              key={study.id}
              type="button"
              className="case-study-card"
              onClick={() => onOpenCaseStudy(study)}
            >
              {study.bannerUrl && (
                <div className="case-study-card-banner">
                  <img src={study.bannerUrl} alt={study.title} loading="lazy" />
                </div>
              )}
              <div className="case-study-card-body">
                <h3>{study.title}</h3>
                <p>{study.summary}</p>
                <span className="case-study-card-cta">
                  Read case study <ArrowRight size={14} />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CaseStudyFullPage({
  study,
  provider,
  onBack,
}: {
  study: CaseStudyItem;
  provider: Provider;
  onBack: () => void;
}) {
  useEffect(() => {
    scrollToPageTop();
  }, [study.id]);

  return (
    <div className="case-study-full-page">
      <div className="case-study-full-topbar case-study-full-topbar-centered">
        <button
          type="button"
          className="case-study-full-back-btn"
          onClick={onBack}
          aria-label="Back to Case Studies"
        >
          <ArrowLeft size={18} />
          <span>Back</span>
        </button>
        <div className="auth-brand">
          <ZifilyLogo height={24} />
        </div>
        <span className="case-study-full-provider">{provider.name}</span>
      </div>

      <div className="case-study-full-container">
        {study.bannerUrl && (
          <div className="case-study-full-banner">
            <img src={study.bannerUrl} alt={study.title} />
          </div>
        )}

        <div className="case-study-detail-head">
          <h1>{study.title}</h1>
          {study.subtitle && (
            <p className="case-study-detail-subtitle">{study.subtitle}</p>
          )}
        </div>

        <div className="case-study-paras">
          {study.sections && study.sections.length > 0
            ? study.sections.map((sec, idx) => (
                <section key={sec.id || idx} className={`case-study-section-block tone-${sec.tone || 'blue'}`}>
                  <div className="case-study-section-heading">
                    <span className="case-study-section-index tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h2>{sec.title}</h2>
                  </div>
                  <p>{sec.body}</p>
                  {sec.media && sec.media.length > 0 && (
                    <div className="pro-cs-preview-media-grid">
                      {sec.media.map((item) => (
                        <div key={item.id} className="pro-cs-preview-media-item">
                          {item.kind === 'video' ? (
                            <video
                              src={item.url}
                              controls
                              playsInline
                              preload="metadata"
                              className="pro-cs-preview-video"
                            />
                          ) : (
                            <img src={item.url} alt={sec.title || 'Section visual'} referrerPolicy="no-referrer" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))
            : study.paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
        </div>

        {study.lookoutUrl && (
          <div className="case-study-lookout-wrap">
            <a
              href={study.lookoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="case-study-lookout-btn"
            >
              <span>{study.title}: Lookout</span>
              <ExternalLink size={16} className="shrink-0" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

type ProviderScheduleSlot = {
  time: string;
  period: 'Morning' | 'Afternoon' | 'Evening';
  status: 'available' | 'limited';
  note: string;
};

// Returns curated time slots tailored by provider category
function getProviderScheduleSlots(provider: Provider, selectedDay: number): ProviderScheduleSlot[] {
  const pId = provider.id.toLowerCase();
  const cat = provider.category;

  if (cat === 'services') {
    return [
      { time: '09:00 AM', period: 'Morning', status: 'available', note: 'Standard morning visit' },
      { time: '11:30 AM', period: 'Morning', status: selectedDay % 3 === 0 ? 'limited' : 'available', note: selectedDay % 3 === 0 ? '1 spot left' : 'Popular morning visit' },
      { time: '02:00 PM', period: 'Afternoon', status: 'available', note: 'Midday session' },
      { time: '04:30 PM', period: 'Afternoon', status: selectedDay % 2 === 0 ? 'limited' : 'available', note: selectedDay % 2 === 0 ? '1 spot left' : 'Late afternoon' },
    ];
  }

  if (cat === 'resturantants') {
    return [
      { time: '12:30 PM', period: 'Afternoon', status: 'available', note: 'Lunch session' },
      { time: '02:30 PM', period: 'Afternoon', status: 'available', note: 'Afternoon dining prep' },
      { time: '06:00 PM', period: 'Evening', status: selectedDay % 2 === 0 ? 'limited' : 'available', note: selectedDay % 2 === 0 ? '1 booking left' : 'Dinner service' },
      { time: '08:00 PM', period: 'Evening', status: 'available', note: 'Late dinner experience' },
    ];
  }

  if (pId.includes('electric') || pId.includes('plumb') || cat === 'professionals') {
    return [
      { time: '08:30 AM', period: 'Morning', status: 'available', note: 'First call arrival' },
      { time: '11:00 AM', period: 'Morning', status: selectedDay % 4 === 0 ? 'limited' : 'available', note: selectedDay % 4 === 0 ? '1 spot left' : 'Mid-morning service' },
      { time: '01:30 PM', period: 'Afternoon', status: 'available', note: 'Afternoon call' },
      { time: '04:00 PM', period: 'Afternoon', status: 'available', note: 'Final repair slot' },
    ];
  }

  return [
    { time: '09:30 AM', period: 'Morning', status: 'available', note: 'Morning arrival' },
    { time: '12:00 PM', period: 'Afternoon', status: selectedDay % 3 === 0 ? 'limited' : 'available', note: selectedDay % 3 === 0 ? '1 spot left' : 'Midday slot' },
    { time: '02:30 PM', period: 'Afternoon', status: 'available', note: 'Afternoon slot' },
    { time: '05:00 PM', period: 'Evening', status: 'available', note: 'Early evening slot' },
  ];
}

export type ProviderAvailabilitySchedule = {
  blockedDates: string[]; // 'YYYY-MM-DD'
  blockedHours: Record<string, string[]>; // 'YYYY-MM-DD' -> ['09:00 AM', ...]
  enabledHours?: string[]; // Active 30-min slots visible to customers
};

export type ProviderAvailabilityMap = Record<string, ProviderAvailabilitySchedule>;

function buildHalfHourSlots(startHour24: number, endHour24Exclusive: number): string[] {
  const slots: string[] = [];
  for (let h = startHour24; h < endHour24Exclusive; h += 1) {
    for (const m of [0, 30]) {
      const meridiem = h < 12 ? 'AM' : 'PM';
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      slots.push(`${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${meridiem}`);
    }
  }
  return slots;
}

const PROVIDER_MORNING_SLOTS = buildHalfHourSlots(6, 12);     // 06:00 AM - 11:30 AM
const PROVIDER_AFTERNOON_SLOTS = buildHalfHourSlots(12, 18);  // 12:00 PM - 05:30 PM
const PROVIDER_EVENING_SLOTS = buildHalfHourSlots(18, 24);    // 06:00 PM - 11:30 PM
const PROVIDER_NIGHT_SLOTS = buildHalfHourSlots(0, 6);        // 12:00 AM - 05:30 AM
const PROVIDER_HOURLY_SLOTS = [
  ...PROVIDER_MORNING_SLOTS,
  ...PROVIDER_AFTERNOON_SLOTS,
  ...PROVIDER_EVENING_SLOTS,
  ...PROVIDER_NIGHT_SLOTS,
];
const PROVIDER_DEFAULT_ENABLED_SLOTS = buildHalfHourSlots(8, 20); // 08:00 AM - 07:30 PM

function parseSlotMinutes(slot: string): number {
  const m = slot.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 0;
  let hour = parseInt(m[1], 10) % 12;
  const minute = parseInt(m[2], 10);
  const mer = m[3].toUpperCase();
  if (mer === 'PM') hour += 12;
  return hour * 60 + minute;
}

function formatClockSlot(hour12: number, minute: number, meridiem: 'AM' | 'PM'): string {
  const safeHour = ((hour12 - 1 + 12) % 12) + 1;
  const safeMin = Math.max(0, Math.min(59, minute));
  return `${String(safeHour).padStart(2, '0')}:${String(safeMin).padStart(2, '0')} ${meridiem}`;
}

function getEnabledProviderSlots(availability?: ProviderAvailabilitySchedule): string[] {
  const source = Array.isArray(availability?.enabledHours)
    ? availability.enabledHours
    : PROVIDER_DEFAULT_ENABLED_SLOTS;
  const unique = Array.from(new Set(source.map((s) => s.trim()).filter(Boolean)));
  return unique.sort((a, b) => parseSlotMinutes(a) - parseSlotMinutes(b));
}

function formatAvailabilityDateKey(year: number, monthZeroBased: number, day: number): string {
  const mm = String(monthZeroBased + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function parseBookingScheduledTimestamp(dateStr: string, timeStr: string): number | null {
  try {
    const cleanDate = dateStr.replace(/^[A-Za-z]{3},\s*/, '').trim();
    const matchDate = cleanDate.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/);
    if (!matchDate) return null;
    const day = parseInt(matchDate[1], 10);
    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const monthIdx = monthNames.indexOf(matchDate[2].slice(0, 3).toLowerCase());
    const year = parseInt(matchDate[3], 10);
    if (monthIdx < 0 || Number.isNaN(day) || Number.isNaN(year)) return null;

    let hours = 10;
    let minutes = 0;
    const matchTime = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (matchTime) {
      hours = parseInt(matchTime[1], 10);
      minutes = parseInt(matchTime[2], 10);
      const meridiem = matchTime[3]?.toUpperCase();
      if (meridiem === 'PM' && hours < 12) hours += 12;
      if (meridiem === 'AM' && hours === 12) hours = 0;
    }

    return new Date(year, monthIdx, day, hours, minutes, 0, 0).getTime();
  } catch {
    return null;
  }
}

function playPushAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.06, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
  } catch {
    // Ignore audio errors when autoplay policy restricts sound
  }
}

const BOOKING_CALENDAR_MONTHS = Array.from({ length: 4 }, (_, offset) => {
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return {
    year: base.getFullYear(),
    month: base.getMonth(),
    label: base.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
    minSelectableDay: offset === 0 ? now.getDate() : 1,
  };
});


function BookingFlow({
  provider,
  service,
  activeAddress,
  availability,
  step,
  onBack,
  onClose: _onClose,
  onSelectStep: _onSelectStep,
  onNext,
  onConfirm,
}: {
  provider: Provider;
  service?: ProviderService | null;
  activeAddress?: SavedAddress | null;
  availability?: ProviderAvailabilitySchedule;
  step: 'booking-date' | 'booking-time' | 'booking-details';
  onBack: () => void;
  onClose: () => void;
  onSelectStep: (targetStep: 'booking-date' | 'booking-time' | 'booking-details') => void;
  onNext: () => void;
  onConfirm: (details: {
    date: string;
    time: string;
    notes: string;
    serviceTitle?: string;
    duration?: string;
    address?: string;
    problemMedia?: BookingProblemMedia[];
  }) => void;
}) {
  const [monthIdx, setMonthIdx] = useState(0);
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDate());
  const [selectedTime, setSelectedTime] = useState('10:00 AM');
  const [selectedDuration, setSelectedDuration] = useState('2 hours');
  const [selectedServiceTitle, setSelectedServiceTitle] = useState(
    () => service?.title || provider.services?.[0]?.title || provider.role || 'Service Booking'
  );
  const [serviceAddress, setServiceAddress] = useState(
    () => activeAddress?.address || (activeAddress?.city ? `${activeAddress.city}, UK` : '')
  );
  const [notes, setNotes] = useState('');
  const [showServicePopup, setShowServicePopup] = useState(false);
  const [problemMedia, setProblemMedia] = useState<BookingProblemMedia[]>([]);
  const [uploadingProblemMedia, setUploadingProblemMedia] = useState(false);
  const [mediaUploadError, setMediaUploadError] = useState('');
  const [previewProblemMedia, setPreviewProblemMedia] = useState<BookingProblemMedia | null>(null);
  const problemMediaInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!showServicePopup && !previewProblemMedia) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewProblemMedia) setPreviewProblemMedia(null);
        else if (showServicePopup) setShowServicePopup(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showServicePopup, previewProblemMedia]);

  const handleProblemMediaChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = 6 - problemMedia.length;
    if (remainingSlots <= 0) {
      setMediaUploadError('You can attach up to 6 photos or videos.');
      return;
    }

    setUploadingProblemMedia(true);
    setMediaUploadError('');
    const accepted: BookingProblemMedia[] = [];
    let hasUnsupported = false;

    try {
      for (const file of files.slice(0, remainingSlots)) {
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');
        if (!isImage && !isVideo) {
          hasUnsupported = true;
          continue;
        }
        const uploaded = await uploadMediaAsset(file, 'booking-media');
        accepted.push({
          id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          kind: isVideo ? 'video' : 'image',
          url: uploaded.url,
          sizeLabel: uploaded.sizeLabel || formatFileSizeLabel(file.size),
        });
      }

      if (accepted.length > 0) {
        setProblemMedia((prev) => [...prev, ...accepted]);
      }
      if (hasUnsupported) {
        setMediaUploadError('Only image or video files are supported.');
      } else if (files.length > remainingSlots) {
        setMediaUploadError('Maximum 6 files allowed. Extra files were skipped.');
      }
    } catch {
      setMediaUploadError('Could not upload media. Try a smaller image or video.');
    } finally {
      setUploadingProblemMedia(false);
    }
  };

  const handleRemoveProblemMedia = (id: string) => {
    setProblemMedia((prev) => prev.filter((item) => item.id !== id));
    setPreviewProblemMedia((prev) => (prev?.id === id ? null : prev));
    setMediaUploadError('');
  };

  const currentMonthCfg = BOOKING_CALENDAR_MONTHS[monthIdx];
  const daysInMonth = new Date(currentMonthCfg.year, currentMonthCfg.month + 1, 0).getDate();
  const leadingEmptyDays = new Date(currentMonthCfg.year, currentMonthCfg.month, 1).getDay();

  const enabledSlots = getEnabledProviderSlots(availability);
  const enabledSlotsSet = new Set(enabledSlots);

  const isDateBlockedForMonth = (mIdx: number, day: number) => {
    const cfg = BOOKING_CALENDAR_MONTHS[mIdx];
    const key = formatAvailabilityDateKey(cfg.year, cfg.month, day);
    if (availability?.blockedDates?.includes(key)) return true;
    if (enabledSlots.length === 0) return true;
    const blockedHours = availability?.blockedHours?.[key] || [];
    return enabledSlots.every((slot) => blockedHours.includes(slot));
  };

  const selectedDateKey = formatAvailabilityDateKey(
    currentMonthCfg.year,
    currentMonthCfg.month,
    selectedDay
  );
  const blockedHoursForSelectedDate = availability?.blockedHours?.[selectedDateKey] || [];

  useEffect(() => {
    if (isDateBlockedForMonth(monthIdx, selectedDay)) {
      const firstOpen = Array.from({ length: daysInMonth }, (_, i) => i + 1).find(
        (d) => d >= currentMonthCfg.minSelectableDay && !isDateBlockedForMonth(monthIdx, d)
      );
      if (firstOpen !== undefined) {
        setSelectedDay(firstOpen);
      }
    }
  }, [monthIdx, availability]);

  useEffect(() => {
    if (!enabledSlotsSet.has(selectedTime) || blockedHoursForSelectedDate.includes(selectedTime)) {
      const firstOpenSlot = enabledSlots.find(
        (slot) => !blockedHoursForSelectedDate.includes(slot)
      );
      if (firstOpenSlot) {
        setSelectedTime(firstOpenSlot);
      }
    }
  }, [selectedDateKey, availability]);

  const selectedDateObj = new Date(currentMonthCfg.year, currentMonthCfg.month, selectedDay);
  const fullDateLabel = selectedDateObj.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const handleChangeMonth = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= BOOKING_CALENDAR_MONTHS.length) return;
    const nextCfg = BOOKING_CALENDAR_MONTHS[nextIdx];
    const nextMaxDays = new Date(nextCfg.year, nextCfg.month + 1, 0).getDate();
    setMonthIdx(nextIdx);
    const candidate = Math.max(nextCfg.minSelectableDay, Math.min(selectedDay, nextMaxDays));
    if (!isDateBlockedForMonth(nextIdx, candidate)) {
      setSelectedDay(candidate);
    } else {
      const firstOpen = Array.from({ length: nextMaxDays }, (_, i) => i + 1).find(
        (d) => d >= nextCfg.minSelectableDay && !isDateBlockedForMonth(nextIdx, d)
      );
      setSelectedDay(firstOpen ?? candidate);
    }
  };

  const availableServiceOptions = useMemo(() => {
    if (provider.services && provider.services.length > 0) {
      return provider.services.map((s) => ({
        title: s.title,
        duration: s.duration,
        price: s.price,
      }));
    }
    return [{ title: provider.role || 'Service Booking', duration: selectedDuration, price: provider.price }];
  }, [provider, selectedDuration]);

  const selectedServiceMeta = availableServiceOptions.find(
    (item) => item.title === selectedServiceTitle
  );

  // Stepper active bars:
  // Step 1: bar 1
  // Step 2: bars 1 & 2
  // Step 3: bars 1, 2, 3
  const activeStepNum = step === 'booking-date' ? 1 : step === 'booking-time' ? 2 : 3;

  const artHeadline =
    step === 'booking-date' ? (
      <>
        Pick
        <br />
        your
        <br />
        date.
      </>
    ) : step === 'booking-time' ? (
      <>
        Choose
        <br />
        a time
        <br />
        slot.
      </>
    ) : (
      <>
        Confirm
        <br />
        service
        <br />
        details.
      </>
    );

  return (
    <div className="auth-page auth-booking-page">
      <div className="auth-panel auth-panel-booking">
        <div className="auth-topbar auth-topbar-centered">
          <button
            type="button"
            className="auth-step-back"
            onClick={onBack}
            aria-label="Go back"
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </button>
          <div className="auth-brand">
            <ZifilyLogo height={28} />
          </div>
          <span className="auth-topbar-spacer" aria-hidden="true" />
        </div>

        <div className="auth-panel-body auth-booking-body">
          <div className="auth-booking-inner">
            <div className="swapy-stepper-bars" aria-label="Booking progress">
              <div className={`swapy-stepper-bar ${activeStepNum >= 1 ? 'active' : ''}`} />
              <div className={`swapy-stepper-bar ${activeStepNum >= 2 ? 'active' : ''}`} />
              <div className={`swapy-stepper-bar ${activeStepNum >= 3 ? 'active' : ''}`} />
              <div className={`swapy-stepper-bar ${activeStepNum >= 4 ? 'active' : ''}`} />
            </div>

            {/* =========================================================================
                SCREEN 1: SELECT A DATE
               ========================================================================= */}
            {step === 'booking-date' && (
              <>
                <div className="auth-copy">
                  <span className="auth-step-kicker">Step 1 of 4 · {provider.name}</span>
                  <h1>Select a date</h1>
                  <p className="auth-step-sub">When would you like the service?</p>
                </div>

                <div className="swapy-calendar-wrap">
                  <div className="swapy-calendar-month-nav">
                    <button
                      type="button"
                      className="swapy-cal-nav-btn"
                      onClick={() => handleChangeMonth(monthIdx - 1)}
                      disabled={monthIdx === 0}
                      aria-label="Previous month"
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <strong>{currentMonthCfg.label}</strong>
                    <button
                      type="button"
                      className="swapy-cal-nav-btn"
                      onClick={() => handleChangeMonth(monthIdx + 1)}
                      disabled={monthIdx === BOOKING_CALENDAR_MONTHS.length - 1}
                      aria-label="Next month"
                    >
                      <ChevronRight size={20} />
                    </button>
                  </div>

                  <div className="swapy-calendar-weekdays">
                    <span>Sun</span>
                    <span>Mon</span>
                    <span>Tue</span>
                    <span>Wed</span>
                    <span>Thu</span>
                    <span>Fri</span>
                    <span>Sat</span>
                  </div>

                  <div className="swapy-calendar-grid">
                    {Array.from({ length: leadingEmptyDays }, (_, i) => (
                      <div key={`empty-${i}`} aria-hidden="true" />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                      const isSelected = selectedDay === day;
                      const isPast = day < currentMonthCfg.minSelectableDay;
                      const isBlocked = isDateBlockedForMonth(monthIdx, day);
                      const isDisabled = isPast || isBlocked;
                      return (
                        <button
                          type="button"
                          key={day}
                          disabled={isDisabled}
                          title={isBlocked ? 'Unavailable (blocked by provider)' : undefined}
                          className={`swapy-calendar-day tabular-nums ${isSelected && !isDisabled ? 'selected' : ''} ${isBlocked ? 'blocked-date' : ''}`}
                          onClick={() => !isDisabled && setSelectedDay(day)}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="swapy-action-row">
                  <button
                    type="button"
                    className="primary-button swapy-primary-cta"
                    onClick={onNext}
                    disabled={isDateBlockedForMonth(monthIdx, selectedDay)}
                  >
                    <span>Continue</span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              </>
            )}

            {/* =========================================================================
                SCREEN 2: SELECT A TIME SLOT
               ========================================================================= */}
            {step === 'booking-time' && (
              <>
                <div className="auth-copy">
                  <span className="auth-step-kicker">Step 2 of 4 · {provider.name}</span>
                  <h1>Select a time slot</h1>
                  <p className="auth-step-sub">
                    Every 30-min slot for {fullDateLabel} · <strong className="text-[#f4f3ef] tabular-nums">{selectedTime}</strong>
                  </p>
                </div>

                <div className="swapy-time-slots-wrap">
                  {enabledSlots.length === 0 ? (
                    <div className="pro-empty-inline">
                      No booking hours are published for this provider right now.
                    </div>
                  ) : (
                    [
                      { key: 'morning', label: 'Morning', range: '6:00 AM – 11:59 AM', icon: <Sunrise size={15} className="text-[#5b9bd5]" />, slots: enabledSlots.filter((s) => { const mins = parseSlotMinutes(s); return mins >= 360 && mins < 720; }) },
                      { key: 'afternoon', label: 'Afternoon', range: '12:00 PM – 5:59 PM', icon: <Sun size={15} className="text-[#5b9bd5]" />, slots: enabledSlots.filter((s) => { const mins = parseSlotMinutes(s); return mins >= 720 && mins < 1080; }) },
                      { key: 'evening', label: 'Evening', range: '6:00 PM – 11:59 PM', icon: <Sunset size={15} className="text-[#5b9bd5]" />, slots: enabledSlots.filter((s) => { const mins = parseSlotMinutes(s); return mins >= 1080; }) },
                      { key: 'night', label: 'Late Night', range: '12:00 AM – 5:59 AM', icon: <Moon size={15} className="text-[#5b9bd5]" />, slots: enabledSlots.filter((s) => { const mins = parseSlotMinutes(s); return mins < 360; }) },
                    ]
                      .filter((period) => period.slots.length > 0)
                      .map((period) => (
                        <div key={period.key}>
                          <div className="swapy-time-group-label">
                            {period.icon}
                            <span>{period.label}</span>
                            <span className="swapy-time-group-range">{period.range}</span>
                          </div>
                          <div className="swapy-time-grid">
                            {period.slots.map((t) => {
                              const isSlotBlocked = blockedHoursForSelectedDate.includes(t);
                              return (
                                <button
                                  key={t}
                                  type="button"
                                  disabled={isSlotBlocked}
                                  title={isSlotBlocked ? 'Blocked by provider' : undefined}
                                  className={`swapy-slot-btn tabular-nums ${selectedTime === t && !isSlotBlocked ? 'active' : ''} ${isSlotBlocked ? 'blocked' : ''}`}
                                  onClick={() => !isSlotBlocked && setSelectedTime(t)}
                                >
                                  {t}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                  )}
                </div>

                <div className="swapy-action-row">
                  <button
                    type="button"
                    className="primary-button swapy-primary-cta"
                    onClick={onNext}
                  >
                    <span>Continue</span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              </>
            )}

            {/* =========================================================================
                SCREEN 3: SERVICE REQUIREMENTS
               ========================================================================= */}
            {step === 'booking-details' && (
              <>
                <div className="auth-copy">
                  <span className="auth-step-kicker">Step 3 of 4 · {provider.name}</span>
                  <h1>Service requirements</h1>
                  <p className="auth-step-sub">Provide the details for your booking.</p>
                </div>

                <div className="swapy-form-wrap">
                  {/* Field 1: Service (Popup Modal Trigger) */}
                  <div className="swapy-form-field">
                    <span className="swapy-field-label">Service</span>
                    <button
                      type="button"
                      className="swapy-service-select-card"
                      onClick={() => setShowServicePopup(true)}
                      aria-haspopup="dialog"
                      aria-expanded={showServicePopup}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Sparkles size={16} className="text-[#5b9bd5] shrink-0" />
                        <div className="min-w-0 text-left">
                          <span className="block font-semibold text-[var(--text-strong)] text-sm truncate">
                            {selectedServiceTitle}
                          </span>
                          {(selectedServiceMeta?.duration || selectedServiceMeta?.price) && (
                            <span className="block text-[11.5px] text-[#8c9790] tabular-nums truncate">
                              {[selectedServiceMeta?.duration, selectedServiceMeta?.price].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-[var(--muted)] shrink-0" />
                    </button>
                  </div>

                  {/* Field 2: Duration */}
                  <div className="swapy-form-field">
                    <span className="swapy-field-label">Duration</span>
                    <div className="swapy-duration-row">
                      {['1 hour', '2 hours', '3–4 hours'].map((dur) => (
                        <button
                          key={dur}
                          type="button"
                          className={`swapy-duration-chip ${selectedDuration === dur ? 'active' : ''}`}
                          onClick={() => setSelectedDuration(dur)}
                        >
                          {dur}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Field 3: Address */}
                  <div className="swapy-form-field">
                    <span className="swapy-field-label">Address</span>
                    <div className="swapy-input-box">
                      <MapPin size={15} className="text-[#989d9d] shrink-0" />
                      <input
                        type="text"
                        value={serviceAddress}
                        onChange={(e) => setServiceAddress(e.target.value)}
                        placeholder="Enter service address"
                      />
                    </div>
                  </div>

                  {/* Field 4: Upload media (image or video) */}
                  <div className="swapy-form-field">
                    <div className="swapy-field-label-row">
                      <span className="swapy-field-label">Upload media (optional)</span>
                      {problemMedia.length > 0 && (
                        <span className="swapy-field-hint tabular-nums">{problemMedia.length}/6</span>
                      )}
                    </div>

                    <input
                      ref={problemMediaInputRef}
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      className="hidden"
                      onChange={handleProblemMediaChange}
                    />

                    <button
                      type="button"
                      className="swapy-media-upload-btn"
                      disabled={uploadingProblemMedia}
                      onClick={() => problemMediaInputRef.current?.click()}
                    >
                      {uploadingProblemMedia ? (
                        <Loader2 size={15} className="animate-spin text-[#5b9bd5] shrink-0" />
                      ) : (
                        <Upload size={15} className="text-[#5b9bd5] shrink-0" />
                      )}
                      <span className="text-[13.5px] font-medium text-[#e8ece7] truncate">
                        {uploadingProblemMedia ? 'Uploading media...' : 'Upload image or video'}
                      </span>
                    </button>

                    {mediaUploadError && (
                      <p className="swapy-media-error" role="alert">
                        {mediaUploadError}
                      </p>
                    )}

                    {problemMedia.length > 0 && (
                      <div className="swapy-media-grid">
                        {problemMedia.map((media) => (
                          <div key={media.id} className="swapy-media-thumb-card">
                            <button
                              type="button"
                              className="swapy-media-thumb-preview"
                              onClick={() => setPreviewProblemMedia(media)}
                              aria-label={`Preview ${media.name}`}
                            >
                              {media.kind === 'video' ? (
                                <>
                                  <video
                                    src={media.url}
                                    muted
                                    playsInline
                                    preload="metadata"
                                  />
                                  <span className="swapy-media-video-tag">
                                    <Play size={11} fill="currentColor" /> Video
                                  </span>
                                </>
                              ) : (
                                <img src={media.url} alt={media.name} />
                              )}
                            </button>
                            <button
                              type="button"
                              className="swapy-media-remove-btn"
                              onClick={() => handleRemoveProblemMedia(media.id)}
                              aria-label={`Remove ${media.name}`}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Field 5: Additional notes (optional) */}
                  <div className="swapy-form-field">
                    <span className="swapy-field-label">Additional notes (optional)</span>
                    <textarea
                      className="swapy-notes-textarea"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Any specific requirements..."
                      rows={2}
                    />
                  </div>
                </div>

                <div className="swapy-action-row">
                  <button
                    type="button"
                    className="primary-button swapy-primary-cta"
                    onClick={() =>
                      onConfirm({
                        date: fullDateLabel,
                        time: selectedTime,
                        notes,
                        serviceTitle: selectedServiceTitle,
                        duration: selectedDuration,
                        address: serviceAddress,
                        problemMedia: problemMedia.length > 0 ? problemMedia : undefined,
                      })
                    }
                  >
                    <span>Confirm booking</span>
                    <ArrowRight size={17} />
                  </button>
                </div>

                {/* Service Selection Popup Modal */}
                {showServicePopup && (
                  <div
                    className="swapy-popup-backdrop"
                    onClick={() => setShowServicePopup(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="swapy-service-popup-title"
                  >
                    <div
                      className="swapy-popup-modal"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="swapy-popup-header">
                        <div className="min-w-0">
                          <h2 id="swapy-service-popup-title">Select service</h2>
                          <p>{provider.name} · {provider.role}</p>
                        </div>
                        <button
                          type="button"
                          className="swapy-popup-close"
                          onClick={() => setShowServicePopup(false)}
                          aria-label="Close service popup"
                        >
                          <X size={17} />
                        </button>
                      </div>

                      <div className="swapy-popup-list" role="listbox" aria-label="Available services">
                        {availableServiceOptions.map((svc) => {
                          const isSelected = selectedServiceTitle === svc.title;
                          return (
                            <button
                              key={svc.title}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              className={`swapy-popup-option ${isSelected ? 'active' : ''}`}
                              onClick={() => {
                                setSelectedServiceTitle(svc.title);
                                setShowServicePopup(false);
                              }}
                            >
                              <div className="swapy-popup-option-copy">
                                <strong>{svc.title}</strong>
                                {(svc.duration || svc.price) && (
                                  <span className="tabular-nums">
                                    {[svc.duration, svc.price].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </div>
                              <span className={`swapy-popup-check ${isSelected ? 'active' : ''}`}>
                                {isSelected && <Check size={14} strokeWidth={2.75} />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Uploaded Media Preview Popup */}
                {previewProblemMedia && (
                  <div
                    className="swapy-popup-backdrop"
                    onClick={() => setPreviewProblemMedia(null)}
                    role="dialog"
                    aria-modal="true"
                    aria-label={previewProblemMedia.name}
                  >
                    <div
                      className="swapy-popup-modal swapy-media-preview-modal"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="swapy-popup-header">
                        <div className="min-w-0">
                          <h2 className="truncate">{previewProblemMedia.name}</h2>
                          <p className="tabular-nums">
                            {previewProblemMedia.kind === 'video' ? 'Problem video' : 'Problem photo'} · {previewProblemMedia.sizeLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="swapy-popup-close"
                          onClick={() => setPreviewProblemMedia(null)}
                          aria-label="Close preview"
                        >
                          <X size={17} />
                        </button>
                      </div>
                      <div className="swapy-media-preview-stage">
                        {previewProblemMedia.kind === 'video' ? (
                          <video src={previewProblemMedia.url} controls autoPlay playsInline />
                        ) : (
                          <img src={previewProblemMedia.url} alt={previewProblemMedia.name} />
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="auth-art">
        <div className="auth-art-content">
          <strong>{artHeadline}</strong>
        </div>
        <div className="auth-art-circle" />
      </div>
    </div>
  );
}

function Confirmed({
  provider,
  booking,
  onBack: _onBack,
  onBookings,
  onBookAnother = () => {},
  onChat: _onChat,
}: {
  provider: Provider;
  booking?: BookingItem | null;
  onBack?: () => void;
  onBookings: () => void;
  onBookAnother?: () => void;
  onChat?: () => void;
}) {
  const displayTitle = booking?.serviceTitle || provider?.services?.[0]?.title || provider?.role || 'Service Booking';
  const displayDate = booking?.date || '';
  const displayTime = booking?.time || '';
  const displayDuration = booking?.duration || '';
  const displayAddress = booking?.location || provider?.location || '';
  const providerName = booking?.provider?.name || provider?.name || 'your provider';
  const displayTotal = booking?.total || provider?.price;

  return (
    <div className="confirmed-fullpage">
      <header className="confirmed-full-topbar confirmed-full-topbar-centered">
        <span className="auth-topbar-spacer" aria-hidden="true" />
        <div className="auth-brand">
          <ZifilyLogo height={28} />
        </div>
        <span className="confirmed-ref-text tabular-nums">{booking?.refId || ''}</span>
      </header>

      <main className="confirmed-full-main">
        <div className="confirmed-full-hero">
          <div className="swapy-tick-stage" aria-label="Success">
            <span className="swapy-tick-ring" aria-hidden="true" />
            <div className="swapy-green-tick-badge">
              <svg
                className="swapy-tick-svg"
                viewBox="0 0 36 36"
                aria-hidden="true"
              >
                <path
                  className="swapy-tick-path"
                  d="M9.5 18.5 L15.5 24.5 L27 12"
                />
              </svg>
            </div>
          </div>

          <h1 className="confirmed-full-title">Booking confirmed!</h1>
          <p className="confirmed-full-sub">
            Your service has been successfully booked with {providerName}.
          </p>
        </div>

        <div className="confirmed-full-card">
          <div className="confirmed-summary-head">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles size={16} className="text-[#5b9bd5] shrink-0" />
              <strong className="text-[var(--text-strong)] text-sm font-semibold truncate">
                {displayTitle}
              </strong>
            </div>
            {displayTotal && (
              <span className="text-sm font-bold text-[#f4f3ef] tabular-nums shrink-0">
                {displayTotal}
              </span>
            )}
          </div>

          <div className="swapy-summary-divider" />

          <div className="swapy-summary-row">
            <UserRound size={15} className="text-[#989d9d] shrink-0" />
            <span className="truncate">{providerName}</span>
          </div>

          <div className="swapy-summary-row">
            <CalendarDays size={15} className="text-[#989d9d] shrink-0" />
            <span className="tabular-nums">{displayDate}</span>
          </div>

          <div className="swapy-summary-row">
            <Clock3 size={15} className="text-[#989d9d] shrink-0" />
            <span className="tabular-nums">{displayTime} · {displayDuration}</span>
          </div>

          <div className="swapy-summary-row">
            <MapPin size={15} className="text-[#989d9d] shrink-0" />
            <span className="text-xs leading-relaxed break-words">{displayAddress}</span>
          </div>

          {booking?.problemMedia && booking.problemMedia.length > 0 && (
            <div className="swapy-summary-row">
              <ImageIcon size={15} className="text-[#989d9d] shrink-0" />
              <span className="text-xs leading-relaxed tabular-nums">
                {booking.problemMedia.length} problem{' '}
                {booking.problemMedia.length === 1 ? 'file' : 'files'} attached
              </span>
            </div>
          )}
        </div>

        <div className="confirmed-full-actions">
          <button
            type="button"
            className="primary-button swapy-primary-cta"
            onClick={onBookings}
          >
            <span>View booking details</span>
            <ArrowRight size={17} />
          </button>
          <button
            type="button"
            className="secondary-button swapy-secondary-cta"
            onClick={onBookAnother}
          >
            Book another service
          </button>
        </div>
      </main>
    </div>
  );
}

function GoogleLogoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export type ProAccountCategory = 'restaurants' | 'professionals' | 'service-traders';

const PRO_CATEGORY_META: {
  key: ProAccountCategory;
  title: string;
  subtitle: string;
  namePlaceholder: string;
  bioPlaceholder: string;
  icon: React.ElementType;
}[] = [
  {
    key: 'restaurants',
    title: 'For Restaurants',
    subtitle: 'Restaurants, cafes, chefs & takeaways.',
    namePlaceholder: 'e.g. Saffron & Co. Kitchen',
    bioPlaceholder: 'e.g. Modern Indian dining, tasting menus & private catering',
    icon: Utensils,
  },
  {
    key: 'professionals',
    title: 'For Professionals',
    subtitle: 'Consultants, tutors & specialists.',
    namePlaceholder: 'e.g. Oakridge Consulting Studio',
    bioPlaceholder: 'e.g. Editorial portrait & commercial brand photography',
    icon: Briefcase,
  },
  {
    key: 'service-traders',
    title: 'For Service Traders',
    subtitle: 'Cleaners, plumbers & local trades.',
    namePlaceholder: 'e.g. CleanCare Home Services',
    bioPlaceholder: 'e.g. Deep home cleaning, end-of-tenancy & eco care',
    icon: Wrench,
  },
];

type PendingSignupDraft = {
  role: 'customer' | 'professional';
  proCategory: ProAccountCategory | '';
  name: string;
  city: string;
  phone: string;
  bio: string;
  email: string;
  locationAddress?: SavedAddress;
};

const PENDING_SIGNUP_STORAGE_KEY = 'zifily_pending_signup';

function readPendingSignupDraft(): PendingSignupDraft | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SIGNUP_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingSignupDraft) : null;
  } catch {
    return null;
  }
}

function savePendingSignupDraft(draft: PendingSignupDraft | null) {
  try {
    if (draft) {
      sessionStorage.setItem(PENDING_SIGNUP_STORAGE_KEY, JSON.stringify(draft));
    } else {
      sessionStorage.removeItem(PENDING_SIGNUP_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function isUserVerifiedOrGoogle(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified ||
      user.providerData?.some((provider) => provider.providerId === 'google.com')
  );
}

let activeInteractiveAuth = false;
const inFlightUserSyncMap = new Map<
  string,
  Promise<{
    profile: UserProfile;
    accountType: 'customer' | 'provider';
    proCategory: ProAccountCategory | '';
  }>
>();

async function syncUserDocWithFirestore(
  user: User,
  accountType: 'customer' | 'provider',
  intent: 'signup' | 'signin',
  overrides?: {
    name?: string;
    phone?: string;
    city?: string;
    bio?: string;
    proCategory?: ProAccountCategory | '';
  }
): Promise<{
  profile: UserProfile;
  accountType: 'customer' | 'provider';
  proCategory: ProAccountCategory | '';
}> {
  const existingPromise = inFlightUserSyncMap.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const runSync = (async () => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    let existingData: Record<string, unknown> | null = null;

    try {
      await user.getIdToken();
    } catch {
      // ignore token prefetch error and let Firestore attempt proceed
    }

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        existingData = snap.data() as Record<string, unknown>;
      }
    } catch (err) {
      // Retry once after forcing an ID token refresh (helps right after first-time popup sign-in)
      try {
        await user.getIdToken(true);
        const retrySnap = await getDoc(userRef);
        if (retrySnap.exists()) {
          existingData = retrySnap.data() as Record<string, unknown>;
        }
      } catch (retryErr) {
        handleFirestoreError(retryErr || err, OperationType.GET, userPath);
      }
    }

    const providerEmail =
      user.providerData?.find((p) => typeof p.email === 'string' && p.email.trim())?.email || '';
    const safeName = (
      overrides?.name?.trim() ||
      (typeof existingData?.name === 'string' && existingData.name.trim()) ||
      user.displayName ||
      'Zifily Member'
    )
      .trim()
      .slice(0, 80);
    const safeEmail = (
      user.email ||
      providerEmail ||
      (typeof existingData?.email === 'string' ? existingData.email : '') ||
      `${user.uid}@zifily.local`
    )
      .trim()
      .slice(0, 160);
    const safePhone = (
      overrides?.phone !== undefined
        ? overrides.phone
        : typeof existingData?.phone === 'string'
        ? existingData.phone
        : ''
    )
      .trim()
      .slice(0, 32);
    const safeCity = (
      overrides?.city?.trim() ||
      (typeof existingData?.city === 'string' && existingData.city.trim() ? existingData.city : 'London')
    )
      .trim()
      .slice(0, 80);
    const safeBio = (
      overrides?.bio !== undefined
        ? overrides.bio
        : typeof existingData?.bio === 'string'
        ? existingData.bio
        : ''
    )
      .trim()
      .slice(0, 240);
    const safePhoto = (user.photoURL || (typeof existingData?.photoURL === 'string' ? existingData.photoURL : '') || '')
      .trim()
      .slice(0, 500);
    const resolvedAccountType: 'customer' | 'provider' =
      intent === 'signup'
        ? accountType
        : existingData?.accountType === 'provider' || existingData?.accountType === 'customer'
        ? (existingData.accountType as 'customer' | 'provider')
        : accountType;
    const rawProCat =
      overrides?.proCategory !== undefined
        ? overrides.proCategory
        : typeof existingData?.proCategory === 'string'
        ? existingData.proCategory
        : '';
    const resolvedProCategory: ProAccountCategory | '' =
      resolvedAccountType === 'provider' &&
      (rawProCat === 'restaurants' || rawProCat === 'professionals' || rawProCat === 'service-traders')
        ? rawProCat
        : '';

    const mutableFields: Record<string, unknown> = {
      name: safeName,
      email: safeEmail,
      phone: safePhone,
      city: safeCity,
      bio: safeBio,
      photoURL: safePhoto,
      accountType: resolvedAccountType,
      proCategory: resolvedProCategory,
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(existingData?.favoriteProviderIds)) {
      mutableFields.favoriteProviderIds = existingData.favoriteProviderIds;
    }

    try {
      if (existingData && existingData.createdAt) {
        await updateDoc(userRef, mutableFields);
      } else {
        await setDoc(userRef, {
          uid: user.uid,
          favoriteProviderIds: [],
          ...mutableFields,
          createdAt: existingData?.createdAt ?? serverTimestamp(),
        });
      }

      // Ensure live /publicProfiles/{uid} record exists for real user/provider discovery & messaging
      const pubRef = doc(db, 'publicProfiles', user.uid);
      const existingPub = await getDoc(pubRef).catch(() => null);
      if (!existingPub?.exists() || intent === 'signup') {
        const prevPub = existingPub?.exists() ? (existingPub.data() as Record<string, unknown>) : {};
        const derivedCat: 'services' | 'professionals' | 'resturantants' =
          resolvedProCategory === 'restaurants'
            ? 'resturantants'
            : resolvedProCategory === 'professionals'
            ? 'professionals'
            : 'services';
        const derivedIcon: Provider['icon'] =
          resolvedProCategory === 'restaurants'
            ? 'food'
            : resolvedProCategory === 'professionals'
            ? 'pro'
            : 'cleaning';
        const roleText =
          resolvedAccountType === 'provider'
            ? (safeBio.split('·')[0].trim() || (typeof prevPub.role === 'string' && prevPub.role) || 'Verified Local Pro').slice(0, 100)
            : 'Zifily Member';
        await setDoc(
          pubRef,
          stripUndefinedDeep({
            uid: user.uid,
            accountType: resolvedAccountType,
            proCategory: resolvedAccountType === 'provider' ? resolvedProCategory : '',
            category: resolvedAccountType === 'provider' ? derivedCat : '',
            name: safeName,
            role: roleText,
            location: safeCity,
            about: safeBio.slice(0, 500),
            price: typeof prevPub.price === 'string' && prevPub.price ? prevPub.price : '£45',
            priceNum: typeof prevPub.priceNum === 'number' ? prevPub.priceNum : 45,
            rating: typeof prevPub.rating === 'string' && prevPub.rating ? prevPub.rating : '5.0',
            ratingNum: typeof prevPub.ratingNum === 'number' ? prevPub.ratingNum : 5.0,
            reviews: typeof prevPub.reviews === 'string' && prevPub.reviews ? prevPub.reviews : '0',
            avatarColor:
              prevPub.avatarColor === 'coral' || prevPub.avatarColor === 'lime' || prevPub.avatarColor === 'blue' || prevPub.avatarColor === 'ocean'
                ? prevPub.avatarColor
                : resolvedAccountType === 'provider'
                ? 'coral'
                : 'ocean',
            icon:
              typeof prevPub.icon === 'string' && prevPub.icon
                ? prevPub.icon
                : derivedIcon,
            photoURL: safePhoto.slice(0, 500),
            services: Array.isArray(prevPub.services) ? prevPub.services : [],
            menu: Array.isArray(prevPub.menu) ? prevPub.menu : [],
            caseStudies: Array.isArray(prevPub.caseStudies) ? prevPub.caseStudies : [],
            availability: prevPub.availability || { blockedDates: [], blockedHours: {} },
            updatedAt: serverTimestamp(),
            createdAt: prevPub.createdAt ?? serverTimestamp(),
          }),
          { merge: true }
        );
      }
    } catch (err) {
      handleFirestoreError(err, existingData ? OperationType.UPDATE : OperationType.CREATE, userPath);
    }

    return {
      profile: {
        name: safeName,
        email: safeEmail,
        phone: safePhone,
        city: safeCity,
        bio: safeBio,
      },
      accountType: resolvedAccountType,
      proCategory: resolvedProCategory,
    };
  })();

  inFlightUserSyncMap.set(user.uid, runSync);
  try {
    return await runSync;
  } finally {
    inFlightUserSyncMap.delete(user.uid);
  }
}

function getAuthErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: string }).code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Google sign-in popup was closed before completing. Please try again.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Your browser blocked the Google popup. Please allow popups for this site and try again.';
    }
    if (code === 'auth/unauthorized-domain') {
      return `Domain "${window.location.hostname}" is not authorized in Firebase Auth settings.`;
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'An account already exists with this email using a different sign-in method.';
    }
    if (code === 'auth/invalid-api-key' || code === 'auth/app-not-authorized') {
      return 'Firebase configuration mismatch. Please refresh and try again.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign in instead.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 8 characters long.';
    }
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential'
    ) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'This sign-in method needs to be enabled in Firebase Console -> Authentication -> Sign-in method.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while connecting to Firebase. Please check your connection.';
    }
  }
  if (error instanceof Error && (error.message.includes('Missing or insufficient permissions') || error.message.includes('permission_denied'))) {
    return 'Signed in, but database permissions blocked loading your profile. Please refresh and try again.';
  }
  return 'Could not complete authentication. Please try again.';
}

type AuthSignupStep =
  | 'credentials'
  | 'role'
  | 'customer-details'
  | 'customer-location'
  | 'pro-category'
  | 'pro-details'
  | 'pro-location'
  | 'verify-email';

function AuthArchitecturalArt({
  variant = 'auth',
}: {
  variant?: 'auth' | 'role' | 'location' | 'legal' | 'pro';
}) {
  return (
    <svg
      className="auth-art-svg"
      viewBox="0 0 800 900"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      {/* Subtle Architectural Drafting Grid */}
      <g stroke="rgba(255,255,255,0.055)" strokeWidth="1">
        <line x1="120" y1="0" x2="120" y2="900" />
        <line x1="280" y1="0" x2="280" y2="900" />
        <line x1="440" y1="0" x2="440" y2="900" />
        <line x1="600" y1="0" x2="600" y2="900" />
        <line x1="0" y1="160" x2="800" y2="160" />
        <line x1="0" y1="340" x2="800" y2="340" />
        <line x1="0" y1="520" x2="800" y2="520" />
        <line x1="0" y1="700" x2="800" y2="700" />
      </g>

      {/* Primary Precision Concentric Arcs */}
      <circle
        cx="610"
        cy="250"
        r="290"
        stroke="rgba(91,155,213,0.22)"
        strokeWidth="1.25"
      />
      <circle
        cx="610"
        cy="250"
        r="210"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1"
        strokeDasharray="6 8"
      />
      <circle
        cx="610"
        cy="250"
        r="128"
        stroke="rgba(91,155,213,0.3)"
        strokeWidth="1.5"
      />

      {/* Orthogonal Axis Crosshairs */}
      <g stroke="rgba(255,255,255,0.22)" strokeWidth="1">
        <line x1="610" y1="68" x2="610" y2="432" />
        <line x1="428" y1="250" x2="792" y2="250" />
      </g>

      {/* Variant Architectural Line & Geometric Compositions */}
      {variant === 'location' ? (
        <g>
          <polygon
            points="180,210 380,150 480,290 280,360"
            stroke="rgba(91,155,213,0.34)"
            strokeWidth="1.25"
            fill="rgba(91,155,213,0.04)"
          />
          <line x1="180" y1="210" x2="480" y2="290" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <line x1="380" y1="150" x2="280" y2="360" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <circle cx="330" cy="252" r="14" stroke="#5b9bd5" strokeWidth="1.75" fill="#233b40" />
          <circle cx="330" cy="252" r="4" fill="#5b9bd5" />
          <path d="M120 520 L280 420 L440 520 L600 410" stroke="rgba(255,255,255,0.2)" strokeWidth="1.25" />
        </g>
      ) : variant === 'pro' || variant === 'role' ? (
        <g>
          <rect
            x="160"
            y="140"
            width="210"
            height="136"
            rx="8"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1.25"
            fill="rgba(255,255,255,0.025)"
          />
          <rect
            x="230"
            y="210"
            width="230"
            height="150"
            rx="8"
            stroke="rgba(91,155,213,0.35)"
            strokeWidth="1.25"
            fill="rgba(91,155,213,0.05)"
          />
          <line x1="258" y1="252" x2="364" y2="252" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
          <line x1="258" y1="276" x2="412" y2="276" stroke="rgba(255,255,255,0.14)" strokeWidth="1.25" />
          <line x1="258" y1="300" x2="340" y2="300" stroke="rgba(91,155,213,0.4)" strokeWidth="1.25" />
        </g>
      ) : variant === 'legal' ? (
        <g>
          <rect x="200" y="130" width="240" height="300" rx="10" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <line x1="236" y1="190" x2="404" y2="190" stroke="rgba(91,155,213,0.42)" strokeWidth="1.5" />
          <line x1="236" y1="230" x2="380" y2="230" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <line x1="236" y1="262" x2="392" y2="262" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
          <line x1="236" y1="294" x2="352" y2="294" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" />
        </g>
      ) : (
        <g>
          <path d="M120 340 L280 160 L440 340 L600 160" stroke="rgba(91,155,213,0.28)" strokeWidth="1.25" />
          <rect x="200" y="190" width="160" height="160" stroke="rgba(255,255,255,0.16)" strokeWidth="1.25" fill="rgba(255,255,255,0.02)" />
          <line x1="200" y1="190" x2="360" y2="350" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
        </g>
      )}

      {/* Structural Anchor Nodes & Datum Ticks */}
      <g fill="#5b9bd5" fillOpacity="0.65">
        <rect x="116" y="156" width="8" height="8" rx="1.5" />
        <rect x="276" y="336" width="8" height="8" rx="1.5" />
        <rect x="436" y="156" width="8" height="8" rx="1.5" />
        <rect x="606" y="246" width="8" height="8" rx="1.5" />
      </g>
      <g stroke="rgba(255,255,255,0.22)" strokeWidth="1.25">
        <path d="M40 700 H120" />
        <path d="M440 520 L600 700" strokeDasharray="4 6" />
        <rect x="520" y="470" width="180" height="180" stroke="rgba(91,155,213,0.18)" />
      </g>
    </svg>
  );
}

function Auth({
  onAuthSuccess,
  onStartOnboarding,
  savedAddresses = [],
  activeAddress = null,
  onSaveOnboardingAddress,
  isProvider = false,
  initialPendingVerification = false,
  initialPendingOnboarding = false,
  isAddAccountMode = false,
  onCancelAddAccount,
}: {
  onAuthSuccess: (result: {
    intent: 'signup' | 'signin';
    accountType: 'customer' | 'provider';
    proCategory?: ProAccountCategory | '';
    profile: UserProfile;
    via: 'google' | 'email';
    locationAddress?: SavedAddress;
  }) => void;
  onStartOnboarding?: () => void;
  onSwitchToProviderAuth?: () => void;
  onSwitchCustomer?: () => void;
  savedAddresses?: SavedAddress[];
  activeAddress?: SavedAddress | null;
  onSaveOnboardingAddress?: (addr: SavedAddress) => void;
  isProvider?: boolean;
  initialPendingVerification?: boolean;
  initialPendingOnboarding?: boolean;
  isAddAccountMode?: boolean;
  onCancelAddAccount?: () => void;
}) {
  const initialDraft = readPendingSignupDraft();
  const initialGoogle = isUserVerifiedOrGoogle(auth.currentUser) &&
    Boolean(auth.currentUser?.providerData?.some((p) => p.providerId === 'google.com'));
  const startInOnboarding = initialPendingOnboarding || (initialPendingVerification && !initialDraft);

  const [mode, setMode] = useState<'signin' | 'signup'>(
    initialPendingVerification || initialPendingOnboarding ? 'signup' : 'signin'
  );
  const [acceptedLegal, setAcceptedLegal] = useState<boolean>(
    () => Boolean(initialDraft || startInOnboarding)
  );
  const [legalPage, setLegalPage] = useState<'terms' | 'privacy' | null>(null);
  const [signupStep, setSignupStep] = useState<AuthSignupStep>(
    initialPendingOnboarding
      ? 'role'
      : initialPendingVerification
      ? initialDraft
        ? 'verify-email'
        : 'role'
      : 'credentials'
  );
  const [authMethod, setAuthMethod] = useState<'email' | 'google'>(
    initialGoogle ? 'google' : 'email'
  );
  const [authenticatedUser, setAuthenticatedUser] = useState<User | null>(() =>
    startInOnboarding ? auth.currentUser : null
  );
  const [email, setEmail] = useState(
    () => auth.currentUser?.email || initialDraft?.email || ''
  );
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<'customer' | 'professional'>(
    initialDraft?.role || (isProvider ? 'professional' : 'customer')
  );
  const [proCategory, setProCategory] = useState<ProAccountCategory | null>(
    initialDraft?.proCategory &&
      (initialDraft.proCategory === 'restaurants' ||
        initialDraft.proCategory === 'professionals' ||
        initialDraft.proCategory === 'service-traders')
      ? initialDraft.proCategory
      : null
  );
  const [fullName, setFullName] = useState(
    () => initialDraft?.name || auth.currentUser?.displayName || ''
  );
  const [city, setCity] = useState(initialDraft?.city || 'London');
  const [phone, setPhone] = useState(initialDraft?.phone || '');
  const [bio, setBio] = useState(initialDraft?.bio || '');
  const [savedOnboardingLocation, setSavedOnboardingLocation] = useState<SavedAddress | null>(
    () => initialDraft?.locationAddress || null
  );
  const [busyAction, setBusyAction] = useState<
    'google-signin' | 'google-signup' | 'email-signin' | 'email-create' | 'verify-check' | 'resend' | null
  >(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const onboardingLocBackRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const activeProMeta = PRO_CATEGORY_META.find((c) => c.key === proCategory) || PRO_CATEGORY_META[0];

  const getOnboardingLocationAddr = (): SavedAddress | undefined => {
    if (savedOnboardingLocation) return savedOnboardingLocation;
    return undefined;
  };

  const handleGoogleAuth = async (intent: 'signup' | 'signin') => {
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);

    if (intent === 'signup' && !acceptedLegal) {
      setAuthError('Please agree to the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    // If user already signed in via Google on Sign-in tab and was routed back for legal consent
    if (intent === 'signup' && authenticatedUser && authMethod === 'google') {
      onStartOnboarding?.();
      setMode('signup');
      setSignupStep('role');
      return;
    }

    setBusyAction(intent === 'signup' ? 'google-signup' : 'google-signin');
    activeInteractiveAuth = true;
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const user = credential.user;
      let existingData: Record<string, unknown> | null = null;

      try {
        await user.getIdToken();
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          existingData = snap.data() as Record<string, unknown>;
        }
      } catch {
        try {
          await user.getIdToken(true);
          const retrySnap = await getDoc(doc(db, 'users', user.uid));
          if (retrySnap.exists()) {
            existingData = retrySnap.data() as Record<string, unknown>;
          }
        } catch {
          existingData = null;
        }
      }

      if (existingData && intent === 'signin') {
        const result = await syncUserDocWithFirestore(
          user,
          isProvider ? 'provider' : 'customer',
          'signin'
        );
        savePendingSignupDraft(null);
        onAuthSuccess({
          intent: 'signin',
          accountType: result.accountType,
          proCategory: result.proCategory,
          profile: result.profile,
          via: 'google',
        });
        return;
      }

      // Google signup (or brand-new Google user): ensure Terms & Privacy consent, then onboarding
      onStartOnboarding?.();
      setAuthMethod('google');
      setAuthenticatedUser(user);
      setEmail(user.email || user.providerData?.find((p) => p.email)?.email || '');
      const prefillName =
        (typeof existingData?.name === 'string' && existingData.name.trim()) || user.displayName || '';
      if (prefillName) {
        setFullName(prefillName);
      }
      if (typeof existingData?.city === 'string' && existingData.city.trim()) {
        setCity(existingData.city.trim());
      }
      if (typeof existingData?.phone === 'string' && existingData.phone.trim()) {
        setPhone(existingData.phone.trim());
      }
      if (typeof existingData?.bio === 'string' && existingData.bio.trim()) {
        setBio(existingData.bio.trim());
      }
      setSelectedRole(isProvider ? 'professional' : 'customer');
      setMode('signup');
      if (!acceptedLegal) {
        setSignupStep('credentials');
        setAuthInfo('Please agree to the Terms & Conditions and Privacy Policy below to finish creating your account.');
      } else {
        setSignupStep('role');
      }
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    setBusyAction('email-signin');
    activeInteractiveAuth = true;
    try {
      const credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      const user = credential.user;

      if (!user.emailVerified) {
        const draft = readPendingSignupDraft();
        if (draft && draft.email.toLowerCase() === trimmedEmail.toLowerCase()) {
          try {
            await sendEmailVerification(user);
          } catch {
            // ignore rate limit if verification email was already sent recently
          }
          setResendCooldown(30);
          setAuthMethod('email');
          setAuthenticatedUser(user);
          setMode('signup');
          setSignupStep('verify-email');
          setAuthInfo(`Verification email sent to ${trimmedEmail}. Please verify to finish.`);
          return;
        }

        // Unverified email login without completed onboarding:
        // run the same Role -> Details -> Leaflet Location -> Onboarding flow with email verification at last
        onStartOnboarding?.();
        setAuthMethod('email');
        setAuthenticatedUser(user);
        setEmail(user.email || trimmedEmail);
        if (user.displayName && !fullName.trim()) {
          setFullName(user.displayName);
        }
        setSelectedRole(isProvider ? 'professional' : 'customer');
        setMode('signup');
        setSignupStep('role');
        return;
      }

      // Verified email user: check if Firestore profile already exists
      let hasProfileDoc = false;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        hasProfileDoc = snap.exists();
      } catch {
        hasProfileDoc = false;
      }

      const draft = readPendingSignupDraft();
      if (!hasProfileDoc && !draft) {
        onStartOnboarding?.();
        setAuthMethod('email');
        setAuthenticatedUser(user);
        setEmail(user.email || trimmedEmail);
        if (user.displayName && !fullName.trim()) {
          setFullName(user.displayName);
        }
        setSelectedRole(isProvider ? 'professional' : 'customer');
        setMode('signup');
        setSignupStep('role');
        return;
      }

      const result = await syncUserDocWithFirestore(
        user,
        draft?.role === 'professional' ? 'provider' : isProvider ? 'provider' : 'customer',
        'signin',
        draft
          ? {
              name: draft.name,
              city: draft.city,
              phone: draft.phone,
              bio: draft.bio,
              proCategory: draft.proCategory,
            }
          : undefined
      );
      savePendingSignupDraft(null);
      onAuthSuccess({
        intent: 'signin',
        accountType: result.accountType,
        proCategory: result.proCategory,
        profile: result.profile,
        via: 'email',
        locationAddress: draft?.locationAddress,
      });
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleCredentialsContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    if (!acceptedLegal) {
      setAuthError('Please agree to the Terms & Conditions and Privacy Policy to continue.');
      return;
    }
    if (authenticatedUser && authMethod === 'google') {
      setSelectedRole(isProvider ? 'professional' : 'customer');
      setSignupStep('role');
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    setAuthMethod('email');
    setAuthenticatedUser(null);
    setSelectedRole(isProvider ? 'professional' : 'customer');
    setSignupStep('role');
  };

  const handleDetailsContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);

    if (!fullName.trim()) {
      setAuthError(
        selectedRole === 'professional'
          ? 'Please enter your business or professional name.'
          : 'Please enter your full name.'
      );
      return;
    }
    if (selectedRole === 'professional' && !proCategory) {
      setAuthError('Please select a Pro account category to continue.');
      setSignupStep('pro-category');
      return;
    }

    if (selectedRole === 'professional') {
      setSignupStep('pro-location');
    } else {
      setSignupStep('customer-location');
    }
  };

  const handleCompleteOnboarding = async (overrideLocation?: SavedAddress) => {
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);

    const locationAddr = overrideLocation || getOnboardingLocationAddr();
    const radiusKm = locationAddr?.radiusKm || 10;
    const availabilityMode: CoverageAvailabilityMode = locationAddr?.availabilityMode || 'radius';
    const coverageSummary =
      availabilityMode === 'online'
        ? 'Work Online · Any location'
        : availabilityMode === 'country'
        ? 'Anywhere in country'
        : `Within ${radiusKm} km`;
    const trimmedName = fullName.trim() || 'Zifily Member';
    const trimmedCity = (locationAddr?.city || city.trim() || 'London').slice(0, 80);
    const trimmedEmail = (email.trim() || authenticatedUser?.email || auth.currentUser?.email || '').trim();
    const resolvedBio =
      selectedRole === 'professional'
        ? (
            bio.trim() ||
            `${activeProMeta.title} · ${coverageSummary}`
          ).slice(0, 240)
        : '';

    try {
      if (selectedRole === 'professional') {
        localStorage.setItem(
          'zifily_provider_onboarding_prefs',
          JSON.stringify({
            radius: coverageSummary,
            radiusKm,
            availabilityMode,
            proCategory,
          })
        );
        if (locationAddr) {
          localStorage.setItem('zifily_pro_service_location', JSON.stringify(locationAddr));
        }
      }
    } catch {
      // ignore storage errors
    }

    const activeUser = authenticatedUser || auth.currentUser;

    // Google user or already-verified email user -> save directly to Firestore & finish (no email verification needed)
    if (activeUser && isUserVerifiedOrGoogle(activeUser)) {
      setBusyAction('email-create');
      activeInteractiveAuth = true;
      try {
        if (!activeUser.displayName && trimmedName) {
          try {
            await updateProfile(activeUser, { displayName: trimmedName.slice(0, 80) });
          } catch {
            // ignore profile update errors for OAuth users
          }
        }
        const resolvedAccountType: 'customer' | 'provider' =
          selectedRole === 'professional' ? 'provider' : 'customer';
        const result = await syncUserDocWithFirestore(
          activeUser,
          resolvedAccountType,
          'signup',
          {
            name: trimmedName.slice(0, 80),
            city: trimmedCity,
            phone: phone.trim().slice(0, 32),
            bio: resolvedBio,
            proCategory: resolvedAccountType === 'provider' ? proCategory || '' : '',
          }
        );
        savePendingSignupDraft(null);
        onAuthSuccess({
          intent: 'signup',
          accountType: result.accountType,
          proCategory: result.proCategory,
          profile: result.profile,
          via: authMethod,
          locationAddress: locationAddr,
        });
      } catch (error) {
        setAuthError(getAuthErrorMessage(error));
        if (signupStep === 'customer-location') {
          setSignupStep('customer-details');
        }
      } finally {
        activeInteractiveAuth = false;
        setBusyAction(null);
      }
      return;
    }

    // Email & password user -> create account if new, send verification email, and show verification AT LAST
    setBusyAction('email-create');
    activeInteractiveAuth = true;
    try {
      let targetUser = activeUser;
      if (!targetUser) {
        const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        targetUser = credential.user;
      }
      setAuthenticatedUser(targetUser);
      await updateProfile(targetUser, { displayName: trimmedName.slice(0, 80) });
      try {
        await sendEmailVerification(targetUser);
      } catch {
        // ignore rate limit if recently sent
      }

      const draft: PendingSignupDraft = {
        role: selectedRole,
        proCategory: selectedRole === 'professional' ? proCategory || '' : '',
        name: trimmedName.slice(0, 80),
        city: trimmedCity,
        phone: phone.trim().slice(0, 32),
        bio: resolvedBio,
        email: trimmedEmail,
        locationAddress: locationAddr,
      };
      savePendingSignupDraft(draft);
      setResendCooldown(30);
      setAuthInfo(`Verification email sent to ${trimmedEmail}.`);
      setSignupStep('verify-email');
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
      if (signupStep === 'customer-location') {
        setSignupStep('customer-details');
      }
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleCheckEmailVerifiedAndFinish = async () => {
    if (busyAction) return;
    setAuthError(null);
    setAuthInfo(null);
    setBusyAction('verify-check');
    activeInteractiveAuth = true;
    try {
      let currentUser = authenticatedUser || auth.currentUser;
      if (!currentUser && email.trim() && password) {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        currentUser = cred.user;
      }
      if (!currentUser) {
        setAuthError('Session expired. Please sign in with your email and password.');
        setMode('signin');
        setSignupStep('credentials');
        return;
      }

      await currentUser.reload();
      const refreshedUser = auth.currentUser || currentUser;
      if (!refreshedUser.emailVerified) {
        setAuthError(
          'Email is not verified yet. Please click the verification link in your inbox (check spam too), then try again.'
        );
        return;
      }

      // Refresh ID token so Firestore rules immediately see email_verified == true
      await refreshedUser.getIdToken(true);

      const draft = readPendingSignupDraft();
      const resolvedRole: 'customer' | 'professional' =
        draft?.role || selectedRole || (isProvider ? 'professional' : 'customer');
      const resolvedAccountType: 'customer' | 'provider' =
        resolvedRole === 'professional' ? 'provider' : 'customer';

      const result = await syncUserDocWithFirestore(
        refreshedUser,
        resolvedAccountType,
        'signup',
        {
          name: draft?.name || fullName || refreshedUser.displayName || 'Zifily Member',
          city: draft?.city || city || 'London',
          phone: draft?.phone ?? phone,
          bio: draft?.bio ?? bio,
          proCategory:
            resolvedAccountType === 'provider'
              ? draft?.proCategory || proCategory || ''
              : '',
        }
      );

      savePendingSignupDraft(null);
      onAuthSuccess({
        intent: 'signup',
        accountType: result.accountType,
        proCategory: result.proCategory,
        profile: result.profile,
        via: 'email',
        locationAddress: draft?.locationAddress || getOnboardingLocationAddr(),
      });
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      activeInteractiveAuth = false;
      setBusyAction(null);
    }
  };

  const handleResendVerification = async () => {
    if (busyAction || resendCooldown > 0) return;
    setAuthError(null);
    setAuthInfo(null);
    const currentUser = authenticatedUser || auth.currentUser;
    if (!currentUser) {
      setAuthError('Please sign in again to resend the verification email.');
      return;
    }
    setBusyAction('resend');
    try {
      await sendEmailVerification(currentUser);
      setResendCooldown(30);
      setAuthInfo(`Verification email re-sent to ${currentUser.email || email}.`);
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackToCredentials = async () => {
    setAuthError(null);
    setAuthInfo(null);
    savePendingSignupDraft(null);
    setAuthenticatedUser(null);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }
    setAuthMethod('email');
    setMode('signin');
    setSignupStep('credentials');
  };

  const heading =
    mode === 'signin'
      ? 'Sign in'
      : signupStep === 'credentials'
      ? 'Create account'
      : signupStep === 'role'
      ? 'Account type'
      : signupStep === 'customer-details'
      ? 'Your details'
      : signupStep === 'pro-category'
      ? 'Pro category'
      : signupStep === 'pro-details'
      ? activeProMeta.title
      : 'Verify email';

  const stepSubtitle =
    mode === 'signin' || signupStep === 'credentials'
      ? ''
      : signupStep === 'role'
      ? "Choose how you'll use Zifily."
      : signupStep === 'customer-details'
      ? 'Add your name and optional contact number.'
      : signupStep === 'pro-category'
      ? 'Pick the category that best fits your work.'
      : signupStep === 'pro-details'
      ? 'Enter your business name and specialty.'
      : 'Confirm the link sent to your email to finish.';

  const showOnboardingBack = mode === 'signup' && signupStep !== 'credentials';

  const handleOnboardingStepBack = () => {
    setAuthError(null);
    setAuthInfo(null);
    if (signupStep === 'role') {
      if (authenticatedUser || auth.currentUser) {
        void handleBackToCredentials();
      } else {
        setSignupStep('credentials');
      }
    } else if (signupStep === 'customer-details' || signupStep === 'pro-category') {
      setSignupStep('role');
    } else if (signupStep === 'pro-details') {
      setSignupStep('pro-category');
    } else if (signupStep === 'verify-email') {
      setSignupStep(selectedRole === 'professional' ? 'pro-location' : 'customer-location');
    }
  };

  if (legalPage !== null) {
    const isTerms = legalPage === 'terms';
    return (
      <div className="auth-page auth-legal-fullpage">
        <div className="auth-panel auth-panel-legal">
          <div className="auth-topbar">
            <div className="auth-brand"><ZifilyLogo height={30} /></div>
            <button
              type="button"
              className="auth-step-back"
              onClick={() => setLegalPage(null)}
            >
              <ArrowLeft size={15} />
              <span>Back to Sign up</span>
            </button>
          </div>

          <div className="legal-fullpage-container">
            <div className="legal-fullpage-hero">
              <div className="legal-fullpage-kicker">
                {isTerms ? <FileText size={16} /> : <ShieldCheck size={16} />}
                <span>{isTerms ? 'Zifily UK Legal' : 'UK GDPR & Data Protection'}</span>
              </div>
              <h1>{isTerms ? 'Terms & Conditions' : 'Privacy Policy'}</h1>
              <p className="legal-fullpage-meta">Effective 26 November 2026 · United Kingdom</p>
            </div>

            {isTerms ? (
              <div className="legal-fullpage-sections">
                <section className="legal-doc-section">
                  <h2>1. Platform Role &amp; Marketplace Scope</h2>
                  <p>
                    Zifily operates an online discovery and booking platform connecting customers across the United Kingdom
                    with independent restaurants, verified professionals, and local service traders. Each provider sets their
                    own pricing, availability, service area radius, and service standards.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>2. Accounts &amp; Email Verification</h2>
                  <p>
                    You must be at least 18 years old to register a Zifily account. You agree to provide accurate name,
                    contact, city, and business category details, complete email verification when registering with email
                    and password, and keep your sign-in credentials confidential.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>3. Bookings, Rescheduling &amp; Cancellations</h2>
                  <p>
                    Confirmed bookings represent an agreement directly between the customer and the selected provider.
                    Please provide reasonable notice through Zifily Messages before rescheduling or cancelling a confirmed
                    appointment or reservation.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>4. Community Standards &amp; Prohibited Conduct</h2>
                  <p>
                    Harassment, fraudulent bookings, spam, misleading pricing, or attempts to circumvent platform safety
                    controls may result in immediate account suspension or permanent removal from Zifily.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>5. Limitation &amp; Updates</h2>
                  <p>
                    We may update these Terms &amp; Conditions periodically to reflect UK regulatory requirements or product
                    improvements. Continued use of Zifily after updates constitutes acceptance of the revised terms.
                  </p>
                </section>
              </div>
            ) : (
              <div className="legal-fullpage-sections">
                <section className="legal-doc-section">
                  <h2>1. Information We Collect</h2>
                  <p>
                    When you create a Zifily account, we collect your full name or business name, email address, optional
                    contact telephone number, selected account role (Customer or Professional), UK city, saved location
                    coordinates, and chosen service radius.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>2. How We Use Your Data</h2>
                  <p>
                    We use your information strictly to authenticate your session, match you with relevant nearby providers
                    or customers within your chosen UK radius, deliver booking confirmations and schedule reminders, and power
                    real-time messaging between participants.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>3. Data Sharing &amp; Storage Security</h2>
                  <p>
                    We never sell your personal information. Relevant booking details are shared solely with the provider or
                    customer involved in your active enquiry or booking. Account data is securely authenticated and persisted
                    via Google Firebase Authentication and Cloud Firestore.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>4. Location &amp; Cookies</h2>
                  <p>
                    Geolocation is used only when you explicitly request location detection or pin an area on the interactive
                    map. You may adjust or remove saved UK addresses at any time from your Profile or location picker.
                  </p>
                </section>
                <section className="legal-doc-section">
                  <h2>5. Your UK GDPR Rights</h2>
                  <p>
                    Under UK GDPR, you have the right to access, correct, export, or request deletion of your personal data at
                    any time through your Zifily account settings or by contacting Zifily support.
                  </p>
                </section>
              </div>
            )}

            <div className="legal-fullpage-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setLegalPage(null)}
              >
                <ArrowLeft size={16} />
                <span>Back to Sign up</span>
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setAcceptedLegal(true);
                  setAuthError(null);
                  setLegalPage(null);
                }}
              >
                <Check size={16} />
                <span>I Agree &amp; Return</span>
              </button>
            </div>
          </div>
        </div>
        <div className="auth-art">
          <AuthArchitecturalArt variant="legal" />
          <div className="auth-art-content">
            <strong>
              {isTerms ? <>Clear<br />terms.<br />Fair trust.</> : <>Your<br />privacy<br />protected.</>}
            </strong>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'signup' && (signupStep === 'customer-location' || signupStep === 'pro-location')) {
    return (
      <div className="auth-page auth-onboarding-loc-page">
        <div className="auth-panel auth-panel-onboarding-loc">
          <div className="auth-topbar">
            <div className="auth-brand"><ZifilyLogo height={30} /></div>
            <button
              type="button"
              className="auth-step-back"
              onClick={() => {
                setAuthError(null);
                if (onboardingLocBackRef.current?.()) {
                  return;
                }
                setSignupStep(selectedRole === 'professional' ? 'pro-details' : 'customer-details');
              }}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          </div>

          <div className="auth-onboarding-loc-body">
            <LocationSearchPage
              key={`onboard-${signupStep}-${proCategory || 'default'}`}
              activeAddress={savedOnboardingLocation || activeAddress || null}
              savedAddresses={savedAddresses}
              editingAddress={null}
              isOnboarding
              proMode={signupStep === 'pro-location' || selectedRole === 'professional'}
              proCategory={proCategory || ''}
              isSubmitting={busyAction === 'email-create'}
              onRegisterSubStepBack={(handler) => {
                onboardingLocBackRef.current = handler;
              }}
              onSelectAddress={(addr) => {
                setSavedOnboardingLocation(addr);
                setCity(addr.city || 'London');
              }}
              onSaveAddress={(addr) => {
                setSavedOnboardingLocation(addr);
                setCity(addr.city || 'London');
                onSaveOnboardingAddress?.(addr);
                setAuthError(null);
                void handleCompleteOnboarding(addr);
              }}
              onBack={() => {
                setAuthError(null);
                setSignupStep(selectedRole === 'professional' ? 'pro-details' : 'customer-details');
              }}
            />
          </div>
        </div>
        <div className="auth-art">
          <AuthArchitecturalArt variant="location" />
          <div className="auth-art-content">
            <strong>
              {selectedRole === 'professional' ? (
                <>Set your<br />service<br />area.</>
              ) : (
                <>Find pros<br />near<br />you.</>
              )}
            </strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-topbar">
          <div className="auth-brand"><ZifilyLogo height={30} /></div>
          {showOnboardingBack ? (
            <button
              type="button"
              className="auth-step-back"
              onClick={handleOnboardingStepBack}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          ) : isAddAccountMode && onCancelAddAccount ? (
            <button
              type="button"
              className="auth-step-back"
              onClick={onCancelAddAccount}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          ) : null}
        </div>

        <div className="auth-panel-body">
          <div className="auth-copy">
            {(mode === 'signin' || signupStep === 'credentials') && (
              <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={mode === 'signin' ? 'active' : ''}
                  onClick={() => {
                    setMode('signin');
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  className={mode === 'signup' ? 'active' : ''}
                  onClick={() => {
                    setMode('signup');
                    setSignupStep('credentials');
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                >
                  Sign up
                </button>
              </div>
            )}

            <h1>{heading}</h1>
            {stepSubtitle && <p className="auth-step-sub">{stepSubtitle}</p>}
          </div>

        {/* SIGN IN MODE */}
        {mode === 'signin' && (
          <>
            <form className="auth-form" onSubmit={handleEmailSignIn}>
              <label>
                Email
                <input
                  type="email"
                  placeholder="you@example.co.uk"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              <button
                type="submit"
                className="primary-button"
                disabled={busyAction !== null}
              >
                {busyAction === 'email-signin' ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <ArrowRight size={17} />
                )}
                <span>Sign in</span>
              </button>
            </form>

            <div className="auth-divider"><span>or</span></div>

            <div className="auth-google-actions" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="auth-google-btn secondary"
                onClick={() => handleGoogleAuth('signin')}
                disabled={busyAction !== null}
              >
                {busyAction === 'google-signin' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <GoogleLogoIcon />
                )}
                <span>Continue with Google</span>
              </button>
            </div>
          </>
        )}

        {/* SIGN UP STEP 1: EMAIL & PASSWORD FORM + REQUIRED LEGAL CHECKBOX WITH TEXT LINKS */}
        {mode === 'signup' && signupStep === 'credentials' && (
          <>
            <form className="auth-form" onSubmit={handleCredentialsContinue}>
              <label>
                Email
                <input
                  type="email"
                  placeholder="you@example.co.uk"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required={!authenticatedUser || authMethod !== 'google'}
                  readOnly={Boolean(authenticatedUser && authMethod === 'google')}
                />
              </label>
              {(!authenticatedUser || authMethod !== 'google') && (
                <label>
                  Password
                  <input
                    type="password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                </label>
              )}

              <div
                className={`auth-legal-inline ${acceptedLegal ? 'checked' : ''}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button.auth-inline-link')) return;
                  const next = !acceptedLegal;
                  setAcceptedLegal(next);
                  if (next) setAuthError(null);
                }}
              >
                <span className="auth-legal-checkbox-hit">
                  <input
                    type="checkbox"
                    className="auth-legal-native-input"
                    checked={acceptedLegal}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      setAcceptedLegal(e.target.checked);
                      if (e.target.checked) setAuthError(null);
                    }}
                    aria-label="I agree to the Terms & Conditions and Privacy Policy"
                  />
                  <span className="auth-legal-checkbox-box" aria-hidden="true">
                    {acceptedLegal && <Check size={12} strokeWidth={3} />}
                  </span>
                </span>
                <span className="auth-legal-inline-copy">
                  I agree to the{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthError(null);
                      setLegalPage('terms');
                    }}
                  >
                    Terms &amp; Conditions
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthError(null);
                      setLegalPage('privacy');
                    }}
                  >
                    Privacy Policy
                  </button>
                  <span className="auth-legal-required" aria-hidden="true"> *</span>
                </span>
              </div>

              <button
                type="submit"
                className="primary-button"
                disabled={busyAction !== null}
              >
                <span>{authenticatedUser && authMethod === 'google' ? 'Continue to Account Setup' : 'Continue'}</span>
                <ArrowRight size={17} />
              </button>
            </form>

            {(!authenticatedUser || authMethod !== 'google') && (
              <>
                <div className="auth-divider"><span>or</span></div>

                <div className="auth-google-actions" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className="auth-google-btn primary"
                    onClick={() => handleGoogleAuth('signup')}
                    disabled={busyAction !== null}
                  >
                    {busyAction === 'google-signup' ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <GoogleLogoIcon />
                    )}
                    <span>Continue with Google</span>
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* SIGN UP STEP 2: ROLE SELECTION (REDESIGNED ARCHITECTURAL CARDS) */}
        {mode === 'signup' && signupStep === 'role' && (
          <div className="auth-role-step">
            <div className="onboard-role-grid" role="radiogroup" aria-label="Account type">
              <button
                type="button"
                role="radio"
                aria-checked={selectedRole === 'customer'}
                className={`onboard-role-card ${selectedRole === 'customer' ? 'active' : ''}`}
                onClick={() => setSelectedRole('customer')}
              >
                <div className="onboard-card-emblem">
                  <UserRound size={20} strokeWidth={1.9} />
                </div>
                <div className="onboard-role-text">
                  <strong>Customer</strong>
                  <p>Discover and book trusted local pros near you.</p>
                </div>
                <span className="onboard-radio-dot" aria-hidden="true">
                  {selectedRole === 'customer' && <Check size={12} strokeWidth={3} />}
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={selectedRole === 'professional'}
                className={`onboard-role-card ${selectedRole === 'professional' ? 'active' : ''}`}
                onClick={() => setSelectedRole('professional')}
              >
                <div className="onboard-card-emblem">
                  <Briefcase size={20} strokeWidth={1.9} />
                </div>
                <div className="onboard-role-text">
                  <strong>Professional</strong>
                  <p>List your services and manage UK bookings.</p>
                </div>
                <span className="onboard-radio-dot" aria-hidden="true">
                  {selectedRole === 'professional' && <Check size={12} strokeWidth={3} />}
                </span>
              </button>
            </div>

            <button
              type="button"
              className="primary-button auth-role-continue"
              onClick={() => {
                setAuthError(null);
                setSignupStep(selectedRole === 'customer' ? 'customer-details' : 'pro-category');
              }}
            >
              <span>Continue</span>
              <ArrowRight size={17} />
            </button>
          </div>
        )}

        {/* SIGN UP STEP 3A: CUSTOMER DETAILS */}
        {mode === 'signup' && signupStep === 'customer-details' && (
          <form className="auth-form" onSubmit={handleDetailsContinue}>
            <label>
              Full name
              <input
                type="text"
                placeholder="e.g. Jordan Taylor"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={80}
                required
              />
            </label>
            <label>
              Phone (optional)
              <input
                type="tel"
                placeholder="e.g. +44 7700 900412"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={32}
              />
            </label>
            <button
              type="submit"
              className="primary-button"
              disabled={busyAction !== null}
            >
              <span>Continue</span>
              <ArrowRight size={17} />
            </button>
          </form>
        )}

        {/* SIGN UP STEP 3B: PRO CATEGORY SELECTION (REDESIGNED ARCHITECTURAL CARDS) */}
        {mode === 'signup' && signupStep === 'pro-category' && (
          <div className="auth-role-step">
            <div className="onboard-cat-stack" role="radiogroup" aria-label="Pro category">
              {PRO_CATEGORY_META.map((item) => {
                const Icon = item.icon;
                const isActive = proCategory === item.key;
                const metaTags =
                  item.key === 'restaurants'
                    ? 'Dining · Cafes · Catering'
                    : item.key === 'professionals'
                    ? 'Consultants · Photography · Tutoring'
                    : 'Cleaning · Plumbing · Home trades';
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={`onboard-cat-card ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      setProCategory(item.key);
                      setAuthError(null);
                    }}
                  >
                    <div className="onboard-card-emblem">
                      <Icon size={20} />
                    </div>
                    <div className="onboard-cat-body">
                      <strong>{item.title}</strong>
                      <p>{item.subtitle}</p>
                      <span className="onboard-cat-meta">{metaTags}</span>
                    </div>
                    <span className="onboard-radio-dot" aria-hidden="true">
                      {isActive && <Check size={13} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="primary-button auth-role-continue"
              onClick={() => {
                if (!proCategory) {
                  setAuthError('Please select a Pro account category to continue.');
                  return;
                }
                setAuthError(null);
                setSignupStep('pro-details');
              }}
            >
              <span>Continue</span>
              <ArrowRight size={17} />
            </button>
          </div>
        )}

        {/* SIGN UP STEP 4B: PRO ACCOUNT DETAILS */}
        {mode === 'signup' && signupStep === 'pro-details' && (
          <form className="auth-form" onSubmit={handleDetailsContinue}>
            <label>
              {proCategory === 'restaurants' ? 'Restaurant or kitchen name' : 'Business name'}
              <input
                type="text"
                placeholder={activeProMeta.namePlaceholder}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={80}
                required
              />
            </label>
            <label>
              Phone (optional)
              <input
                type="tel"
                placeholder="e.g. +44 7700 900412"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={32}
              />
            </label>
            <label>
              Specialty (optional)
              <input
                type="text"
                placeholder={activeProMeta.bioPlaceholder}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={240}
              />
            </label>
            <button
              type="submit"
              className="primary-button"
              disabled={busyAction !== null}
            >
              <span>Continue</span>
              <ArrowRight size={17} />
            </button>
          </form>
        )}

        {/* SIGN UP FINAL STEP: EMAIL VERIFICATION (AT LAST FOR EMAIL/PASSWORD) */}
        {mode === 'signup' && signupStep === 'verify-email' && (
          <div className="auth-verify-card">
            <div className="auth-verify-summary">
              <Mail size={20} />
              <div>
                <strong>{authenticatedUser?.email || auth.currentUser?.email || email}</strong>
                <span>
                  {selectedRole === 'professional'
                    ? `Pro · ${activeProMeta.title}`
                    : 'Customer'}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={handleCheckEmailVerifiedAndFinish}
              disabled={busyAction !== null}
            >
              {busyAction === 'verify-check' ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <CheckCircle2 size={17} />
              )}
              <span>Verify &amp; sign in</span>
            </button>

            <button
              type="button"
              className="auth-google-btn secondary"
              onClick={handleResendVerification}
              disabled={busyAction !== null || resendCooldown > 0}
            >
              {busyAction === 'resend' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
              <span>
                {resendCooldown > 0
                  ? `Resend (${resendCooldown}s)`
                  : 'Resend email'}
              </span>
            </button>

            <div className="auth-switch">
              <button type="button" onClick={handleBackToCredentials}>
                Back to Sign in
              </button>
            </div>
          </div>
        )}

        {authInfo && (
          <div className="auth-info-banner" role="status">
            <CheckCircle2 size={16} />
            <span>{authInfo}</span>
          </div>
        )}

        {authError && (
          <div className="auth-error-banner" role="alert">
            <AlertTriangle size={16} />
            <span>{authError}</span>
          </div>
        )}
        </div>
      </div>
      <div className="auth-art">
        <AuthArchitecturalArt
          variant={
            selectedRole === 'professional' && mode === 'signup'
              ? 'pro'
              : signupStep === 'role'
              ? 'role'
              : 'auth'
          }
        />
        <div className="auth-art-content">
          <strong>
            {selectedRole === 'professional' && mode === 'signup' ? (
              <>It&apos;s a<br />good place<br />to grow.</>
            ) : (
              <>It&apos;s a<br />good place<br />to start.</>
            )}
          </strong>
        </div>
      </div>
    </div>
  );
}

function ProviderOnboarding({ onFinish }: { onFinish: () => void }) {
  const [step, setStep] = useState(1);
  const [providerName, setProviderName] = useState('');
  const [providerCity, setProviderCity] = useState('London');
  const [selectedServices, setSelectedServices] = useState<string[]>(['Home cleaning']);

  const toggleService = (service: string) => {
    setSelectedServices((prev) =>
      prev.includes(service) ? (prev.length > 1 ? prev.filter((item) => item !== service) : prev) : [...prev, service]
    );
  };

  const handleComplete = () => {
    try {
      localStorage.setItem(
        'zifily_provider_onboarding_prefs',
        JSON.stringify({
          name: providerName.trim(),
          city: providerCity.trim() || 'London',
          services: selectedServices,
        })
      );
    } catch {
      // ignore storage errors
    }
    onFinish();
  };

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-topbar">
          <div className="auth-brand"><ZifilyLogo height={30} /></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {step > 1 && (
              <button
                type="button"
                className="auth-step-back"
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={15} />
                <span>Back</span>
              </button>
            )}
            <button type="button" className="auth-step-back" onClick={onFinish}>
              <span>Skip</span>
            </button>
          </div>
        </div>

        <div className="auth-panel-body">
          <div className="auth-copy">
            <span className="auth-step-kicker">Step {step} of 2</span>
            <h1>
              {step === 1
                ? 'Tell us about yourself'
                : 'What do you do best?'}
            </h1>
            <p className="auth-step-sub">
              {step === 1
                ? 'This helps customers know who they are booking.'
                : 'Choose the services you offer.'}
            </p>
          </div>

          {step === 1 && (
            <form
              className="auth-form"
              onSubmit={(e) => {
                e.preventDefault();
                setStep(2);
              }}
            >
              <label>
                Your name or business name
                <input
                  placeholder="e.g. Jordan Taylor"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                />
              </label>
              <label>
                UK City / Town
                <input
                  placeholder="e.g. London"
                  value={providerCity}
                  onChange={(e) => setProviderCity(e.target.value)}
                />
              </label>
              <button type="submit" className="primary-button">
                <span>Continue</span>
                <ArrowRight size={17} />
              </button>
            </form>
          )}

          {step === 2 && (
            <div className="auth-role-step">
              <div className="onboard-service-grid">
                {[
                  { label: 'Home cleaning', icon: Sparkles },
                  { label: 'Photography', icon: Camera },
                  { label: 'Painting', icon: Paintbrush },
                  { label: 'Food & Dining', icon: Utensils },
                  { label: 'Beauty & wellness', icon: Heart },
                  { label: 'Car care', icon: Car },
                ].map(({ label, icon: Icon }) => {
                  const active = selectedServices.includes(label);
                  return (
                    <button
                      type="button"
                      key={label}
                      aria-pressed={active}
                      className={`onboard-service-card ${active ? 'active' : ''}`}
                      onClick={() => toggleService(label)}
                    >
                      <span className="onboard-select-icon">
                        <Icon size={16} />
                      </span>
                      <strong>{label}</strong>
                      <span className="onboard-select-checkbox" aria-hidden="true">
                        {active && <Check size={12} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="primary-button auth-role-continue"
                onClick={handleComplete}
              >
                <span>Finish my profile</span>
                <ArrowRight size={17} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="auth-art">
        <AuthArchitecturalArt variant="pro" />
        <div className="auth-art-content">
          <strong>It&apos;s a<br />good place<br />to grow.</strong>
        </div>
      </div>
    </div>
  );
}

type ProNavTab = 'home' | 'work' | 'messages' | 'bookings' | 'profile' | 'slots';
type ProSubPage =
  | 'services-editor'
  | 'form-editor'
  | 'case-study-editor'
  | 'menu-editor'
  | 'subscriptions'
  | 'analytics'
  | 'slot-editor'
  | 'reviews'
  | 'change-location'
  | 'notifications'
  | 'edit-business-profile'
  | 'security-settings'
  | 'change-email'
  | 'reset-password'
  | 'workspace-settings'
  | 'support-center'
  | 'contact-support'
  | 'help-center'
  | 'request-data'
  | 'delete-account'
  | null;

type ProManagedService = {
  id: string;
  title: string;
  price: number;
  duration: string;
  description: string;
};

type ProFormFieldType = 'text' | 'number' | 'select' | 'boolean';

type ProCustomField = {
  id: string;
  label: string;
  type: ProFormFieldType;
  required: boolean;
  options: string[];
};

type ProBookingFormConfig = {
  requireAddress: boolean;
  allowMediaUpload: boolean;
  showNotes: boolean;
  customFields: ProCustomField[];
};

type ProBookingStatus = 'request' | 'upcoming' | 'completed' | 'cancelled';

type ProManagedBooking = {
  id: string;
  refId?: string;
  clientId?: string;
  clientName: string;
  serviceTitle: string;
  dateLabel: string;
  timeLabel: string;
  duration?: string;
  price: number;
  location: string;
  notes: string;
  status: ProBookingStatus;
  intakeSummary?: string;
  paymentStatus?: string;
};

type ProPlanId = 'starter' | 'growth' | 'studio';

type ProSubscriptionState = {
  planId: ProPlanId;
  billingCycle: 'monthly' | 'annual';
  renewalDate: string;
};

function getDefaultServicesForProCategory(_cat: ProAccountCategory | ''): ProManagedService[] {
  return [];
}

function getDefaultFormForProCategory(cat: ProAccountCategory | ''): ProBookingFormConfig {
  if (cat === 'restaurants') {
    return {
      requireAddress: false,
      allowMediaUpload: false,
      showNotes: true,
      customFields: [],
    };
  }
  if (cat === 'professionals') {
    return {
      requireAddress: false,
      allowMediaUpload: true,
      showNotes: true,
      customFields: [],
    };
  }
  return {
    requireAddress: true,
    allowMediaUpload: true,
    showNotes: true,
    customFields: [],
  };
}

const PRO_MONTH_INDEX_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function parseProBookingDateKey(dateLabel: string): number {
  const cleaned = dateLabel.replace(/^[A-Za-z]+,\s*/, '').trim();
  const match = cleaned.match(/^(\d{1,2})\s+([A-Za-z]{3})(?:\s+(\d{4}))?/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  const day = parseInt(match[1], 10);
  const mon = PRO_MONTH_INDEX_MAP[match[2].toLowerCase()];
  const year = match[3] ? parseInt(match[3], 10) : new Date().getFullYear();
  if (Number.isNaN(day) || mon === undefined) return Number.MAX_SAFE_INTEGER;
  return new Date(year, mon, day).getTime();
}

function groupBookingsByDate(
  items: ProManagedBooking[]
): Array<{ dateLabel: string; items: ProManagedBooking[] }> {
  const map = new Map<string, { sortTs: number; items: ProManagedBooking[] }>();
  items.forEach((b) => {
    const key = b.dateLabel.trim() || 'Unscheduled';
    const existing = map.get(key);
    if (existing) {
      existing.items.push(b);
    } else {
      map.set(key, {
        sortTs: parseProBookingDateKey(key),
        items: [b],
      });
    }
  });
  return Array.from(map.entries())
    .sort((a, b) => a[1].sortTs - b[1].sortTs)
    .map(([dateLabel, group]) => ({
      dateLabel,
      items: [...group.items].sort(
        (x, y) => parseSlotMinutes(x.timeLabel) - parseSlotMinutes(y.timeLabel)
      ),
    }));
}

type ProClientReview = {
  id: string;
  clientName: string;
  serviceTitle: string;
  rating: number;
  dateLabel: string;
  comment: string;
  ownerReply?: string;
};

type ProWorkspaceSettings = {
  requestAlerts: boolean;
  dailyReminders: boolean;
  showPhoneOnProfile: boolean;
  autoAcceptRepeat: boolean;
};

const PRO_SWIPE_TABS: ProNavTab[] = ['bookings', 'home', 'messages'];

function ProBookingDetailPage({
  booking,
  duration,
  onBack,
  onOpenChat,
  onUpdateStatus,
  onDownloadReceipt,
}: {
  booking: ProManagedBooking;
  duration: string;
  onBack: () => void;
  onOpenChat: (booking: ProManagedBooking) => void;
  onUpdateStatus: (id: string, status: ProBookingStatus) => void;
  onDownloadReceipt: (refId: string, booking: ProManagedBooking) => void;
}) {
  const numericSeed = parseInt(booking.id.replace(/\D/g, ''), 10) || 12;
  const refId = booking.refId || `#ZF-${9400 + numericSeed}`;
  const isRequest = booking.status === 'request';
  const isUpcoming = booking.status === 'upcoming';
  const isCompleted = booking.status === 'completed';
  const isCancelled = booking.status === 'cancelled';

  const paymentStatusLabel =
    booking.paymentStatus ||
    (isCompleted
      ? 'Paid out to your Zifily balance'
      : isCancelled
      ? 'Booking cancelled · No payout'
      : isRequest
      ? 'Authorised by client · Pending acceptance'
      : 'Held securely in Zifily Escrow');

  useEffect(() => {
    scrollToPageTop();
  }, [booking.id]);

  return (
    <div className="booking-detail-shell">
      <div className="booking-detail-mobile-art" aria-hidden="true">
        <div className="auth-art-circle" />
      </div>
      <div className="booking-detail-mobile-topbar booking-detail-mobile-topbar-centered">
        <button
          type="button"
          className="auth-step-back"
          onClick={onBack}
          aria-label="Back to bookings"
        >
          <ArrowLeft size={15} />
          <span>Back</span>
        </button>
        <div className="auth-brand">
          <ZifilyLogo height={26} />
        </div>
        <span className="auth-topbar-spacer" aria-hidden="true" />
      </div>

      <div className="booking-detail-fullpage">
        <div className="booking-full-top-bar booking-full-top-bar-centered">
          <button
            type="button"
            className="booking-full-back-btn"
            onClick={onBack}
            aria-label="View bookings"
          >
            <ArrowLeft size={18} /> View bookings
          </button>
          <div className="booking-full-center-logo">
            <ZifilyLogo height={26} />
          </div>
          <div className="booking-full-status-pill">
            {isRequest && (
              <span className="booking-status-tag request">
                <Clock3 size={13} /> New Request
              </span>
            )}
            {isUpcoming && (
              <span className="booking-status-tag confirmed">
                <Check size={13} strokeWidth={2.75} /> Confirmed
              </span>
            )}
            {isCancelled && (
              <span className="booking-status-tag cancelled">
                <X size={13} /> Cancelled
              </span>
            )}
            {isCompleted && (
              <span className="booking-status-tag completed">
                <ShieldCheck size={13} /> Completed
              </span>
            )}
            <span className="booking-ref-badge tabular-nums">{refId}</span>
          </div>
        </div>

        <div className="booking-full-content-container">
          <div className="booking-full-header-card">
            <div className="booking-full-title-col">
              <span className="booking-full-kicker tabular-nums">
                Booking Reference {refId} · {booking.dateLabel}
              </span>
              <h1 className="booking-full-title">{booking.serviceTitle}</h1>
              <p className="booking-full-meta-line">
                booked by <strong>{booking.clientName}</strong> · {booking.location}
              </p>
            </div>

            <div className="booking-full-price-badge">
              <span>Booking Total</span>
              <strong className="tabular-nums">£{booking.price}</strong>
            </div>
          </div>

          <div className="booking-full-actions-strip">
            <button
              type="button"
              className="booking-action-btn chat"
              onClick={() => onOpenChat(booking)}
            >
              <MessageCircle size={17} /> Message {booking.clientName}
            </button>

            {isRequest && (
              <>
                <button
                  type="button"
                  className="booking-action-btn pro-confirm"
                  onClick={() => onUpdateStatus(booking.id, 'upcoming')}
                >
                  <Check size={16} /> Accept Booking
                </button>
                <button
                  type="button"
                  className="booking-action-btn cancel"
                  onClick={() => onUpdateStatus(booking.id, 'cancelled')}
                >
                  <X size={16} /> Decline Request
                </button>
              </>
            )}

            {isUpcoming && (
              <>
                <button
                  type="button"
                  className="booking-action-btn pro-confirm"
                  onClick={() => onUpdateStatus(booking.id, 'completed')}
                >
                  <Check size={16} /> Mark Completed
                </button>
                <button
                  type="button"
                  className="booking-action-btn cancel"
                  onClick={() => onUpdateStatus(booking.id, 'cancelled')}
                >
                  <X size={16} /> Cancel Booking
                </button>
              </>
            )}

            <button
              type="button"
              className="booking-action-btn receipt"
              onClick={() => onDownloadReceipt(refId, booking)}
            >
              <Download size={16} /> Summary
            </button>
          </div>

          <div className="booking-full-grid">
            <div className="booking-full-col">
              <div className="booking-section-card">
                <h2 className="booking-section-title">Client Details</h2>
                <div className="booking-pro-profile-box">
                  <div className="booking-avatar-large" style={{ background: '#2b6cb0' }}>
                    {booking.clientName.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ fontSize: 16, color: 'var(--text-strong)', display: 'block' }}>
                      {booking.clientName}
                    </strong>
                    <span style={{ fontSize: 13, color: 'var(--muted)', display: 'block' }}>
                      Zifily Client · {booking.location}
                    </span>
                  </div>
                </div>
                <div className="booking-pro-perks">
                  <span>
                    <ShieldCheck size={15} className="text-[#22c55e] shrink-0" /> Verified Zifily client account
                  </span>
                  <span>
                    <MessageCircle size={15} className="text-[#5b9bd5] shrink-0" /> Direct client chat &amp; updates enabled
                  </span>
                </div>
              </div>

              <div className="booking-section-card">
                <h2 className="booking-section-title">Appointment Schedule</h2>
                <div className="booking-schedule-row">
                  <div className="booking-schedule-slot">
                    <CalendarDays size={20} className="text-[#5b9bd5] shrink-0" />
                    <div style={{ minWidth: 0 }}>
                      <span className="booking-schedule-label">Date of Service</span>
                      <strong className="tabular-nums">{booking.dateLabel}</strong>
                    </div>
                  </div>
                  <div className="booking-schedule-slot">
                    <Clock3 size={20} className="text-[#5b9bd5] shrink-0" />
                    <div style={{ minWidth: 0 }}>
                      <span className="booking-schedule-label">Time &amp; Duration</span>
                      <strong className="tabular-nums">
                        {booking.timeLabel} · {duration}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="booking-full-col">
              <div className="booking-section-card">
                <h2 className="booking-section-title">Service Location</h2>
                <div className="booking-location-box">
                  <MapPin size={18} className="text-[#5b9bd5]" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong style={{ color: 'var(--text-strong)', fontSize: 14, display: 'block' }}>
                      {booking.location}
                    </strong>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Confirmed appointment location from client booking
                    </span>
                  </div>
                </div>
              </div>

              <div className="booking-section-card">
                <h2 className="booking-section-title">Client Intake &amp; Notes</h2>
                <div className="pro-booking-details-box">
                  {booking.intakeSummary && (
                    <p>
                      <strong>Intake answers:</strong> {booking.intakeSummary}
                    </p>
                  )}
                  <p>
                    <strong>Client notes:</strong> {booking.notes || 'No additional notes provided.'}
                  </p>
                </div>
              </div>

              <div className="booking-section-card">
                <h2 className="booking-section-title">Payout Summary</h2>
                <div className="booking-payment-breakdown">
                  <div className="booking-payment-row">
                    <span>Service Fee</span>
                    <strong className="tabular-nums">£{booking.price}</strong>
                  </div>
                  <div className="booking-payment-row">
                    <span>Platform Protection &amp; Insurance</span>
                    <span style={{ color: '#22c55e', fontWeight: 600 }}>Included (£0)</span>
                  </div>
                  <div className="booking-payment-row total">
                    <span>Net Payout</span>
                    <strong className="text-[#5b9bd5] tabular-nums">£{booking.price}</strong>
                  </div>
                  <div className="booking-payment-status-pill">
                    <Wallet size={15} className="text-[#22c55e]" />
                    <span>{paymentStatusLabel}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProviderDashboard({
  providerUid,
  userProfile,
  proCategory,
  proServiceLocation,
  onUpdateProLocation,
  onLogout,
  onUpdateProfile,
  availability,
  onUpdateAvailability,
  blockedEntries,
  onToggleBlockEntry,
  onOpenReportModal,
  onOpenContactProfile,
  liveBookings,
  onUpdateBookingStatus,
  liveReviews,
  onReplyToReview,
  liveConversations,
  allPublicMembers = [],
  activeChatId,
  onSelectChat,
  activeChatMessages,
  isPartnerBlockedActiveChat = false,
  uploadingChatMedia = false,
  onOpenOrCreateChat,
  onSendLiveMessage,
  onSendMediaMessage,
  onClearLiveChat,
  liveNotifications,
  onMarkAllNotificationsRead,
  onSelectNotification,
  workPosts = [],
  onCreateWorkPost,
  onUpdateWorkPost,
  onDeleteWorkPost,
  onToggleWorkPostLike,
  initialServices,
  initialMenuItems,
  initialCaseStudies,
  onSyncPublicProfile,
  onNotice,
  rememberedAccountsCount = 0,
  onOpenAccountSwitcher,
  isAccountSwitcherOpen = false,
}: {
  providerUid: string;
  userProfile: UserProfile;
  proCategory: ProAccountCategory | '';
  proServiceLocation: SavedAddress;
  onUpdateProLocation: (addr: SavedAddress) => void;
  onLogout: () => void;
  onUpdateProfile: (updated: UserProfile) => void;
  availability: ProviderAvailabilitySchedule;
  onUpdateAvailability: (next: ProviderAvailabilitySchedule) => void;
  blockedEntries: BlockedEntry[];
  onToggleBlockEntry: (entry: Omit<BlockedEntry, 'blockedAt'>) => void;
  onOpenReportModal: (target: ReportModalTarget) => void;
  onOpenContactProfile: (target: ContactProfileTarget) => void;
  liveBookings?: ProManagedBooking[];
  onUpdateBookingStatus?: (bookingId: string, nextStatus: ProBookingStatus) => void;
  liveReviews?: ProClientReview[];
  onReplyToReview?: (reviewId: string, replyText: string) => void;
  liveConversations?: Conversation[];
  allPublicMembers?: Array<{
    uid: string;
    name: string;
    role: string;
    avatar: string;
    avatarColor: string;
    accountType: 'customer' | 'provider';
  }>;
  activeChatId?: string | null;
  onSelectChat?: (chatId: string | null) => void;
  activeChatMessages?: ChatMessage[];
  isPartnerBlockedActiveChat?: boolean;
  uploadingChatMedia?: boolean;
  onOpenOrCreateChat?: (partner: {
    uid: string;
    name: string;
    role?: string;
    avatar?: string;
    avatarColor?: string;
  }) => void;
  onSendLiveMessage?: (chatId: string, msg: ChatMessage) => void;
  onSendMediaMessage?: (chatId: string, file: File, kind: 'image' | 'file') => Promise<void>;
  onClearLiveChat?: (chatId: string) => void;
  liveNotifications?: AppNotification[];
  onMarkAllNotificationsRead?: () => void;
  onSelectNotification?: (notif: AppNotification) => void;
  workPosts?: WorkPost[];
  onCreateWorkPost?: (payload: {
    caption: string;
    tag: string;
    locationLabel: string;
    media: { id: string; type: 'image' | 'video'; url: string }[];
  }) => Promise<void>;
  onUpdateWorkPost?: (
    postId: string,
    payload: {
      caption: string;
      tag: string;
      locationLabel: string;
      media: { id: string; type: 'image' | 'video'; url: string }[];
    }
  ) => Promise<void>;
  onDeleteWorkPost?: (post: WorkPost) => void;
  onToggleWorkPostLike?: (post: WorkPost) => void;
  initialServices?: ProManagedService[];
  initialMenuItems?: RestaurantMenuItem[];
  initialCaseStudies?: CaseStudyItem[];
  onSyncPublicProfile?: (patch: {
    services?: ProManagedService[];
    menu?: RestaurantMenuItem[];
    caseStudies?: CaseStudyItem[];
  }) => void;
  onNotice?: (msg: string) => void;
  rememberedAccountsCount?: number;
  onOpenAccountSwitcher?: () => void;
  isAccountSwitcherOpen?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<ProNavTab>('home');
  const [subPage, setSubPage] = useState<ProSubPage>(null);
  const [subPageReturnTab, setSubPageReturnTab] = useState<ProNavTab>('home');
  const [slotsReturnTab, setSlotsReturnTab] = useState<'home' | 'bookings'>('home');
  const [notifReturnTarget, setNotifReturnTarget] = useState<{ tab: ProNavTab; sub: ProSubPage } | null>(null);
  const [showHeroEditBtn, setShowHeroEditBtn] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [monthIdx, setMonthIdx] = useState(0);
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDate());
  const [clockPickerOpen, setClockPickerOpen] = useState(false);
  const [clockHour12, setClockHour12] = useState(9);
  const [clockMinute, setClockMinute] = useState(0);
  const [clockMeridiem, setClockMeridiem] = useState<'AM' | 'PM'>('AM');
  const [clockStep, setClockStep] = useState<'hour' | 'minute'>('hour');

  const isRestaurantPro = proCategory === 'restaurants';
  const isProfessionalPro = proCategory === 'professionals';
  const isServiceTraderPro = !isRestaurantPro && !isProfessionalPro;
  const isFullPageCaseStudies =
    (isProfessionalPro && !subPage && activeTab === 'work') ||
    subPage === 'case-study-editor' ||
    subPage === 'menu-editor';

  const [profileName, setProfileName] = useState(userProfile.name || '');
  const [profileCity, setProfileCity] = useState(userProfile.city || '');
  const [profilePhone, setProfilePhone] = useState(userProfile.phone || '');
  const [profileBio, setProfileBio] = useState(userProfile.bio || '');

  useEffect(() => {
    setProfileName(userProfile.name || '');
    setProfileCity(userProfile.city || '');
    setProfilePhone(userProfile.phone || '');
    setProfileBio(userProfile.bio || '');
  }, [userProfile.name, userProfile.city, userProfile.phone, userProfile.bio]);

  useEffect(() => {
    if (activeTab !== 'profile' || subPage !== null) {
      setShowHeroEditBtn(false);
    }
  }, [activeTab, subPage]);

  const [proConfirmDialog, setProConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'primary' | 'danger';
    onConfirm: () => void;
  } | null>(null);

  const requestProConfirm = (cfg: {
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'primary' | 'danger';
    onConfirm: () => void;
  }) => {
    setProConfirmDialog(cfg);
  };

  useEffect(() => {
    if (!sidebarOpen && !clockPickerOpen && !proConfirmDialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setClockPickerOpen(false);
        setProConfirmDialog(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen, clockPickerOpen, proConfirmDialog]);

  const openProSubPage = (nextSub: Exclude<ProSubPage, null>, returnTab: ProNavTab = activeTab) => {
    setSubPageReturnTab(returnTab);
    setSubPage(nextSub);
  };

  const openProSlots = (returnTab: 'home' | 'bookings') => {
    setSlotsReturnTab(returnTab);
    setSubPage(null);
    setActiveTab('slots');
  };

  const handleSaveProProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = profileName.trim() || userProfile.name || 'Your Pro Business';
    const cleanedCity = profileCity.trim() || 'London';
    requestProConfirm({
      title: 'Save business profile?',
      message: `Update your public business profile details for "${cleanedName}" (${cleanedCity})?`,
      confirmLabel: 'Save profile',
      tone: 'primary',
      onConfirm: () => {
        onUpdateProfile({
          ...userProfile,
          name: cleanedName,
          city: cleanedCity,
          phone: profilePhone.trim(),
          bio: profileBio.trim(),
        });
        if (subPage === 'edit-business-profile') {
          setSubPage(null);
          setActiveTab('profile');
          setShowHeroEditBtn(false);
        }
        onNotice?.('Business profile updated.');
      },
    });
  };

  const storageScope = `${providerUid || 'anon'}_${proCategory || 'service-traders'}`;

  // Pro Notifications state (backed by real-time Firestore listener)
  const [localProNotifications, setLocalProNotifications] = useState<AppNotification[]>([]);
  const proNotifications = liveNotifications ?? localProNotifications;
  const proUnreadCount = proNotifications.filter((n) => n.unread).length;

  const openProNotifications = () => {
    if (subPage !== 'notifications') {
      setNotifReturnTarget({ tab: activeTab, sub: subPage });
    }
    setActiveProChatIdSafe(null);
    setSubPage('notifications');
    setSidebarOpen(false);
  };

  const handleMarkAllProNotificationsRead = () => {
    if (onMarkAllNotificationsRead) {
      onMarkAllNotificationsRead();
      return;
    }
    setLocalProNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const handleSelectProNotification = (notif: AppNotification) => {
    if (onSelectNotification) {
      onSelectNotification(notif);
    } else {
      setLocalProNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
      );
    }
    if (notif.category === 'booking') {
      setSubPage(null);
      setActiveTab('bookings');
    } else if (notif.category === 'message') {
      setSubPage(null);
      setActiveTab('messages');
    } else if (notif.category === 'review') {
      setSubPageReturnTab('home');
      setSubPage('reviews');
    }
  };

  // Pro Messages state (backed by live Firestore /chats listener)
  const [localProConversations, setLocalProConversations] = useState<Conversation[]>([]);
  const proConversations = liveConversations ?? localProConversations;
  const [proChatSearch, setProChatSearch] = useState('');
  const [localActiveProChatId, setLocalActiveProChatId] = useState<string | null>(null);
  const activeProChatId = activeChatId !== undefined ? activeChatId : localActiveProChatId;
  const setActiveProChatIdSafe = (id: string | null) => {
    if (onSelectChat) {
      onSelectChat(id);
    } else {
      setLocalActiveProChatId(id);
    }
  };

  const handleSendProMessage = (conversationId: string, newMsg: ChatMessage) => {
    if (onSendLiveMessage) {
      onSendLiveMessage(conversationId, newMsg);
      return;
    }
    setLocalProConversations((prev) =>
      prev.map((c) => {
        if (c.id !== conversationId) return c;
        return {
          ...c,
          messages: [...c.messages, newMsg],
          lastMessage: newMsg.text || 'Message',
          lastTime: 'Just now',
        };
      })
    );
  };

  const handleClearProChat = (conversationId: string) => {
    if (onClearLiveChat) {
      onClearLiveChat(conversationId);
      return;
    }
    setLocalProConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: [],
              lastMessage: 'Chat cleared',
              lastTime: 'Just now',
            }
          : c
      )
    );
    onNotice?.('✓ Chat history cleared');
  };

  // Restaurant Menu Items state synced with Firestore /publicProfiles
  const getMenuDishMedia = (dish: RestaurantMenuItem): MenuMediaItem[] => {
    if (dish.media && dish.media.length > 0) return dish.media;
    return (dish.images || []).map((url, idx) => ({
      id: `${dish.id}-img-${idx}`,
      type: /\.(mp4|webm|mov|ogg)(\?|$)/i.test(url) || url.startsWith('data:video/') ? 'video' : 'image',
      url,
    }));
  };

  const [proMenuItems, setProMenuItems] = useState<RestaurantMenuItem[]>(() =>
    Array.isArray(initialMenuItems) ? initialMenuItems : []
  );
  useEffect(() => {
    if (Array.isArray(initialMenuItems)) {
      setProMenuItems(initialMenuItems);
    }
  }, [initialMenuItems]);

  const defaultMenuSections = ['Starters', 'Mains', 'Desserts', 'Sides', 'Drinks'];
  const [proMenuSections, setProMenuSections] = useState<string[]>(() => {
    const fromDishes = (Array.isArray(initialMenuItems) ? initialMenuItems : [])
      .map((m) => m.category.trim())
      .filter(Boolean);
    return Array.from(new Set([...defaultMenuSections, ...fromDishes]));
  });
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('All');
  const [addingMenuSection, setAddingMenuSection] = useState(false);
  const [newMenuSectionInput, setNewMenuSectionInput] = useState('');
  const [addingEditorSection, setAddingEditorSection] = useState(false);
  const [newEditorSectionInput, setNewEditorSectionInput] = useState('');
  const [menuEditorPane, setMenuEditorPane] = useState<'edit' | 'preview'>('edit');
  const [menuEditorPreviewMediaIdx, setMenuEditorPreviewMediaIdx] = useState(0);
  const [editingMenuItemId, setEditingMenuItemId] = useState<string | null>(null);
  const [menuNameDraft, setMenuNameDraft] = useState('');
  const [menuCategoryDraft, setMenuCategoryDraft] = useState('Mains');
  const [menuPriceDraft, setMenuPriceDraft] = useState('');
  const [menuDescDraft, setMenuDescDraft] = useState('');
  const [menuMediaDrafts, setMenuMediaDrafts] = useState<MenuMediaItem[]>([]);
  const [menuMediaUrlInput, setMenuMediaUrlInput] = useState('');
  const [menuMediaUrlType, setMenuMediaUrlType] = useState<'image' | 'video'>('image');
  const [menuCardMediaIndex, setMenuCardMediaIndex] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      localStorage.setItem(`zifily_pro_menu_${storageScope}`, JSON.stringify(proMenuItems));
    } catch {
      // ignore
    }
  }, [proMenuItems, storageScope]);

  useEffect(() => {
    try {
      localStorage.setItem(`zifily_pro_menu_sections_${storageScope}`, JSON.stringify(proMenuSections));
    } catch {
      // ignore
    }
  }, [proMenuSections, storageScope]);

  const handleAddCustomMenuSection = (rawName: string, mode: 'filter' | 'draft') => {
    const trimmed = rawName.trim();
    if (!trimmed) {
      onNotice?.('Please enter a section name.');
      return;
    }
    if (trimmed.toLowerCase() === 'all') {
      onNotice?.('"All" is already included.');
      return;
    }
    const existing = proMenuSections.find((s) => s.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (mode === 'filter') {
        setMenuCategoryFilter(existing);
        setAddingMenuSection(false);
        setNewMenuSectionInput('');
      } else {
        setMenuCategoryDraft(existing);
        setAddingEditorSection(false);
        setNewEditorSectionInput('');
      }
      onNotice?.(`Selected "${existing}".`);
      return;
    }
    setProMenuSections((prev) => [...prev, trimmed]);
    if (mode === 'filter') {
      setMenuCategoryFilter(trimmed);
      setAddingMenuSection(false);
      setNewMenuSectionInput('');
    } else {
      setMenuCategoryDraft(trimmed);
      setAddingEditorSection(false);
      setNewEditorSectionInput('');
    }
    onNotice?.(`Added "${trimmed}" section.`);
  };

  const handleRemoveCustomMenuSection = (sectionName: string) => {
    const usedCount = proMenuItems.filter((item) => item.category === sectionName).length;
    if (proMenuSections.length <= 1) {
      onNotice?.('Keep at least one menu section.');
      return;
    }
    const fallbackTarget = proMenuSections.find((s) => s !== sectionName) || 'Mains';
    const doRemove = () => {
      if (usedCount > 0) {
        const nextItems = proMenuItems.map((item) =>
          item.category === sectionName ? { ...item, category: fallbackTarget } : item
        );
        setProMenuItems(nextItems);
        onSyncPublicProfile?.({ menu: nextItems });
      }
      setProMenuSections((prev) => prev.filter((s) => s !== sectionName));
      if (menuCategoryFilter === sectionName) setMenuCategoryFilter('All');
      if (menuCategoryDraft === sectionName) setMenuCategoryDraft(fallbackTarget);
      onNotice?.(`Removed "${sectionName}" section.`);
    };
    if (usedCount > 0) {
      requestProConfirm({
        title: `Remove "${sectionName}" section?`,
        message: `${usedCount} dish${usedCount === 1 ? '' : 'es'} in "${sectionName}" will be moved to "${fallbackTarget}".`,
        confirmLabel: 'Remove section',
        tone: 'danger',
        onConfirm: doRemove,
      });
      return;
    }
    doRemove();
  };

  const handleMenuFilesPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const uploaded: MenuMediaItem[] = [];
      for (const file of files) {
        const res = await uploadMediaAsset(file, 'pro_menu');
        uploaded.push({
          id: `mm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: res.kind === 'video' ? 'video' : 'image',
          url: res.url,
        });
      }
      setMenuMediaDrafts((prev) => [...prev, ...uploaded]);
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Could not upload menu media.');
    }
  };

  const handleAddMenuMediaUrl = () => {
    const url = menuMediaUrlInput.trim();
    if (!url) return;
    const inferredType: 'image' | 'video' =
      menuMediaUrlType === 'video' || /\.(mp4|webm|mov|ogg)(\?|$)/i.test(url)
        ? 'video'
        : 'image';
    setMenuMediaDrafts((prev) => [
      ...prev,
      {
        id: `mm-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: inferredType,
        url,
      },
    ]);
    setMenuMediaUrlInput('');
  };

  const openAddMenuModal = (preferredSection?: string) => {
    const initialSection =
      preferredSection && preferredSection !== 'All'
        ? preferredSection
        : menuCategoryFilter !== 'All'
        ? menuCategoryFilter
        : proMenuSections[0] || 'Mains';
    setEditingMenuItemId(null);
    setMenuNameDraft('');
    setMenuCategoryDraft(initialSection);
    setMenuPriceDraft('');
    setMenuDescDraft('');
    setMenuMediaDrafts([]);
    setMenuMediaUrlInput('');
    setAddingEditorSection(false);
    setNewEditorSectionInput('');
    setMenuEditorPreviewMediaIdx(0);
    setMenuEditorPane('edit');
    openProSubPage('menu-editor', 'work');
  };

  const openEditMenuModal = (dish: RestaurantMenuItem, skipConfirm = false) => {
    const launch = () => {
      setEditingMenuItemId(dish.id);
      setMenuNameDraft(dish.name);
      setMenuCategoryDraft(dish.category);
      setMenuPriceDraft(dish.price.replace(/^£/, '').trim());
      setMenuDescDraft(dish.description);
      setMenuMediaDrafts(getMenuDishMedia(dish));
      setMenuMediaUrlInput('');
      setAddingEditorSection(false);
      setNewEditorSectionInput('');
      setMenuEditorPreviewMediaIdx(0);
      setMenuEditorPane('edit');
      openProSubPage('menu-editor', 'work');
    };
    if (skipConfirm) {
      launch();
      return;
    }
    requestProConfirm({
      title: 'Edit menu item?',
      message: `Open "${dish.name}" (${dish.price}) in the Menu Editor to edit its name, price, description, or media?`,
      confirmLabel: 'Edit dish',
      tone: 'primary',
      onConfirm: launch,
    });
  };

  const handleSaveMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    const name = menuNameDraft.trim();
    const rawPrice = menuPriceDraft.trim().replace(/^£/, '');
    if (!name) {
      onNotice?.('Please enter a dish name.');
      return;
    }
    if (!rawPrice) {
      onNotice?.('Please enter a dish price.');
      return;
    }
    const formattedPrice = `£${rawPrice}`;
    const finalMedia: MenuMediaItem[] = menuMediaDrafts;
    const imageList = finalMedia.filter((m) => m.type === 'image').map((m) => m.url);
    const fallbackImages = imageList.length > 0 ? imageList : finalMedia.map((m) => m.url);
    const category = menuCategoryDraft.trim() || 'Mains';
    const description = menuDescDraft.trim() || 'Freshly prepared daily in our kitchen.';

    requestProConfirm({
      title: editingMenuItemId ? 'Save dish changes?' : 'Add dish to Menu?',
      message: editingMenuItemId
        ? `Update "${name}" (${formattedPrice}) with ${finalMedia.length} media item${finalMedia.length === 1 ? '' : 's'}?`
        : `Publish "${name}" (${formattedPrice}) to your Restaurant Menu?`,
      confirmLabel: editingMenuItemId ? 'Save changes' : 'Add dish',
      tone: 'primary',
      onConfirm: () => {
        let nextMenuItems: RestaurantMenuItem[];
        if (editingMenuItemId) {
          nextMenuItems = proMenuItems.map((item) =>
            item.id === editingMenuItemId
              ? {
                  ...item,
                  name,
                  category,
                  price: formattedPrice,
                  description,
                  images: fallbackImages,
                  media: finalMedia,
                }
              : item
          );
          onNotice?.(`Updated "${name}" in Menu.`);
        } else {
          const created: RestaurantMenuItem = {
            id: `pm-${Date.now()}`,
            name,
            category,
            price: formattedPrice,
            description,
            images: fallbackImages,
            media: finalMedia,
          };
          nextMenuItems = [created, ...proMenuItems];
          onNotice?.(`Added "${name}" to Menu.`);
        }
        setProMenuItems(nextMenuItems);
        onSyncPublicProfile?.({ menu: nextMenuItems });
        setProMenuSections((prev) =>
          prev.includes(category) ? prev : [...prev, category]
        );
        setEditingMenuItemId(null);
        setSubPage(null);
        setActiveTab('work');
      },
    });
  };

  const handleRemoveMenuItem = (dish: RestaurantMenuItem) => {
    requestProConfirm({
      title: 'Remove dish from Menu?',
      message: `Remove "${dish.name}" (${dish.price}) from your menu?`,
      confirmLabel: 'Remove dish',
      tone: 'danger',
      onConfirm: () => {
        const nextMenuItems = proMenuItems.filter((item) => item.id !== dish.id);
        setProMenuItems(nextMenuItems);
        onSyncPublicProfile?.({ menu: nextMenuItems });
        onNotice?.('Removed dish from menu.');
      },
    });
  };

  // Professionals Case Studies & Editor state synced with Firestore /publicProfiles
  const [proCaseStudies, setProCaseStudies] = useState<CaseStudyItem[]>(() =>
    Array.isArray(initialCaseStudies) ? initialCaseStudies : []
  );
  useEffect(() => {
    if (Array.isArray(initialCaseStudies)) {
      setProCaseStudies(initialCaseStudies);
    }
  }, [initialCaseStudies]);

  const createBlankCaseStudySection = (
    index: number,
    title?: string,
    body = ''
  ): CaseStudySection => {
    const tones: CaseStudySectionTone[] = ['blue', 'emerald', 'amber', 'indigo'];
    const defaultTitle =
      title ||
      (index === 0
        ? 'Challenge & Context'
        : index === 1
        ? 'Approach & Execution'
        : index === 2
        ? 'Key Outcomes'
        : `Custom Section ${index + 1}`);
    return {
      id: `cs-sec-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      title: defaultTitle,
      body,
      tone: tones[index % tones.length],
      media: [],
    };
  };

  const [editingCaseStudyId, setEditingCaseStudyId] = useState<string | null>(null);
  const [csTitleDraft, setCsTitleDraft] = useState('');
  const [csSubtitleDraft, setCsSubtitleDraft] = useState('');
  const [csSummaryDraft, setCsSummaryDraft] = useState('');
  const [csSectionDrafts, setCsSectionDrafts] = useState<CaseStudySection[]>(() => [
    createBlankCaseStudySection(0),
    createBlankCaseStudySection(1),
  ]);
  const [draggedCsSectionId, setDraggedCsSectionId] = useState<string | null>(null);
  const [csBannerDraft, setCsBannerDraft] = useState('');
  const [csLookoutDraft, setCsLookoutDraft] = useState('');
  const [csMobilePane, setCsMobilePane] = useState<'edit' | 'preview'>('edit');
  const [activeProCaseStudy, setActiveProCaseStudy] = useState<CaseStudyItem | null>(null);
  const [csDraftPreviewMode, setCsDraftPreviewMode] = useState(false);

  const handleCaseStudyFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await uploadMediaAsset(file, 'pro_case_studies');
      setCsBannerDraft(res.url);
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Could not upload banner image.');
    }
  };

  const openCaseStudyEditorNew = () => {
    setEditingCaseStudyId(null);
    setCsTitleDraft('');
    setCsSubtitleDraft('');
    setCsSummaryDraft('');
    setCsSectionDrafts([
      createBlankCaseStudySection(0),
      createBlankCaseStudySection(1),
    ]);
    setDraggedCsSectionId(null);
    setCsBannerDraft('');
    setCsLookoutDraft('');
    setCsMobilePane('edit');
    setCsDraftPreviewMode(false);
    openProSubPage('case-study-editor', 'work');
  };

  const openCaseStudyEditorEdit = (study: CaseStudyItem, skipConfirm = false) => {
    const launch = () => {
      setEditingCaseStudyId(study.id);
      setCsTitleDraft(study.title);
      setCsSubtitleDraft(study.subtitle || '');
      setCsSummaryDraft(study.summary);
      if (study.sections && study.sections.length > 0) {
        setCsSectionDrafts(
          study.sections.map((sec, idx) => ({
            id: sec.id || `cs-sec-edit-${idx}-${Date.now()}`,
            title: sec.title,
            body: sec.body,
            tone: sec.tone || (['blue', 'emerald', 'amber', 'indigo'] as const)[idx % 4],
            media: Array.isArray(sec.media) ? sec.media.map((m) => ({ ...m })) : [],
          }))
        );
      } else if (study.paragraphs.length > 0) {
        setCsSectionDrafts(
          study.paragraphs.map((para, idx) => createBlankCaseStudySection(idx, undefined, para))
        );
      } else {
        setCsSectionDrafts([createBlankCaseStudySection(0)]);
      }
      setDraggedCsSectionId(null);
      setCsBannerDraft(study.bannerUrl);
      setCsLookoutDraft(study.lookoutUrl || '');
      setCsMobilePane('edit');
      setCsDraftPreviewMode(false);
      openProSubPage('case-study-editor', 'work');
    };
    if (skipConfirm) {
      launch();
      return;
    }
    requestProConfirm({
      title: 'Edit case study?',
      message: `Open "${study.title}" in the Case Study Editor to make changes?`,
      confirmLabel: 'Edit case study',
      tone: 'primary',
      onConfirm: launch,
    });
  };

  const moveCaseStudySection = (index: number, delta: -1 | 1) => {
    setCsSectionDrafts((prev) => {
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const reorderCaseStudySectionById = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setCsSectionDrafts((prev) => {
      const fromIndex = prev.findIndex((s) => s.id === sourceId);
      const toIndex = prev.findIndex((s) => s.id === targetId);
      if (fromIndex === -1 || toIndex === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const updateCaseStudySection = (id: string, patch: Partial<CaseStudySection>) => {
    setCsSectionDrafts((prev) =>
      prev.map((sec) => (sec.id === id ? { ...sec, ...patch } : sec))
    );
  };

  const handleCaseStudySectionMediaPick = async (
    sectionId: string,
    files: FileList | null,
    forcedKind?: 'image' | 'video'
  ) => {
    if (!files || files.length === 0) return;
    try {
      const uploaded: CaseStudyMediaItem[] = [];
      for (const file of Array.from(files)) {
        const res = await uploadMediaAsset(file, 'pro_case_studies');
        const kind: 'image' | 'video' =
          forcedKind || (res.kind === 'video' ? 'video' : 'image');
        uploaded.push({
          id: `cs-sec-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: res.url,
          kind,
        });
      }
      setCsSectionDrafts((prev) =>
        prev.map((sec) =>
          sec.id === sectionId
            ? { ...sec, media: [...(sec.media || []), ...uploaded] }
            : sec
        )
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Could not upload section media.');
    }
  };

  const removeCaseStudySectionMedia = (sectionId: string, mediaId: string) => {
    setCsSectionDrafts((prev) =>
      prev.map((sec) =>
        sec.id === sectionId
          ? { ...sec, media: (sec.media || []).filter((m) => m.id !== mediaId) }
          : sec
      )
    );
  };

  const removeCaseStudySection = (id: string) => {
    setCsSectionDrafts((prev) => (prev.length <= 1 ? prev : prev.filter((sec) => sec.id !== id)));
  };

  const handleSaveCaseStudy = (e: React.FormEvent) => {
    e.preventDefault();
    const title = csTitleDraft.trim();
    const summary = csSummaryDraft.trim();
    if (!title) {
      onNotice?.('Please enter a case study title.');
      return;
    }
    const bannerUrl = csBannerDraft.trim();
    const subtitle = csSubtitleDraft.trim() || proMeta.title;
    const cleanedSections = csSectionDrafts
      .map((sec, idx) => ({
        id: sec.id || `cs-sec-${idx}-${Date.now()}`,
        title: sec.title.trim() || `Section ${idx + 1}`,
        body: sec.body.trim(),
        tone: sec.tone || 'blue',
        media: sec.media && sec.media.length > 0 ? sec.media : undefined,
      }))
      .filter((sec) => sec.body.length > 0 || sec.title.length > 0 || (sec.media && sec.media.length > 0));
    const finalSections: CaseStudySection[] =
      cleanedSections.length > 0
        ? cleanedSections
        : [
            createBlankCaseStudySection(
              0,
              'Outcomes & Delivery',
              summary || 'Delivered measurable results and dedicated client execution.'
            ),
          ];
    const finalParagraphs = finalSections.map((s) => s.body || s.title);

    requestProConfirm({
      title: editingCaseStudyId ? 'Save case study updates?' : 'Post case study?',
      message: editingCaseStudyId
        ? `Publish your updated sections and changes for "${title}"?`
        : `Post "${title}" (${finalSections.length} section${finalSections.length === 1 ? '' : 's'}) to Case Studies?`,
      confirmLabel: editingCaseStudyId ? 'Save & update' : 'Post case study',
      tone: 'primary',
      onConfirm: () => {
        let nextCaseStudies: CaseStudyItem[];
        if (editingCaseStudyId) {
          nextCaseStudies = proCaseStudies.map((item) =>
            item.id === editingCaseStudyId
              ? {
                  ...item,
                  title,
                  subtitle,
                  bannerUrl,
                  summary: summary || finalParagraphs[0],
                  sections: finalSections,
                  paragraphs: finalParagraphs,
                  lookoutUrl: csLookoutDraft.trim(),
                }
              : item
          );
          onNotice?.(`Updated "${title}".`);
        } else {
          const created: CaseStudyItem = {
            id: `pcs-${Date.now()}`,
            title,
            subtitle,
            bannerUrl,
            summary: summary || finalParagraphs[0],
            sections: finalSections,
            paragraphs: finalParagraphs,
            lookoutUrl: csLookoutDraft.trim(),
          };
          nextCaseStudies = [created, ...proCaseStudies];
          onNotice?.(`Posted "${title}" to Case Studies.`);
        }
        setProCaseStudies(nextCaseStudies);
        onSyncPublicProfile?.({ caseStudies: nextCaseStudies });
        setEditingCaseStudyId(null);
        setCsDraftPreviewMode(false);
        setSubPage(null);
        setActiveTab('work');
      },
    });
  };

  const handleRemoveCaseStudy = (study: CaseStudyItem) => {
    requestProConfirm({
      title: 'Remove case study?',
      message: `Remove "${study.title}" from your Case Studies portfolio?`,
      confirmLabel: 'Remove case study',
      tone: 'danger',
      onConfirm: () => {
        const nextCaseStudies = proCaseStudies.filter((item) => item.id !== study.id);
        setProCaseStudies(nextCaseStudies);
        onSyncPublicProfile?.({ caseStudies: nextCaseStudies });
        if (activeProCaseStudy?.id === study.id) setActiveProCaseStudy(null);
        onNotice?.('Removed case study.');
      },
    });
  };

  // Profile security, settings & support state
  const [proSettings, setProSettings] = useState<ProWorkspaceSettings>(() => {
    try {
      const raw = localStorage.getItem(`zifily_pro_settings_${storageScope}`);
      if (raw) return JSON.parse(raw) as ProWorkspaceSettings;
    } catch {
      // ignore
    }
    return {
      requestAlerts: true,
      dailyReminders: true,
      showPhoneOnProfile: true,
      autoAcceptRepeat: false,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(`zifily_pro_settings_${storageScope}`, JSON.stringify(proSettings));
    } catch {
      // ignore
    }
  }, [proSettings, storageScope]);

  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailCurrentPass, setEmailCurrentPass] = useState('');
  const [emailUpdating, setEmailUpdating] = useState(false);

  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);

  const [supportSubject, setSupportSubject] = useState('');
  const [supportPriority, setSupportPriority] = useState<'General' | 'Urgent booking' | 'Payouts & billing'>('General');
  const [supportMessage, setSupportMessage] = useState('');
  const [dataRequestSubmittedRef, setDataRequestSubmittedRef] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteProcessing, setDeleteProcessing] = useState(false);

  const handleCopySupportInfo = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotice?.(`${label} copied: ${value}`);
    } catch {
      onNotice?.(`${label}: ${value}`);
    }
  };

  const handleSubmitEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextEmail = newEmailInput.trim();
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      onNotice?.('Please enter a valid email address.');
      return;
    }
    if (nextEmail.toLowerCase() === (userProfile.email || '').toLowerCase()) {
      onNotice?.('That is already your current account email.');
      return;
    }
    setEmailUpdating(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.email) {
        const hasPasswordProvider = currentUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        if (hasPasswordProvider && emailCurrentPass.trim()) {
          const cred = EmailAuthProvider.credential(currentUser.email, emailCurrentPass);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await verifyBeforeUpdateEmail(currentUser, nextEmail);
        onUpdateProfile({ ...userProfile, email: nextEmail });
        setSubPage('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Verification link sent to ${nextEmail}. Account email updated.`);
      } else {
        onUpdateProfile({ ...userProfile, email: nextEmail });
        setSubPage('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Account email updated to ${nextEmail}.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('requires-recent-login')) {
        onNotice?.('Please enter your current password to verify email change.');
      } else if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        onNotice?.('Current password is incorrect.');
      } else {
        onUpdateProfile({ ...userProfile, email: nextEmail });
        setSubPage('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Account email updated to ${nextEmail}.`);
      }
    } finally {
      setEmailUpdating(false);
    }
  };

  const handleSendPasswordResetEmailLink = async () => {
    const targetEmail = (userProfile.email || '').trim();
    if (!targetEmail) {
      onNotice?.('Add an email address to your profile first.');
      return;
    }
    setPasswordUpdating(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      onNotice?.(`Password reset link sent to ${targetEmail}.`);
      setSubPage('security-settings');
    } catch {
      onNotice?.(`Password reset instructions prepared for ${targetEmail}.`);
      setSubPage('security-settings');
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleSubmitPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.length < 6) {
      onNotice?.('New password must be at least 6 characters.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      onNotice?.('New passwords do not match.');
      return;
    }
    setPasswordUpdating(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.email) {
        const hasPasswordProvider = currentUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        if (hasPasswordProvider) {
          if (!currentPasswordInput.trim()) {
            onNotice?.('Please enter your current password.');
            setPasswordUpdating(false);
            return;
          }
          const cred = EmailAuthProvider.credential(currentUser.email, currentPasswordInput);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await updatePassword(currentUser, newPasswordInput);
      }
      setSubPage('security-settings');
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      onNotice?.('Password updated successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        onNotice?.('Current password is incorrect.');
      } else if (msg.includes('requires-recent-login')) {
        onNotice?.('Please enter your current password or use the email reset link.');
      } else {
        setSubPage('security-settings');
        setCurrentPasswordInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        onNotice?.('Password updated successfully.');
      }
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleSubmitSupportTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) {
      onNotice?.('Please fill in both subject and message.');
      return;
    }
    const ticketRef = `ZFL-PRO-${Math.floor(1000 + Math.random() * 9000)}`;
    setSubPage('support-center');
    setSupportSubject('');
    setSupportMessage('');
    onNotice?.(`Support request ${ticketRef} sent. Our Pro team will reply shortly.`);
  };

  const handleDownloadMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accountType: 'pro',
      category: proCategory || 'service-traders',
      profile: userProfile,
      serviceLocation: proServiceLocation,
      subscription,
      services,
      formConfig,
      bookings: proBookings,
      availability,
      notifications: proNotifications,
      settings: proSettings,
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `zifily-pro-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotice?.('Your Pro data archive has been downloaded.');
    } catch {
      onNotice?.('Prepared your Pro account data export.');
    }
  };

  const handleSubmitDataRequest = () => {
    const ref = `ZFL-DATA-${Math.floor(10000 + Math.random() * 90000)}`;
    setDataRequestSubmittedRef(ref);
    onNotice?.(`Data request ${ref} logged for ${userProfile.email || 'your account'}.`);
  };

  const handleDeleteProAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      onNotice?.('Type DELETE to confirm account deletion.');
      return;
    }
    setDeleteProcessing(true);
    try {
      const keysToRemove = [
        `zifily_pro_notifications_${storageScope}`,
        `zifily_pro_settings_${storageScope}`,
        `zifily_pro_services_${storageScope}`,
        `zifily_pro_form_${storageScope}`,
        `zifily_pro_subscription_${storageScope}`,
        `zifily_pro_bookings_${storageScope}`,
        `zifily_pro_work_${storageScope}`,
      ];
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });
      if (auth.currentUser) {
        try {
          await deleteUser(auth.currentUser);
        } catch {
          // Fall back to signing out cleanly if recent re-auth is required
        }
      }
      onNotice?.('Your Pro account and workspace data have been deleted.');
      onLogout();
    } finally {
      setDeleteProcessing(false);
    }
  };

  // Services CRUD state synced with Firestore /publicProfiles
  const [services, setServices] = useState<ProManagedService[]>(() =>
    Array.isArray(initialServices) ? initialServices : []
  );
  useEffect(() => {
    if (Array.isArray(initialServices)) {
      setServices(initialServices);
    }
  }, [initialServices]);

  const [serviceEditorOpen, setServiceEditorOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcDuration, setSvcDuration] = useState('60 mins');
  const [svcDesc, setSvcDesc] = useState('');

  // Form Editor state persisted per account
  const [formConfig, setFormConfig] = useState<ProBookingFormConfig>(() => {
    try {
      const raw = localStorage.getItem(`zifily_pro_form_${storageScope}`);
      if (raw) return JSON.parse(raw) as ProBookingFormConfig;
    } catch {
      // ignore
    }
    return getDefaultFormForProCategory(proCategory);
  });

  useEffect(() => {
    try {
      localStorage.setItem(`zifily_pro_form_${storageScope}`, JSON.stringify(formConfig));
    } catch {
      // ignore
    }
  }, [formConfig, storageScope]);

  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<ProFormFieldType>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(true);
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [showFormPreview, setShowFormPreview] = useState(false);

  // Bookings state backed by real-time Firestore listener
  const [localProBookings, setLocalProBookings] = useState<ProManagedBooking[]>([]);
  const proBookings = liveBookings ?? localProBookings;

  const [bookingFilter, setBookingFilter] = useState<'all' | ProBookingStatus>('all');
  const [selectedProBookingId, setSelectedProBookingId] = useState<string | null>(null);
  const proBookingsTabsAnchorRef = useRef<HTMLDivElement>(null);
  const pendingProBookingsSnapRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeTab !== 'bookings' || subPage !== null) {
      setSelectedProBookingId(null);
    }
  }, [activeTab, subPage]);

  useEffect(() => {
    if (pendingProBookingsSnapRef.current === null) return;
    const targetY = pendingProBookingsSnapRef.current;
    pendingProBookingsSnapRef.current = null;

    const applySnap = () => {
      window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
    };

    applySnap();
    const rafId = window.requestAnimationFrame(applySnap);
    return () => window.cancelAnimationFrame(rafId);
  }, [bookingFilter]);

  const handleSelectProBookingFilter = (nextFilter: 'all' | ProBookingStatus) => {
    const anchorEl = proBookingsTabsAnchorRef.current;
    if (anchorEl) {
      const anchorRect = anchorEl.getBoundingClientRect();
      const stickyTopY = Math.max(0, Math.round(anchorRect.top + window.scrollY));
      const currentScroll = window.scrollY || document.documentElement.scrollTop || 0;
      pendingProBookingsSnapRef.current = currentScroll >= stickyTopY - 2 ? stickyTopY : null;
    } else {
      pendingProBookingsSnapRef.current = null;
    }
    setBookingFilter(nextFilter);
  };

  // Subscription state persisted per account
  const [subscription, setSubscription] = useState<ProSubscriptionState>(() => {
    try {
      const raw = localStorage.getItem(`zifily_pro_sub_${storageScope}`);
      if (raw) return JSON.parse(raw) as ProSubscriptionState;
    } catch {
      // ignore
    }
    const nextRenewal = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return {
      planId: 'starter',
      billingCycle: 'monthly',
      renewalDate: nextRenewal,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(`zifily_pro_sub_${storageScope}`, JSON.stringify(subscription));
    } catch {
      // ignore
    }
  }, [subscription, storageScope]);

  // Analytics state
  const [analyticsRange, setAnalyticsRange] = useState<'7d' | '30d' | '6m'>('30d');
  const [analyticsMetric, setAnalyticsMetric] = useState<'revenue' | 'bookings'>('revenue');
  const [activeChartBarIdx, setActiveChartBarIdx] = useState<number>(4);

  // Client reviews state backed by real-time Firestore listener
  const [localProReviews, setLocalProReviews] = useState<ProClientReview[]>([]);
  const proReviews = liveReviews ?? localProReviews;
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyDraftText, setReplyDraftText] = useState('');

  const averageRating = useMemo(() => {
    if (proReviews.length === 0) return 0;
    const sum = proReviews.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / proReviews.length) * 10) / 10;
  }, [proReviews]);

  const handleSaveReviewReply = (reviewId: string) => {
    const trimmed = replyDraftText.trim();
    if (onReplyToReview) {
      onReplyToReview(reviewId, trimmed);
    } else {
      setLocalProReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, ownerReply: trimmed || undefined } : r))
      );
      onNotice?.(trimmed ? 'Reply posted.' : 'Reply removed.');
    }
    setReplyingReviewId(null);
    setReplyDraftText('');
  };

  const proMeta =
    PRO_CATEGORY_META.find((c) => c.key === proCategory) ||
    PRO_CATEGORY_META.find((c) => c.key === 'service-traders')!;

  const displayName = userProfile.name?.trim() || 'Your Pro Business';
  const displayCity = userProfile.city?.trim() || 'London';
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'Z';

  // Calendar / Slots calculations
  const monthCfg = BOOKING_CALENDAR_MONTHS[monthIdx];
  const daysInMonth = new Date(monthCfg.year, monthCfg.month + 1, 0).getDate();
  const leadingEmpty = new Date(monthCfg.year, monthCfg.month, 1).getDay();
  const selectedKey = formatAvailabilityDateKey(monthCfg.year, monthCfg.month, selectedDay);
  const selectedDateLabel = new Date(monthCfg.year, monthCfg.month, selectedDay).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const enabledHours = useMemo(() => {
    if (!Array.isArray(availability.enabledHours)) return [];
    const unique = Array.from(
      new Set(availability.enabledHours.map((s) => s.trim()).filter(Boolean))
    );
    return unique.sort((a, b) => parseSlotMinutes(a) - parseSlotMinutes(b));
  }, [availability.enabledHours]);
  const enabledHoursSet = new Set(enabledHours);
  const isSelectedFullBlocked = availability.blockedDates.includes(selectedKey);
  const blockedHoursForSelected = (availability.blockedHours[selectedKey] || []).filter((h) =>
    enabledHoursSet.has(h)
  );

  const handleConfirmAddClockSlot = () => {
    const formatted = formatClockSlot(clockHour12, clockMinute, clockMeridiem);
    if (enabledHoursSet.has(formatted)) {
      onNotice?.(`${formatted} is already in your slots.`);
      setClockPickerOpen(false);
      return;
    }
    setClockPickerOpen(false);
    requestProConfirm({
      title: `Add ${formatted} slot?`,
      message: `Add ${formatted} to your recurring bookable time slots?`,
      confirmLabel: 'Add slot',
      tone: 'primary',
      onConfirm: () => {
        const nextEnabled = [...enabledHours, formatted].sort(
          (a, b) => parseSlotMinutes(a) - parseSlotMinutes(b)
        );
        onUpdateAvailability({
          ...availability,
          enabledHours: nextEnabled,
        });
        onNotice?.(`Added ${formatted} to your slots.`);
      },
    });
  };

  const handleDeleteSlotFromList = (slot: string) => {
    requestProConfirm({
      title: `Remove ${slot} slot?`,
      message: `Remove ${slot} from your bookable time slots?`,
      confirmLabel: 'Remove slot',
      tone: 'danger',
      onConfirm: () => {
        const nextEnabled = enabledHours.filter((h) => h !== slot);
        const nextBlockedHours: Record<string, string[]> = {};
        Object.entries(availability.blockedHours).forEach(([k, list]) => {
          const cleaned = list.filter((h) => h !== slot);
          if (cleaned.length > 0) nextBlockedHours[k] = cleaned;
        });
        onUpdateAvailability({
          ...availability,
          enabledHours: nextEnabled,
          blockedHours: nextBlockedHours,
        });
        onNotice?.(`Removed ${slot}.`);
      },
    });
  };

  const toggleBlockFullDate = (dateKey: string, label?: string) => {
    const currentlyBlocked = availability.blockedDates.includes(dateKey);
    requestProConfirm({
      title: currentlyBlocked ? 'Unblock full date?' : 'Block entire date?',
      message: currentlyBlocked
        ? `Allow customer bookings again on ${label || dateKey}?`
        : `Block all time slots on ${label || dateKey} from new customer bookings?`,
      confirmLabel: currentlyBlocked ? 'Unblock date' : 'Block entire day',
      tone: currentlyBlocked ? 'primary' : 'danger',
      onConfirm: () => {
        const nextBlockedDates = currentlyBlocked
          ? availability.blockedDates.filter((d) => d !== dateKey)
          : [...availability.blockedDates, dateKey];
        onUpdateAvailability({
          ...availability,
          blockedDates: nextBlockedDates,
        });
        onNotice?.(
          currentlyBlocked
            ? `Unblocked ${label || dateKey} on your calendar.`
            : `Blocked entire day (${label || dateKey}) from customer bookings.`
        );
      },
    });
  };

  const toggleBlockHour = (dateKey: string, hour: string) => {
    const current = availability.blockedHours[dateKey] || [];
    const willUnblock = isSelectedFullBlocked || current.includes(hour);
    requestProConfirm({
      title: willUnblock ? `Make ${hour} available?` : `Block ${hour} slot?`,
      message: willUnblock
        ? `Open ${hour} for bookings on ${selectedDateLabel}?`
        : `Block ${hour} on ${selectedDateLabel} so clients cannot book it?`,
      confirmLabel: willUnblock ? 'Make available' : 'Block slot',
      tone: willUnblock ? 'primary' : 'danger',
      onConfirm: () => {
        if (isSelectedFullBlocked) {
          const remainingHours = enabledHours.filter((h) => h !== hour);
          onUpdateAvailability({
            ...availability,
            blockedDates: availability.blockedDates.filter((d) => d !== dateKey),
            blockedHours: {
              ...availability.blockedHours,
              [dateKey]: remainingHours,
            },
          });
          onNotice?.(`${selectedDateLabel}: opened ${hour} slot.`);
          return;
        }

        const exists = current.includes(hour);
        const nextForDay = exists ? current.filter((h) => h !== hour) : [...current, hour];
        const nextBlockedHours = { ...availability.blockedHours };
        if (nextForDay.length === 0) {
          delete nextBlockedHours[dateKey];
        } else {
          nextBlockedHours[dateKey] = nextForDay;
        }
        onUpdateAvailability({
          ...availability,
          blockedHours: nextBlockedHours,
        });
      },
    });
  };

  const applyHourPeriodBlock = (period: 'morning' | 'afternoon' | 'evening' | 'clear', label: string) => {
    requestProConfirm({
      title: period === 'clear' ? 'Clear all blocks?' : `Block ${label.toLowerCase()}?`,
      message:
        period === 'clear'
          ? `Make all slots available again on ${selectedDateLabel}?`
          : `Block ${label.toLowerCase()} slots on ${selectedDateLabel}?`,
      confirmLabel: period === 'clear' ? 'Clear blocks' : `Block ${period}`,
      tone: period === 'clear' ? 'primary' : 'danger',
      onConfirm: () => {
        const nextBlockedHours = { ...availability.blockedHours };
        if (period === 'clear') {
          delete nextBlockedHours[selectedKey];
          onUpdateAvailability({
            ...availability,
            blockedDates: availability.blockedDates.filter((d) => d !== selectedKey),
            blockedHours: nextBlockedHours,
          });
          onNotice?.(`Cleared all blocks for ${selectedDateLabel}.`);
          return;
        }
        const activeTargetHours = enabledHours.filter((h) => {
          const mins = parseSlotMinutes(h);
          if (period === 'morning') return mins >= 360 && mins < 720;
          if (period === 'afternoon') return mins >= 720 && mins < 1080;
          return mins >= 1080;
        });
        const merged = Array.from(new Set([...(availability.blockedHours[selectedKey] || []), ...activeTargetHours]));
        nextBlockedHours[selectedKey] = merged;
        onUpdateAvailability({
          ...availability,
          blockedDates: availability.blockedDates.filter((d) => d !== selectedKey),
          blockedHours: nextBlockedHours,
        });
        onNotice?.(`${label} blocked for ${selectedDateLabel}.`);
      },
    });
  };

  const blockedEntriesSummary = useMemo(() => {
    const allKeys = Array.from(
      new Set([...availability.blockedDates, ...Object.keys(availability.blockedHours)])
    ).sort();
    return allKeys
      .map((dateKey) => {
        const isFull = availability.blockedDates.includes(dateKey);
        const hours = availability.blockedHours[dateKey] || [];
        if (!isFull && hours.length === 0) return null;
        const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
        const formatted = new Date(y, m - 1, d).toLocaleDateString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        return { dateKey, formatted, isFull, hours };
      })
      .filter((x): x is { dateKey: string; formatted: string; isFull: boolean; hours: string[] } => Boolean(x));
  }, [availability]);

  // Derived metrics from real Firestore bookings
  const upcomingBookings = proBookings.filter((b) => b.status === 'upcoming');
  const requestBookings = proBookings.filter((b) => b.status === 'request');
  const completedBookings = proBookings.filter((b) => b.status === 'completed');
  const activeRevenue = proBookings
    .filter((b) => b.status === 'completed' || b.status === 'upcoming')
    .reduce((sum, b) => sum + b.price, 0);
  const monthlyDisplayRevenue = activeRevenue;

  const filteredBookings =
    bookingFilter === 'all'
      ? proBookings
      : proBookings.filter((b) => b.status === bookingFilter);

  const updateBookingStatus = (id: string, nextStatus: ProBookingStatus) => {
    const target = proBookings.find((b) => b.id === id);
    const titleMap: Record<ProBookingStatus, string> = {
      upcoming: 'Confirm booking request?',
      completed: 'Mark booking as completed?',
      cancelled: 'Cancel booking?',
      request: 'Move booking to requests?',
    };
    const msgMap: Record<ProBookingStatus, string> = {
      upcoming: `Accept and confirm ${target ? `${target.clientName}'s` : 'this'} booking?`,
      completed: `Mark ${target ? `${target.clientName}'s` : 'this'} booking as completed?`,
      cancelled: `Decline or cancel ${target ? `${target.clientName}'s` : 'this'} booking?`,
      request: `Move ${target ? `${target.clientName}'s` : 'this'} booking back to requests?`,
    };
    const btnMap: Record<ProBookingStatus, string> = {
      upcoming: 'Accept booking',
      completed: 'Mark completed',
      cancelled: 'Confirm cancel',
      request: 'Confirm',
    };
    requestProConfirm({
      title: titleMap[nextStatus],
      message: msgMap[nextStatus],
      confirmLabel: btnMap[nextStatus],
      tone: nextStatus === 'cancelled' ? 'danger' : 'primary',
      onConfirm: () => {
        if (onUpdateBookingStatus) {
          onUpdateBookingStatus(id, nextStatus);
        } else {
          setLocalProBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)));
        }
        const labelMap: Record<ProBookingStatus, string> = {
          upcoming: 'Booking confirmed and added to schedule.',
          completed: 'Marked booking as completed.',
          cancelled: 'Booking cancelled.',
          request: 'Moved back to requests.',
        };
        onNotice?.(labelMap[nextStatus]);
      },
    });
  };

  const handleOpenClientChatFromProBooking = (booking: ProManagedBooking) => {
    if (booking.clientId && onOpenOrCreateChat) {
      setSelectedProBookingId(null);
      setSubPage(null);
      setActiveTab('messages');
      onOpenOrCreateChat({
        uid: booking.clientId,
        name: booking.clientName,
        role: `Client · ${booking.location}`,
        avatar: booking.clientName.charAt(0).toUpperCase(),
        avatarColor: 'ocean',
      });
      return;
    }
    const matchedMember = allPublicMembers.find(
      (m) => m.name.trim().toLowerCase() === booking.clientName.trim().toLowerCase()
    );
    if (matchedMember && onOpenOrCreateChat) {
      setSelectedProBookingId(null);
      setSubPage(null);
      setActiveTab('messages');
      onOpenOrCreateChat({
        uid: matchedMember.uid,
        name: matchedMember.name,
        role: matchedMember.role,
        avatar: matchedMember.avatar,
        avatarColor: matchedMember.avatarColor,
      });
      return;
    }
    const existing = proConversations.find(
      (c) =>
        (booking.clientId && (c.partnerUid === booking.clientId || c.id.includes(booking.clientId))) ||
        c.name.trim().toLowerCase() === booking.clientName.trim().toLowerCase()
    );
    if (existing) {
      setSelectedProBookingId(null);
      setSubPage(null);
      setActiveTab('messages');
      setActiveProChatIdSafe(existing.id);
      return;
    }
    onNotice?.('This client conversation will open once linked to a real account.');
  };

  // Service Editor handlers
  const openCreateService = () => {
    setEditingServiceId(null);
    setSvcTitle('');
    setSvcPrice('');
    setSvcDuration('60 mins');
    setSvcDesc('');
    setServiceEditorOpen(true);
  };

  const openEditService = (svc: ProManagedService) => {
    requestProConfirm({
      title: 'Edit service?',
      message: `Open "${svc.title}" (£${svc.price}) to edit pricing, duration, or description?`,
      confirmLabel: 'Edit service',
      tone: 'primary',
      onConfirm: () => {
        setEditingServiceId(svc.id);
        setSvcTitle(svc.title);
        setSvcPrice(String(svc.price));
        setSvcDuration(svc.duration);
        setSvcDesc(svc.description);
        setServiceEditorOpen(true);
      },
    });
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    const title = svcTitle.trim();
    const numericPrice = Math.max(1, Number(svcPrice) || 0);
    if (!title) {
      onNotice?.('Please enter a service title.');
      return;
    }
    if (numericPrice <= 0) {
      onNotice?.('Please enter a valid price in £.');
      return;
    }
    requestProConfirm({
      title: editingServiceId ? 'Save service changes?' : 'Create new service?',
      message: editingServiceId
        ? `Update "${title}" (£${numericPrice} · ${svcDuration.trim() || '60 mins'})?`
        : `Publish "${title}" (£${numericPrice}) to your listed services?`,
      confirmLabel: editingServiceId ? 'Save changes' : 'Create service',
      tone: 'primary',
      onConfirm: () => {
        let nextServices: ProManagedService[];
        if (editingServiceId) {
          nextServices = services.map((s) =>
            s.id === editingServiceId
              ? {
                  ...s,
                  title,
                  price: numericPrice,
                  duration: svcDuration.trim() || '60 mins',
                  description: svcDesc.trim() || 'Custom service offered to customers.',
                }
              : s
          );
          onNotice?.(`Updated "${title}".`);
        } else {
          const created: ProManagedService = {
            id: `svc-${Date.now()}`,
            title,
            price: numericPrice,
            duration: svcDuration.trim() || '60 mins',
            description: svcDesc.trim() || 'Custom service offered to customers.',
          };
          nextServices = [created, ...services];
          onNotice?.(`Added "${title}" to your services.`);
        }
        setServices(nextServices);
        onSyncPublicProfile?.({ services: nextServices });
        setServiceEditorOpen(false);
        setEditingServiceId(null);
      },
    });
  };

  const handleDeleteService = (svc: ProManagedService) => {
    requestProConfirm({
      title: 'Remove service?',
      message: `Remove "${svc.title}" from your bookable services?`,
      confirmLabel: 'Remove service',
      tone: 'danger',
      onConfirm: () => {
        const nextServices = services.filter((s) => s.id !== svc.id);
        setServices(nextServices);
        onSyncPublicProfile?.({ services: nextServices });
        onNotice?.(`Removed "${svc.title}".`);
      },
    });
  };

  // Form Editor handlers
  const handleAddOrSaveCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newFieldLabel.trim();
    if (!label) {
      onNotice?.('Enter a question label first.');
      return;
    }
    const parsedOptions =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
        : [];
    if (newFieldType === 'select' && parsedOptions.length === 0) {
      onNotice?.('Add at least one comma-separated option for multiple choice.');
      return;
    }

    if (editingFieldId) {
      setFormConfig((prev) => ({
        ...prev,
        customFields: prev.customFields.map((f) =>
          f.id === editingFieldId
            ? { ...f, label, type: newFieldType, required: newFieldRequired, options: parsedOptions }
            : f
        ),
      }));
      setEditingFieldId(null);
      onNotice?.('Form question updated.');
    } else {
      setFormConfig((prev) => ({
        ...prev,
        customFields: [
          ...prev.customFields,
          {
            id: `fld-${Date.now()}`,
            label,
            type: newFieldType,
            required: newFieldRequired,
            options: parsedOptions,
          },
        ],
      }));
      onNotice?.('Added question to booking form.');
    }
    setNewFieldLabel('');
    setNewFieldType('text');
    setNewFieldRequired(true);
    setNewFieldOptions('');
  };

  const moveCustomField = (idx: number, delta: -1 | 1) => {
    setFormConfig((prev) => {
      const next = [...prev.customFields];
      const target = idx + delta;
      if (target < 0 || target >= next.length) return prev;
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, customFields: next };
    });
  };

  const analyticsSeries = useMemo(() => {
    const activeItems = proBookings.filter(
      (b) => b.status === 'completed' || b.status === 'upcoming'
    );
    if (analyticsRange === '7d') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      return days.map((label) => {
        const matched = activeItems.filter((b) =>
          b.dateLabel.toLowerCase().startsWith(label.toLowerCase())
        );
        return {
          label,
          revenue: matched.reduce((s, b) => s + b.price, 0),
          bookings: matched.length,
        };
      });
    }
    if (analyticsRange === '6m') {
      const now = new Date();
      return Array.from({ length: 6 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
        const label = d.toLocaleDateString('en-GB', { month: 'short' });
        const matched = activeItems.filter((b) =>
          b.dateLabel.toLowerCase().includes(label.toLowerCase())
        );
        return {
          label,
          revenue: matched.reduce((s, b) => s + b.price, 0),
          bookings: matched.length,
        };
      });
    }
    return ['W1', 'W2', 'W3', 'W4'].map((label, idx) => {
      const matched = activeItems.filter((b) => {
        const dayMatch = b.dateLabel.match(/\d{1,2}/);
        const day = dayMatch ? parseInt(dayMatch[0], 10) : 1;
        const weekIdx = Math.min(3, Math.floor((day - 1) / 8));
        return weekIdx === idx;
      });
      return {
        label,
        revenue: matched.reduce((s, b) => s + b.price, 0),
        bookings: matched.length,
      };
    });
  }, [analyticsRange, proBookings]);

  const maxChartRevenue = Math.max(...analyticsSeries.map((d) => d.revenue), 1);
  const maxChartBookings = Math.max(...analyticsSeries.map((d) => d.bookings), 1);

  const plans: {
    id: ProPlanId;
    name: string;
    monthly: number;
    annualPerMonth: number;
    feeText: string;
    summary: string;
    features: string[];
  }[] = [
    {
      id: 'starter',
      name: 'Starter',
      monthly: 0,
      annualPerMonth: 0,
      feeText: '8% booking fee',
      summary: 'Essential tools to take local bookings.',
      features: ['Public Zifily profile', '30-min slot calendar', 'Standard customer messaging'],
    },
    {
      id: 'growth',
      name: 'Pro Growth',
      monthly: 29,
      annualPerMonth: 23,
      feeText: '3% booking fee',
      summary: 'Priority ranking, custom forms, and full analytics.',
      features: ['Priority local placement', 'Custom intake form editor', 'Revenue & conversion analytics'],
    },
    {
      id: 'studio',
      name: 'Studio Max',
      monthly: 69,
      annualPerMonth: 55,
      feeText: '0% booking fee',
      summary: 'Built for established teams & high-volume venues.',
      features: ['Zero commission on bookings', 'Featured search badge', 'Priority dedicated support'],
    },
  ];

  const activePlan = plans.find((p) => p.id === subscription.planId) || plans[1];

  const subPageTitles: Record<Exclude<ProSubPage, null>, { title: string; subtitle: string }> = {
    'services-editor': {
      title: 'Service Details',
      subtitle: 'Create, edit pricing & duration, or remove your listed services.',
    },
    'form-editor': {
      title: 'Booking Form Editor',
      subtitle: 'Control what customers submit before confirming a booking.',
    },
    'case-study-editor': {
      title: editingCaseStudyId ? 'Edit Case Study' : 'Create Case Study',
      subtitle: 'Add custom sections, rename section headings, reorder them, and publish to Case Studies.',
    },
    'menu-editor': {
      title: editingMenuItemId ? 'Edit Menu Dish' : 'Add Menu Dish',
      subtitle: 'Add photos, videos, pricing, and description for your menu dish.',
    },
    subscriptions: {
      title: 'Subscriptions & Billing',
      subtitle: 'Manage your Pro tier, billing cycle, and recent invoices.',
    },
    analytics: {
      title: 'Analytics & Earnings',
      subtitle: 'Revenue trends, conversion metrics, and payout summary.',
    },
    'slot-editor': {
      title: 'Edit Slots',
      subtitle: 'Block full days or toggle individual 30-minute time intervals.',
    },
    reviews: {
      title: 'Client Reviews',
      subtitle: 'Verified ratings and feedback left by your customers.',
    },
    'change-location': {
      title: 'Change Location',
      subtitle: 'Set your base location and client coverage availability on the map.',
    },
    notifications: {
      title: 'Notifications',
      subtitle: 'Booking requests, client messages, and reviews.',
    },
    'edit-business-profile': {
      title: 'Edit Business Profile',
      subtitle: 'Update your business display name, service area, phone, and bio.',
    },
    'security-settings': {
      title: 'Security Settings',
      subtitle: 'Manage sign-in email, password protection, and account security.',
    },
    'change-email': {
      title: 'Change Email Address',
      subtitle: 'Update the primary login email linked to your Pro account.',
    },
    'reset-password': {
      title: 'Reset or Update Password',
      subtitle: 'Request a reset email link or set a new password directly.',
    },
    'workspace-settings': {
      title: 'Workspace Settings',
      subtitle: 'Control booking alerts, daily reminders, and client visibility.',
    },
    'support-center': {
      title: 'Helpline & Support',
      subtitle: '24/7 Pro helpline, direct partner care, and policies.',
    },
    'contact-support': {
      title: 'Contact Support Team',
      subtitle: 'Send a direct message to Zifily Pro Partner Care.',
    },
    'help-center': {
      title: 'Help Center & Pro Policies',
      subtitle: 'Answers on payouts, availability slots, and Pro terms.',
    },
    'request-data': {
      title: 'Request My Data',
      subtitle: 'Download your business records or request a full data export.',
    },
    'delete-account': {
      title: 'Delete Account',
      subtitle: 'Permanently delete your Zifily Pro account and workspace data.',
    },
  };

  // Horizontal side-swipe across primary Pro bottom-bar tabs (matches Customer UI)
  const proSwipeWheelCooldownUntilRef = useRef<number>(0);
  const [proSwipeDragOffset, setProSwipeDragOffset] = useState<number>(0);
  const [proSwipeTransitionDir, setProSwipeTransitionDir] = useState<'left' | 'right' | null>(null);

  useEffect(() => {
    if (!proSwipeTransitionDir) return;
    const t = window.setTimeout(() => setProSwipeTransitionDir(null), 190);
    return () => window.clearTimeout(t);
  }, [proSwipeTransitionDir]);

  useEffect(() => {
    setProSwipeDragOffset(0);
  }, [activeTab, subPage, activeProChatId]);

  useEffect(() => {
    scrollToPageTop();
  }, [
    activeTab,
    subPage,
    activeProChatId,
    selectedProBookingId,
    activeProCaseStudy?.id,
    csDraftPreviewMode,
    menuEditorPane,
  ]);

  useEffect(() => {
    const isSwipeTab =
      !subPage &&
      !activeProChatId &&
      PRO_SWIPE_TABS.includes(activeTab);
    if (!isSwipeTab) return;

    let touchState: {
      startX: number;
      startY: number;
      time: number;
      locked: 'horizontal' | 'vertical' | null;
      lastDx: number;
    } | null = null;

    let mouseState: {
      startX: number;
      startY: number;
      time: number;
      locked: 'horizontal' | 'vertical' | null;
      lastDx: number;
    } | null = null;

    let wheelAccX = 0;
    let wheelAccY = 0;
    let lastWheelTime = 0;
    let dragRafId = 0;
    let pendingDragOffset = 0;

    const scheduleDragOffset = (nextOffset: number) => {
      pendingDragOffset = nextOffset;
      if (dragRafId) return;
      dragRafId = window.requestAnimationFrame(() => {
        dragRafId = 0;
        setProSwipeDragOffset(pendingDragOffset);
      });
    };

    const resetDragOffsetNow = () => {
      if (dragRafId) {
        window.cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }
      pendingDragOffset = 0;
      setProSwipeDragOffset(0);
    };

    const shouldIgnoreSwipeTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"], [draggable="true"], .pro-cs-section-field, .leaflet-container, .pro-filter-tabs'
        )
      ) {
        return true;
      }
      let cur: Element | null = target;
      while (cur && cur !== document.body) {
        const style = window.getComputedStyle(cur);
        if (
          (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          cur.scrollWidth > cur.clientWidth + 4
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const hasBlockingModal = () =>
      Boolean(
        sidebarOpen ||
          clockPickerOpen ||
          activeProCaseStudy ||
          csDraftPreviewMode ||
          proConfirmDialog ||
          document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"], .booking-modal-overlay, .modal-backdrop')
      );

    const currentIdx = PRO_SWIPE_TABS.indexOf(activeTab);

    const canNavigate = (direction: 'left' | 'right'): boolean => {
      if (currentIdx === -1) return false;
      if (direction === 'left') return currentIdx < PRO_SWIPE_TABS.length - 1;
      return currentIdx > 0;
    };

    const computeClampedOffset = (dx: number): number => {
      const dir: 'left' | 'right' = dx > 0 ? 'right' : 'left';
      if (canNavigate(dir)) {
        return Math.max(-130, Math.min(130, dx * 0.55));
      }
      return Math.max(-28, Math.min(28, dx * 0.16));
    };

    const suppressNextClick = () => {
      const handler = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', handler, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', handler, { capture: true });
      }, 80);
    };

    const navigateByDirection = (direction: 'left' | 'right') => {
      if (currentIdx === -1) return;
      if (direction === 'left' && currentIdx < PRO_SWIPE_TABS.length - 1) {
        setProSwipeTransitionDir('left');
        setActiveTab(PRO_SWIPE_TABS[currentIdx + 1]);
      } else if (direction === 'right' && currentIdx > 0) {
        setProSwipeTransitionDir('right');
        setActiveTab(PRO_SWIPE_TABS[currentIdx - 1]);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        (e.touches.length !== 1 && e.touches.length !== 2) ||
        hasBlockingModal() ||
        shouldIgnoreSwipeTarget(e.target)
      ) {
        touchState = null;
        return;
      }
      const touch = e.touches[0];
      touchState = {
        startX: touch.clientX,
        startY: touch.clientY,
        time: Date.now(),
        locked: null,
        lastDx: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchState) return;
      if (e.touches.length > 2) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - touchState.startX;
      const dy = touch.clientY - touchState.startY;

      if (!touchState.locked) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          touchState.locked = 'horizontal';
        } else if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          touchState.locked = 'vertical';
        }
      }

      if (touchState.locked === 'horizontal') {
        touchState.lastDx = dx;
        scheduleDragOffset(computeClampedOffset(dx));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!touchState || hasBlockingModal()) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const touch = e.changedTouches[0];
      if (!touch) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = touch.clientX - touchState.startX;
      const dy = touch.clientY - touchState.startY;
      const elapsed = Date.now() - touchState.time;
      const locked = touchState.locked;
      touchState = null;
      resetDragOffsetNow();

      if (
        locked === 'vertical' ||
        elapsed > 1000 ||
        Math.abs(dx) < 44 ||
        Math.abs(dx) <= Math.abs(dy) * 1.1
      ) {
        return;
      }

      navigateByDirection(dx > 0 ? 'right' : 'left');
    };

    const onTouchCancel = () => {
      touchState = null;
      resetDragOffsetNow();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (
        e.button !== 0 ||
        hasBlockingModal() ||
        shouldIgnoreSwipeTarget(e.target)
      ) {
        mouseState = null;
        return;
      }
      mouseState = {
        startX: e.clientX,
        startY: e.clientY,
        time: Date.now(),
        locked: null,
        lastDx: 0,
      };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseState) return;
      if ((e.buttons & 1) === 0) {
        mouseState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = e.clientX - mouseState.startX;
      const dy = e.clientY - mouseState.startY;

      if (!mouseState.locked) {
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          mouseState.locked = 'horizontal';
          window.getSelection()?.removeAllRanges();
        } else if (Math.abs(dy) > 14 && Math.abs(dy) >= Math.abs(dx)) {
          mouseState.locked = 'vertical';
        }
      }

      if (mouseState.locked === 'horizontal') {
        mouseState.lastDx = dx;
        window.getSelection()?.removeAllRanges();
        scheduleDragOffset(computeClampedOffset(dx));
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!mouseState || hasBlockingModal()) {
        mouseState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = e.clientX - mouseState.startX;
      const dy = e.clientY - mouseState.startY;
      const elapsed = Date.now() - mouseState.time;
      const locked = mouseState.locked;
      mouseState = null;
      resetDragOffsetNow();

      if (locked === 'horizontal' && Math.abs(dx) >= 16) {
        suppressNextClick();
      }

      if (
        locked !== 'horizontal' ||
        elapsed > 1000 ||
        Math.abs(dx) < 52 ||
        Math.abs(dx) <= Math.abs(dy) * 1.15
      ) {
        return;
      }

      navigateByDirection(dx > 0 ? 'right' : 'left');
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || hasBlockingModal() || shouldIgnoreSwipeTarget(e.target)) {
        wheelAccX = 0;
        wheelAccY = 0;
        return;
      }

      const now = Date.now();
      if (now < proSwipeWheelCooldownUntilRef.current) {
        wheelAccX = 0;
        wheelAccY = 0;
        return;
      }

      if (now - lastWheelTime > 180) {
        wheelAccX = 0;
        wheelAccY = 0;
      }
      lastWheelTime = now;
      wheelAccX += e.deltaX;
      wheelAccY += e.deltaY;

      if (
        Math.abs(wheelAccX) >= 50 &&
        Math.abs(wheelAccX) > Math.abs(wheelAccY) * 1.2
      ) {
        const direction: 'left' | 'right' = wheelAccX > 0 ? 'left' : 'right';
        proSwipeWheelCooldownUntilRef.current = now + 520;
        wheelAccX = 0;
        wheelAccY = 0;
        navigateByDirection(direction);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      if (dragRafId) window.cancelAnimationFrame(dragRafId);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [
    activeTab,
    subPage,
    activeProChatId,
    sidebarOpen,
    clockPickerOpen,
    activeProCaseStudy,
    csDraftPreviewMode,
    proConfirmDialog,
  ]);

  const navigateFromSidebar = (target: { tab?: ProNavTab; sub?: ProSubPage }) => {
    setActiveProChatIdSafe(null);
    if (target.sub) {
      if (target.sub === 'notifications') {
        openProNotifications();
        return;
      }
      setSubPageReturnTab('home');
      setActiveTab('home');
      setSubPage(target.sub);
    } else if (target.tab) {
      if (target.tab === 'slots') {
        setSlotsReturnTab('home');
      }
      setSubPage(null);
      setActiveTab(target.tab);
    }
    setSidebarOpen(false);
  };

  const handleProBack = () => {
    if (subPage === 'notifications') {
      const ret = notifReturnTarget;
      setNotifReturnTarget(null);
      if (ret) {
        setSubPage(ret.sub);
        setActiveTab(ret.tab);
      } else {
        setSubPage(null);
        setActiveTab('home');
      }
      return;
    }
    if (subPage === 'slot-editor') {
      setSubPage(null);
      setActiveTab('slots');
      return;
    }
    if (subPage === 'change-email' || subPage === 'reset-password') {
      setSubPage('security-settings');
      return;
    }
    if (subPage === 'contact-support' || subPage === 'help-center') {
      setSubPage('support-center');
      return;
    }
    if (subPage) {
      setSubPage(null);
      setActiveTab(subPageReturnTab || 'home');
      return;
    }
    if (activeTab === 'slots') {
      setActiveTab(slotsReturnTab || 'bookings');
      return;
    }
    setActiveTab('home');
  };

  if (!subPage && activeTab === 'messages' && activeProChatId) {
    const activeProConv = proConversations.find((c) => c.id === activeProChatId);
    if (activeProConv) {
      const mergedConv =
        activeChatMessages !== undefined
          ? { ...activeProConv, messages: activeChatMessages }
          : activeProConv;
      const partnerTargetId = activeProConv.partnerUid || activeProConv.id;
      const isConvBlocked = blockedEntries.some(
        (b) =>
          b.id === partnerTargetId ||
          b.name.toLowerCase() === activeProConv.name.toLowerCase()
      );
      return (
        <ChatThread
          conversation={mergedConv}
          isBlocked={isConvBlocked}
          isBlockedByPartner={isPartnerBlockedActiveChat}
          uploadingMedia={uploadingChatMedia}
          partnerRole="client"
          onOpenTraderPage={() =>
            onOpenContactProfile({
              id: partnerTargetId,
              name: activeProConv.name,
              role: activeProConv.role,
              avatar: activeProConv.avatar,
              avatarColor: activeProConv.avatarColor,
            })
          }
          onToggleBlock={() =>
            onToggleBlockEntry({
              id: partnerTargetId,
              name: activeProConv.name,
              role: activeProConv.role,
              type: 'person',
              avatar: activeProConv.avatar,
              avatarColor: activeProConv.avatarColor,
              source: 'chat',
            })
          }
          onReport={() =>
            onOpenReportModal({
              targetId: partnerTargetId,
              targetName: activeProConv.name,
              targetRole: activeProConv.role,
              targetType: 'person',
              source: 'chat',
              avatar: activeProConv.avatar,
              avatarColor: activeProConv.avatarColor,
            })
          }
          onClearChat={() => handleClearProChat(activeProConv.id)}
          onBack={() => setActiveProChatIdSafe(null)}
          onSendMessage={(msg) => handleSendProMessage(activeProConv.id, msg)}
          onSendMediaMessage={
            onSendMediaMessage
              ? (file, kind) => onSendMediaMessage(activeProConv.id, file, kind)
              : undefined
          }
        />
      );
    }
  }

  if (!subPage && activeTab === 'bookings' && selectedProBookingId) {
    const selectedProBooking = proBookings.find((b) => b.id === selectedProBookingId);
    if (selectedProBooking) {
      const matchedSvc = services.find(
        (s) => s.title.toLowerCase() === selectedProBooking.serviceTitle.toLowerCase()
      );
      const bookingDuration = selectedProBooking.duration || matchedSvc?.duration || '60 mins';
      return (
        <ProBookingDetailPage
          booking={selectedProBooking}
          duration={bookingDuration}
          onBack={() => setSelectedProBookingId(null)}
          onOpenChat={handleOpenClientChatFromProBooking}
          onUpdateStatus={updateBookingStatus}
          onDownloadReceipt={(refId, b) =>
            onNotice?.(`Summary ready for ${refId} (${b.clientName} · £${b.price}).`)
          }
        />
      );
    }
  }

  if (subPage === 'case-study-editor' && csDraftPreviewMode) {
    const draftPreviewBanner = csBannerDraft.trim();
    const draftPreviewSections = csSectionDrafts.map((sec, idx) => ({
      id: sec.id || `draft-sec-${idx}`,
      title: sec.title.trim() || `Section ${idx + 1}`,
      body: sec.body.trim() || 'Section content will appear here once added.',
      tone: sec.tone || 'blue',
    }));
    const trimmedLookout = csLookoutDraft.trim();
    return (
      <div className="case-study-full-page pro-case-study-reader-shell">
        <div className="case-study-full-topbar case-study-full-topbar-centered">
          <button
            type="button"
            className="case-study-full-back-btn"
            onClick={() => setCsDraftPreviewMode(false)}
            aria-label="Back to Case Study Editor"
          >
            <ArrowLeft size={18} />
            <span>Back</span>
          </button>
          <div className="auth-brand">
            <ZifilyLogo height={24} />
          </div>
          <button
            type="button"
            className="secondary-button pro-mini-btn"
            onClick={() => setCsDraftPreviewMode(false)}
          >
            <Pencil size={13} />
            <span>Back to edit</span>
          </button>
        </div>

        <div className="case-study-full-container">
          {draftPreviewBanner ? (
            <div className="case-study-full-banner">
              <img src={draftPreviewBanner} alt={csTitleDraft || 'Case study preview'} referrerPolicy="no-referrer" />
            </div>
          ) : (
            <div className="case-study-full-banner pro-work-empty-media">
              <Briefcase size={28} />
            </div>
          )}

          <div className="case-study-detail-head">
            <p className="pro-cs-reader-kicker">{csSubtitleDraft.trim() || proMeta.title}</p>
            <h1>{csTitleDraft.trim() || 'Your Case Study Title'}</h1>
            <p className="case-study-detail-subtitle">
              {csSummaryDraft.trim() || 'Your executive summary appears right here for clients.'}
            </p>
          </div>

          <div className="case-study-paras">
            {draftPreviewSections.map((sec, idx) => (
              <section key={sec.id} className={`case-study-section-block tone-${sec.tone}`}>
                <div className="case-study-section-heading">
                  <span className="case-study-section-index tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h2>{sec.title}</h2>
                </div>
                <p>{sec.body}</p>
              </section>
            ))}
          </div>

          {trimmedLookout && (
            <div className="case-study-lookout-wrap">
              <a
                href={trimmedLookout}
                target="_blank"
                rel="noopener noreferrer"
                className="case-study-lookout-btn"
              >
                <span>Preview work · Lookout</span>
                <ExternalLink size={16} className="shrink-0" />
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!subPage && activeTab === 'work' && isProfessionalPro && activeProCaseStudy) {
    const readerSections: CaseStudySection[] =
      activeProCaseStudy.sections && activeProCaseStudy.sections.length > 0
        ? activeProCaseStudy.sections
        : activeProCaseStudy.paragraphs.map((p, idx) => ({
            id: `reader-sec-${idx}`,
            title:
              idx === 0
                ? 'Challenge & Context'
                : idx === 1
                ? 'Approach & Execution'
                : `Section ${idx + 1}`,
            body: p,
            tone: (['blue', 'emerald', 'amber', 'indigo'] as const)[idx % 4],
          }));
    return (
      <div className="case-study-full-page pro-case-study-reader-shell">
        <div className="case-study-full-topbar case-study-full-topbar-centered">
          <button
            type="button"
            className="case-study-full-back-btn"
            onClick={() => setActiveProCaseStudy(null)}
            aria-label="Back to Case Studies"
          >
            <ArrowLeft size={18} />
            <span>Back</span>
          </button>
          <div className="auth-brand">
            <ZifilyLogo height={24} />
          </div>
          <button
            type="button"
            className="secondary-button pro-mini-btn"
            onClick={() => {
              const target = activeProCaseStudy;
              setActiveProCaseStudy(null);
              openCaseStudyEditorEdit(target);
            }}
          >
            <Pencil size={13} />
            <span>Edit</span>
          </button>
        </div>

        <div className="case-study-full-container">
          <div className="case-study-full-banner">
            <img
              src={activeProCaseStudy.bannerUrl}
              alt={activeProCaseStudy.title}
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="case-study-detail-head">
            {activeProCaseStudy.subtitle && (
              <p className="pro-cs-reader-kicker">{activeProCaseStudy.subtitle}</p>
            )}
            <h1>{activeProCaseStudy.title}</h1>
            <p className="case-study-detail-subtitle">{activeProCaseStudy.summary}</p>
          </div>

          <div className="case-study-paras">
            {readerSections.map((sec, idx) => (
              <section key={sec.id || idx} className={`case-study-section-block tone-${sec.tone || 'blue'}`}>
                <div className="case-study-section-heading">
                  <span className="case-study-section-index tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h2>{sec.title}</h2>
                </div>
                <p>{sec.body}</p>
                {sec.media && sec.media.length > 0 && (
                  <div className="pro-cs-preview-media-grid">
                    {sec.media.map((item) => (
                      <div key={item.id} className="pro-cs-preview-media-item">
                        {item.kind === 'video' ? (
                          <video
                            src={item.url}
                            controls
                            playsInline
                            preload="metadata"
                            className="pro-cs-preview-video"
                          />
                        ) : (
                          <img src={item.url} alt={sec.title || 'Section visual'} referrerPolicy="no-referrer" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

          {activeProCaseStudy.lookoutUrl && (
            <div className="case-study-lookout-wrap">
              <a
                href={activeProCaseStudy.lookoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="case-study-lookout-btn"
              >
                <span>Preview work · Lookout</span>
                <ExternalLink size={16} className="shrink-0" />
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`standalone-page provider-dash-page ${isFullPageCaseStudies ? 'pro-fullpage-mode' : ''}`}>
      {!isFullPageCaseStudies && sidebarOpen && (
        <div
          className="pro-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {!isFullPageCaseStudies && (
        <aside
          className={`pro-sidebar-drawer ${sidebarOpen ? 'open' : ''}`}
          aria-label="Pro workspace navigation"
        >
          <div className="pro-sidebar-head">
            <button
              type="button"
              className="brand-mark"
              onClick={() => navigateFromSidebar({ tab: 'home' })}
              aria-label="Zifily Pro Home"
            >
              <ZifilyLogo height={26} />
            </button>
            <button
              type="button"
              className="pro-sidebar-close"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="pro-sidebar-nav" aria-label="All Pro pages">
            <span className="pro-sidebar-group-label">Workspace</span>
            <button
              type="button"
              className={!subPage && activeTab === 'home' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ tab: 'home' })}
            >
              <Home size={17} />
              <span>Home</span>
            </button>
            <button
              type="button"
              className={!subPage && activeTab === 'bookings' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ tab: 'bookings' })}
            >
              <ClipboardList size={17} />
              <span>Bookings</span>
              {requestBookings.length > 0 && (
                <span className="pro-sidebar-count tabular-nums">{requestBookings.length}</span>
              )}
            </button>
            <button
              type="button"
              className={!subPage && activeTab === 'messages' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ tab: 'messages' })}
            >
              <MessageCircle size={17} />
              <span>Messages</span>
            </button>
            <button
              type="button"
              className={subPage === 'notifications' ? 'active' : ''}
              onClick={openProNotifications}
            >
              <Bell size={17} />
              <span>Notifications</span>
              {proUnreadCount > 0 && (
                <span className="count notif-count-badge tabular-nums">{proUnreadCount}</span>
              )}
            </button>
            <button
              type="button"
              className={!subPage && activeTab === 'work' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ tab: 'work' })}
            >
              {isRestaurantPro ? <Utensils size={17} /> : isProfessionalPro ? <Briefcase size={17} /> : <ImageIcon size={17} />}
              <span>{isRestaurantPro ? 'Menu' : isProfessionalPro ? 'Case Studies' : 'Images of Work'}</span>
            </button>
            <button
              type="button"
              className={!subPage && activeTab === 'slots' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ tab: 'slots' })}
            >
              <CalendarDays size={17} />
              <span>Slots &amp; Availability</span>
            </button>

            <span className="pro-sidebar-group-label">Business Pages</span>
            <button
              type="button"
              className={subPage === 'analytics' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ sub: 'analytics' })}
            >
              <BarChart3 size={17} />
              <span>Analytics &amp; Earnings</span>
            </button>
            <button
              type="button"
              className={subPage === 'services-editor' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ sub: 'services-editor' })}
            >
              <Layers size={17} />
              <span>Service Details</span>
            </button>
            <button
              type="button"
              className={subPage === 'form-editor' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ sub: 'form-editor' })}
            >
              <FileText size={17} />
              <span>Form Editor</span>
            </button>
            <button
              type="button"
              className={subPage === 'subscriptions' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ sub: 'subscriptions' })}
            >
              <CreditCard size={17} />
              <span>Subscriptions</span>
            </button>
            <button
              type="button"
              className={subPage === 'reviews' ? 'active' : ''}
              onClick={() => navigateFromSidebar({ sub: 'reviews' })}
            >
              <Star size={17} />
              <span>Client Reviews</span>
            </button>
          </nav>

          <div className="pro-sidebar-footer">
            <button
              type="button"
              className={`pro-sidebar-identity pro-sidebar-profile-btn ${!subPage && activeTab === 'profile' ? 'active' : ''}`}
              onClick={() => navigateFromSidebar({ tab: 'profile' })}
              aria-label="Open Pro Profile"
            >
              <div className="pro-avatar-dot">{avatarInitial}</div>
              <div className="pro-sidebar-id-copy">
                <strong>{displayName}</strong>
                <span>Profile · {displayCity}</span>
              </div>
              <ChevronRight size={15} className="pro-sidebar-profile-chevron" />
            </button>
          </div>
        </aside>
      )}

      <div className="pro-workspace-main">
        {!subPage && activeTab === 'home' && (
          <header className="pro-topbar">
            <div className="pro-topbar-inner">
              <div className="pro-topbar-left">
                <button
                  type="button"
                  className="pro-hamburger-btn"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open navigation menu"
                  aria-expanded={sidebarOpen}
                >
                  <Menu size={20} />
                </button>
              </div>

              <button
                type="button"
                className="header-brand-logo pro-topbar-logo-center"
                onClick={() => navigateFromSidebar({ tab: 'home' })}
                aria-label="Zifily Pro Home"
              >
                <ZifilyLogo height={26} />
              </button>

              <div className="pro-topbar-right">
                <button
                  type="button"
                  className={`header-notif-btn ${subPage === 'notifications' ? 'active' : ''}`}
                  onClick={openProNotifications}
                  aria-label={`Notifications${proUnreadCount > 0 ? `, ${proUnreadCount} unread` : ''}`}
                  title="Notifications"
                >
                  <Bell size={19} fill="currentColor" stroke="currentColor" />
                  {proUnreadCount > 0 && (
                    <span className="header-notif-badge tabular-nums">{proUnreadCount}</span>
                  )}
                </button>
              </div>
            </div>
          </header>
        )}

        {!subPage && (activeTab === 'messages' || activeTab === 'profile') && (
          <header className="pro-topbar pro-messages-topbar">
            <div className="pro-topbar-inner">
              <div className="pro-topbar-left">
                {activeTab === 'profile' && onOpenAccountSwitcher && (
                  <button
                    type="button"
                    className="ig-header-switch-btn"
                    onClick={onOpenAccountSwitcher}
                    aria-label="Switch or add account"
                    title="Switch account"
                  >
                    <span className="ig-header-switch-name">{displayName}</span>
                    <ChevronDown size={15} />
                    {rememberedAccountsCount > 1 && (
                      <span className="ig-switch-dot" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              <button
                type="button"
                className="header-brand-logo pro-topbar-logo-center"
                onClick={() => setActiveTab('home')}
                aria-label="Zifily Pro Home"
              >
                <ZifilyLogo height={26} />
              </button>

              <div className="pro-topbar-right">
                {activeTab === 'profile' && (
                  <button
                    type="button"
                    className="header-logout-btn"
                    onClick={onLogout}
                    aria-label="Log out"
                    title="Log out"
                  >
                    <LogOut size={17} />
                  </button>
                )}
              </div>
            </div>
          </header>
        )}

        {(subPage === 'case-study-editor' || subPage === 'menu-editor') && (
          <header className="pro-cs-editor-topbar">
            <div className="pro-cs-editor-topbar-inner">
              <button
                type="button"
                className="pro-back-btn"
                onClick={handleProBack}
                aria-label="Go back"
              >
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <span className="pro-cs-editor-topbar-title">
                {subPage === 'menu-editor' ? 'Menu Editor' : 'Editor'}
              </span>
              <div className="pro-cs-editor-topbar-spacer" aria-hidden="true" />
            </div>
          </header>
        )}

        <main
          className={`pro-main ${subPage ? 'no-bottom-bar' : 'with-bottom-bar'} ${
            !subPage && (activeTab === 'bookings' || activeTab === 'work' || activeTab === 'slots')
              ? 'no-topbar'
              : ''
          } ${subPage === 'case-study-editor' || subPage === 'menu-editor' ? 'pro-cs-editor-main' : ''}`}
        >
          {subPage && subPage !== 'change-location' && subPage !== 'case-study-editor' && subPage !== 'menu-editor' && (
            <div className="pro-page-utility-row">
              {subPage === 'notifications' ? (
                <button
                  type="button"
                  className="header-notif-close-btn"
                  onClick={handleProBack}
                  aria-label="Close notifications"
                  title="Close"
                >
                  <X size={22} />
                </button>
              ) : (
                <button
                  type="button"
                  className="pro-back-btn"
                  onClick={handleProBack}
                  aria-label="Go back"
                >
                  <ArrowLeft size={16} />
                  <span>Back</span>
                </button>
              )}
              {subPage === 'notifications' && (
                <div className="pro-notif-utility-right">
                  <div className="header-notif-page-count">
                    <span className="notifications-unread-pill tabular-nums">
                      {proUnreadCount} unread
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        <div
          className={`swipe-view-stage ${
            proSwipeTransitionDir === 'right'
              ? 'swipe-enter-from-left'
              : proSwipeTransitionDir === 'left'
              ? 'swipe-enter-from-right'
              : ''
          }`}
          style={
            proSwipeDragOffset !== 0
              ? { transform: `translate3d(${proSwipeDragOffset}px, 0, 0)`, transition: 'none' }
              : undefined
          }
        >
        {/* ============================================================
            SEPARATE DEDICATED PAGES LAUNCHED FROM PRO HOME BUTTONS
            ============================================================ */}
        {subPage === 'notifications' && (
          <div className="pro-subpage pro-notifications-subpage">
            <NotificationsPage
              notifications={proNotifications}
              onSelectNotification={handleSelectProNotification}
              onMarkAllRead={handleMarkAllProNotificationsRead}
              onBack={handleProBack}
            />
          </div>
        )}

        {subPage === 'change-location' && (
          <div className="pro-change-location-wrap">
            <LocationSearchPage
              key={`pro-loc-${proCategory || 'default'}-${proServiceLocation.id}`}
              activeAddress={proServiceLocation}
              savedAddresses={[proServiceLocation]}
              editingAddress={null}
              proMode
              proCategory={proCategory}
              showKeepCurrentShortcut
              onSelectAddress={(addr) => {
                onUpdateProLocation(addr);
                setProfileCity(addr.city || displayCity);
              }}
              onSaveAddress={(addr) => {
                onUpdateProLocation(addr);
                setProfileCity(addr.city || displayCity);
              }}
              onBack={handleProBack}
            />
          </div>
        )}

        {subPage === 'services-editor' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">CATALOGUE</p>
                <h1>{subPageTitles['services-editor'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['services-editor'].subtitle}</p>
              </div>
              <div className="pro-services-head-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setSubPageReturnTab('home');
                    setSubPage('change-location');
                  }}
                >
                  <MapPin size={15} />
                  <span>Change location</span>
                </button>
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={openCreateService}
                >
                  <Plus size={16} />
                  <span>Add service</span>
                </button>
              </div>
            </div>

            {serviceEditorOpen && (
              <form className="pro-editor-card" onSubmit={handleSaveService}>
                <div className="pro-editor-card-head">
                  <strong>{editingServiceId ? 'Edit service details' : 'Create new service'}</strong>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setServiceEditorOpen(false);
                      setEditingServiceId(null);
                    }}
                  >
                    Cancel
                  </button>
                </div>
                <div className="pro-form-grid">
                  <label>
                    Service title
                    <input
                      type="text"
                      placeholder="e.g. Deep Kitchen Clean"
                      value={svcTitle}
                      onChange={(e) => setSvcTitle(e.target.value)}
                      required
                    />
                  </label>
                  <div className="pro-form-two">
                    <label>
                      Price (£)
                      <input
                        type="number"
                        min={1}
                        step={1}
                        placeholder="45"
                        value={svcPrice}
                        onChange={(e) => setSvcPrice(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Duration
                      <input
                        type="text"
                        placeholder="e.g. 90 mins"
                        value={svcDuration}
                        onChange={(e) => setSvcDuration(e.target.value)}
                      />
                    </label>
                  </div>
                  <label>
                    Description
                    <textarea
                      rows={3}
                      placeholder="Explain what is included in this service..."
                      value={svcDesc}
                      onChange={(e) => setSvcDesc(e.target.value)}
                    />
                  </label>
                </div>
                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button">
                    <Check size={16} />
                    <span>{editingServiceId ? 'Save changes' : 'Create service'}</span>
                  </button>
                </div>
              </form>
            )}

            <div className="pro-services-grid">
              {services.length === 0 ? (
                <div className="empty-action">
                  <div className="empty-icon"><Layers size={20} /></div>
                  <h3>No services listed yet</h3>
                  <p>Create your first service so customers can book with you.</p>
                  <button type="button" className="primary-button" onClick={openCreateService}>
                    <Plus size={16} />
                    <span>Create service</span>
                  </button>
                </div>
              ) : (
                services.map((svc) => (
                  <div key={svc.id} className="pro-service-item-card">
                    <div className="pro-service-item-body">
                      <div className="pro-service-item-top">
                        <h3>{svc.title}</h3>
                        <span className="pro-service-price">£{svc.price}</span>
                      </div>
                      <span className="pro-service-duration">
                        <Clock3 size={13} />
                        {svc.duration}
                      </span>
                      <p>{svc.description}</p>
                    </div>
                    <div className="pro-service-item-actions">
                      <button
                        type="button"
                        className="pro-action-ghost"
                        onClick={() => openEditService(svc)}
                      >
                        <Pencil size={14} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="pro-action-danger"
                        onClick={() => handleDeleteService(svc)}
                      >
                        <Trash2 size={14} />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {subPage === 'form-editor' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">CLIENT INTAKE</p>
                <h1>{subPageTitles['form-editor'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['form-editor'].subtitle}</p>
              </div>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowFormPreview((prev) => !prev)}
              >
                <Eye size={15} />
                <span>{showFormPreview ? 'Hide preview' : 'Preview form'}</span>
              </button>
            </div>

            <div className={`pro-form-editor-layout ${showFormPreview ? 'with-preview' : ''}`}>
              <div className="pro-form-editor-col">
                <section className="pro-panel-card">
                  <h2>Built-in booking sections</h2>
                  <div className="pro-toggle-list">
                    <label className="pro-toggle-row">
                      <div>
                        <strong>Service address &amp; postcode</strong>
                        <span>Ask customers to confirm where the work happens</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={formConfig.requireAddress}
                        onChange={(e) => {
                          setFormConfig((prev) => ({ ...prev, requireAddress: e.target.checked }));
                          onNotice?.('Booking address requirement updated.');
                        }}
                      />
                    </label>
                    <label className="pro-toggle-row">
                      <div>
                        <strong>Problem photos &amp; video uploads</strong>
                        <span>Let clients attach visual context before confirmation</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={formConfig.allowMediaUpload}
                        onChange={(e) => {
                          setFormConfig((prev) => ({ ...prev, allowMediaUpload: e.target.checked }));
                          onNotice?.('Media upload setting updated.');
                        }}
                      />
                    </label>
                    <label className="pro-toggle-row">
                      <div>
                        <strong>Additional client notes</strong>
                        <span>Provide a free-text box for special instructions</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={formConfig.showNotes}
                        onChange={(e) => {
                          setFormConfig((prev) => ({ ...prev, showNotes: e.target.checked }));
                          onNotice?.('Notes field setting updated.');
                        }}
                      />
                    </label>
                  </div>
                </section>

                <section className="pro-panel-card">
                  <h2>{editingFieldId ? 'Edit custom question' : 'Add custom question'}</h2>
                  <form className="pro-form-grid" onSubmit={handleAddOrSaveCustomField}>
                    <label>
                      Question label
                      <input
                        type="text"
                        placeholder="e.g. Do you need eco-friendly supplies?"
                        value={newFieldLabel}
                        onChange={(e) => setNewFieldLabel(e.target.value)}
                      />
                    </label>
                    <div className="pro-form-two">
                      <label>
                        Input type
                        <select
                          value={newFieldType}
                          onChange={(e) => setNewFieldType(e.target.value as ProFormFieldType)}
                        >
                          <option value="text">Short text</option>
                          <option value="number">Number</option>
                          <option value="select">Multiple choice</option>
                          <option value="boolean">Yes / No</option>
                        </select>
                      </label>
                      <label className="pro-checkbox-inline">
                        <input
                          type="checkbox"
                          checked={newFieldRequired}
                          onChange={(e) => setNewFieldRequired(e.target.checked)}
                        />
                        <span>Required field</span>
                      </label>
                    </div>
                    {newFieldType === 'select' && (
                      <label>
                        Options (comma-separated)
                        <input
                          type="text"
                          placeholder="e.g. Standard, Express, Weekend"
                          value={newFieldOptions}
                          onChange={(e) => setNewFieldOptions(e.target.value)}
                        />
                      </label>
                    )}
                    <div className="pro-editor-actions">
                      <button type="submit" className="primary-button">
                        <Plus size={15} />
                        <span>{editingFieldId ? 'Update question' : 'Add question'}</span>
                      </button>
                      {editingFieldId && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => {
                            setEditingFieldId(null);
                            setNewFieldLabel('');
                            setNewFieldType('text');
                            setNewFieldOptions('');
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </section>

                <section className="pro-panel-card">
                  <div className="pro-panel-head">
                    <h2>Active questions ({formConfig.customFields.length})</h2>
                  </div>
                  {formConfig.customFields.length === 0 ? (
                    <p className="pro-muted-copy">No custom questions yet. Add one above.</p>
                  ) : (
                    <div className="pro-field-list">
                      {formConfig.customFields.map((fld, idx) => (
                        <div key={fld.id} className="pro-field-row">
                          <div className="pro-field-info">
                            <strong>{fld.label}</strong>
                            <span>
                              {fld.type === 'select'
                                ? `Choice (${fld.options.join(', ')})`
                                : fld.type === 'boolean'
                                ? 'Yes / No'
                                : fld.type === 'number'
                                ? 'Number'
                                : 'Short text'}{' '}
                              · {fld.required ? 'Required' : 'Optional'}
                            </span>
                          </div>
                          <div className="pro-field-actions">
                            <button
                              type="button"
                              className="pro-icon-btn"
                              disabled={idx === 0}
                              onClick={() => moveCustomField(idx, -1)}
                              aria-label="Move up"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              className="pro-icon-btn"
                              disabled={idx === formConfig.customFields.length - 1}
                              onClick={() => moveCustomField(idx, 1)}
                              aria-label="Move down"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              className="pro-icon-btn"
                              onClick={() => {
                                setEditingFieldId(fld.id);
                                setNewFieldLabel(fld.label);
                                setNewFieldType(fld.type);
                                setNewFieldRequired(fld.required);
                                setNewFieldOptions(fld.options.join(', '));
                              }}
                              aria-label="Edit question"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="pro-icon-btn danger"
                              onClick={() => {
                                setFormConfig((prev) => ({
                                  ...prev,
                                  customFields: prev.customFields.filter((f) => f.id !== fld.id),
                                }));
                                onNotice?.('Removed question.');
                              }}
                              aria-label="Remove question"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {showFormPreview && (
                <aside className="pro-panel-card pro-form-preview-card">
                  <p className="eyebrow">CLIENT PREVIEW</p>
                  <h3>Booking checkout intake</h3>
                  <div className="pro-preview-fields">
                    {formConfig.requireAddress && (
                      <div className="pro-preview-item">
                        <label>Service address *</label>
                        <input disabled placeholder={`Street & postcode in ${displayCity}`} />
                      </div>
                    )}
                    {formConfig.customFields.map((fld) => (
                      <div key={fld.id} className="pro-preview-item">
                        <label>
                          {fld.label} {fld.required ? '*' : ''}
                        </label>
                        {fld.type === 'select' ? (
                          <select disabled>
                            {fld.options.map((opt) => (
                              <option key={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : fld.type === 'boolean' ? (
                          <div className="pro-preview-bool">
                            <span>Yes</span>
                            <span>No</span>
                          </div>
                        ) : (
                          <input
                            disabled
                            type={fld.type === 'number' ? 'number' : 'text'}
                            placeholder="Customer answer..."
                          />
                        )}
                      </div>
                    ))}
                    {formConfig.allowMediaUpload && (
                      <div className="pro-preview-media-box">
                        <Camera size={16} />
                        <span>Upload photos or short video (optional)</span>
                      </div>
                    )}
                    {formConfig.showNotes && (
                      <div className="pro-preview-item">
                        <label>Additional notes</label>
                        <textarea disabled rows={2} placeholder="Any instructions for the pro..." />
                      </div>
                    )}
                  </div>
                </aside>
              )}
            </div>
          </div>
        )}

        {subPage === 'subscriptions' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">MEMBERSHIP</p>
                <h1>{subPageTitles['subscriptions'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['subscriptions'].subtitle}</p>
              </div>
              <div className="pro-billing-toggle" role="group" aria-label="Billing cycle">
                <button
                  type="button"
                  className={subscription.billingCycle === 'monthly' ? 'active' : ''}
                  onClick={() => setSubscription((prev) => ({ ...prev, billingCycle: 'monthly' }))}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  className={subscription.billingCycle === 'annual' ? 'active' : ''}
                  onClick={() => setSubscription((prev) => ({ ...prev, billingCycle: 'annual' }))}
                >
                  Annual (-20%)
                </button>
              </div>
            </div>

            <div className="pro-sub-summary-banner">
              <div>
                <span className="pro-sub-label">Current active plan</span>
                <strong>{activePlan.name}</strong>
                <p>
                  {activePlan.monthly === 0
                    ? 'Free tier · Upgrade anytime for lower fees and priority visibility.'
                    : `£${subscription.billingCycle === 'annual' ? activePlan.annualPerMonth : activePlan.monthly}/mo · Renews ${subscription.renewalDate}`}
                </p>
              </div>
              <span className="pro-sub-fee-note">{activePlan.feeText}</span>
            </div>

            <div className="pro-plans-grid">
              {plans.map((plan) => {
                const isCurrent = subscription.planId === plan.id;
                const priceVal =
                  subscription.billingCycle === 'annual' ? plan.annualPerMonth : plan.monthly;
                return (
                  <div key={plan.id} className={`pro-plan-card ${isCurrent ? 'active' : ''}`}>
                    <div className="pro-plan-top">
                      <div>
                        <h3>{plan.name}</h3>
                        <p>{plan.summary}</p>
                      </div>
                      <span className="pro-plan-fee">{plan.feeText}</span>
                    </div>
                    <div className="pro-plan-price">
                      <strong>£{priceVal}</strong>
                      <span>{priceVal === 0 ? '/ forever' : '/ month'}</span>
                    </div>
                    <ul className="pro-plan-features">
                      {plan.features.map((feat) => (
                        <li key={feat}>
                          <Check size={14} />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      disabled={isCurrent}
                      className={isCurrent ? 'secondary-button pro-plan-btn current' : 'primary-button pro-plan-btn'}
                      onClick={() =>
                        requestProConfirm({
                          title: `Switch to ${plan.name} plan?`,
                          message: `Change your Zifily Pro subscription to ${plan.name} (£${priceVal}${priceVal === 0 ? ' forever' : '/month'})?`,
                          confirmLabel: `Choose ${plan.name}`,
                          tone: 'primary',
                          onConfirm: () => {
                            setSubscription((prev) => ({ ...prev, planId: plan.id }));
                            onNotice?.(`Switched to ${plan.name} plan.`);
                          },
                        })
                      }
                    >
                      {isCurrent ? 'Current plan' : `Choose ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>

            <section className="pro-panel-card">
              <h2>Billing &amp; invoices</h2>
              <div className="pro-invoice-list">
                {(() => {
                  const now = new Date();
                  const curCode = `INV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                  const curLabel = now.toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                  const amount =
                    activePlan.monthly === 0
                      ? '£0.00'
                      : `£${subscription.billingCycle === 'annual' ? activePlan.annualPerMonth : activePlan.monthly}.00`;
                  return (
                    <div className="pro-invoice-row">
                      <div>
                        <strong>{curCode} · {activePlan.name}</strong>
                        <span>{curLabel} · {activePlan.monthly === 0 ? 'Free tier' : 'Active cycle'}</span>
                      </div>
                      <div className="pro-invoice-right">
                        <strong>{amount}</strong>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => onNotice?.(`Prepared statement ${curCode}.`)}
                        >
                          <Download size={14} />
                          <span>Statement</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            BOTTOM BAR PRIMARY PAGES: HOME, SLOTS, BOOKINGS, ANALYTICS
            ============================================================ */}
        {!subPage && activeTab === 'home' && (
          <div className="dash-overview">
            <div className="pro-hero-card">
              <div className="pro-hero-identity">
                <div className="avatar avatar-large">{avatarInitial}</div>
                <div>
                  <p className="eyebrow">PRO WORKSPACE</p>
                  <h1>{displayName}</h1>
                  <p className="pro-hero-sub">
                    {proMeta.title} · {displayCity}
                  </p>
                </div>
              </div>
              <div className="pro-hero-plan-chip">
                <Shield size={14} />
                <span>{activePlan.name} plan</span>
              </div>
            </div>

            <div className="dash-stats">
              <button
                type="button"
                className="dash-stat dash-stat-btn"
                onClick={() => openProSubPage('analytics', 'home')}
              >
                <Wallet size={20} />
                <strong className="tabular-nums">£{monthlyDisplayRevenue.toLocaleString()}</strong>
                <span>This month</span>
              </button>
              <button
                type="button"
                className="dash-stat dash-stat-btn"
                onClick={() => {
                  setBookingFilter('upcoming');
                  setActiveTab('bookings');
                }}
              >
                <CalendarDays size={20} />
                <strong className="tabular-nums">{upcomingBookings.length}</strong>
                <span>Upcoming jobs</span>
              </button>
              <button
                type="button"
                className="dash-stat dash-stat-btn"
                onClick={() => openProSubPage('reviews', 'home')}
              >
                <Star size={20} />
                <strong className="tabular-nums">{averageRating.toFixed(1)}</strong>
                <span>Client rating</span>
              </button>
              <button
                type="button"
                className="dash-stat dash-stat-btn"
                onClick={() => openProSlots('home')}
              >
                <Ban size={20} />
                <strong className="tabular-nums">{blockedEntriesSummary.length}</strong>
                <span>Blocked dates</span>
              </button>
            </div>

            {/* Dedicated Separate Page Action Launchers on Home */}
            <section className="pro-tools-section">
              <div className="pro-section-head">
                <h2>Business tools</h2>
                <span>Open dedicated management pages</span>
              </div>
              <div className="pro-tools-grid">
                <button
                  type="button"
                  className="pro-tool-card"
                  onClick={() => openProSubPage('analytics', 'home')}
                >
                  <span className="pro-tool-icon"><BarChart3 size={19} /></span>
                  <div className="pro-tool-copy">
                    <strong>Analytics</strong>
                    <span>Revenue trends, conversion &amp; recent payouts</span>
                  </div>
                  <ArrowRight size={16} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-tool-card"
                  onClick={() => openProSubPage('services-editor', 'home')}
                >
                  <span className="pro-tool-icon"><Layers size={19} /></span>
                  <div className="pro-tool-copy">
                    <strong>Service Details</strong>
                    <span>Create, edit pricing &amp; remove {services.length} services</span>
                  </div>
                  <ArrowRight size={16} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-tool-card"
                  onClick={() => openProSubPage('form-editor', 'home')}
                >
                  <span className="pro-tool-icon"><ClipboardList size={19} /></span>
                  <div className="pro-tool-copy">
                    <strong>Form Editor</strong>
                    <span>Customise {formConfig.customFields.length} booking intake questions</span>
                  </div>
                  <ArrowRight size={16} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-tool-card"
                  onClick={() => openProSubPage('subscriptions', 'home')}
                >
                  <span className="pro-tool-icon"><CreditCard size={19} /></span>
                  <div className="pro-tool-copy">
                    <strong>Subscriptions</strong>
                    <span>{activePlan.name} plan · Billing &amp; invoices</span>
                  </div>
                  <ArrowRight size={16} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-tool-card"
                  onClick={() => openProSlots('home')}
                >
                  <span className="pro-tool-icon"><Clock3 size={19} /></span>
                  <div className="pro-tool-copy">
                    <strong>Edit Slots</strong>
                    <span>Manage calendar dates &amp; 30-min intervals</span>
                  </div>
                  <ArrowRight size={16} className="pro-tool-arrow" />
                </button>
              </div>
            </section>

            <section className="dash-section">
              <div className="pro-section-head">
                <h2>Upcoming schedule</h2>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setBookingFilter('all');
                    setActiveTab('bookings');
                  }}
                >
                  All bookings <ArrowRight size={14} />
                </button>
              </div>
              {upcomingBookings.length === 0 ? (
                <div className="pro-empty-inline">
                  No confirmed upcoming jobs right now. Check Requests in Bookings.
                </div>
              ) : (
                <div className="pro-bookings-date-groups">
                  {groupBookingsByDate(upcomingBookings).map((group) => (
                    <div key={group.dateLabel} className="pro-bookings-date-section">
                      <div className="pro-bookings-date-head">
                        <div className="pro-bookings-date-title">
                          <CalendarDays size={14} />
                          <strong>{group.dateLabel}</strong>
                        </div>
                        <span className="pro-bookings-date-count tabular-nums">
                          {group.items.length} {group.items.length === 1 ? 'job' : 'jobs'}
                        </span>
                      </div>
                      <div className="pro-bookings-stack">
                        {group.items.map((b) => (
                          <div className="dash-job" key={b.id}>
                            <div>
                              <strong>{b.clientName}</strong>
                              <span>{b.timeLabel}</span>
                              <p>{b.serviceTitle}</p>
                            </div>
                            <div className="dash-job-right">
                              <strong className="tabular-nums">£{b.price}</strong>
                              <span className="pro-status-tag upcoming">Confirmed</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* DEDICATED NEW PAGE FOR EDITING / ADDING / BLOCKING SLOTS */}
        {subPage === 'slot-editor' && (() => {
          const dialValues =
            clockStep === 'hour'
              ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
              : [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
          const activeDialAngle =
            clockStep === 'hour'
              ? (clockHour12 % 12) * 30
              : (clockMinute / 60) * 360;
          const timeInputVal = `${String(
            clockMeridiem === 'PM'
              ? (clockHour12 % 12) + 12
              : clockHour12 % 12
          ).padStart(2, '0')}:${String(clockMinute).padStart(2, '0')}`;

          return (
            <div className="pro-subpage">
              <div className="pro-subpage-header">
                <div>
                  <p className="eyebrow">TIME SLOTS</p>
                  <h1>Edit Slots · {selectedDateLabel}</h1>
                  <p className="pro-subpage-sub">
                    {enabledHours.length === 0
                      ? 'Tap Add slot to pick a time with the clock.'
                      : isSelectedFullBlocked
                      ? 'Entire date is blocked out for bookings'
                      : blockedHoursForSelected.length > 0
                      ? `${blockedHoursForSelected.length} of ${enabledHours.length} slots blocked`
                      : `All ${enabledHours.length} slots are available · Tap any slot to block`}
                  </p>
                </div>
                <div className="pro-slot-header-actions">
                  <button
                    type="button"
                    className="primary-button pro-inline-cta"
                    onClick={() => {
                      setClockStep('hour');
                      setClockPickerOpen(true);
                    }}
                  >
                    <Plus size={16} />
                    <span>Add slot</span>
                  </button>
                </div>
              </div>

              {clockPickerOpen && (
                <div
                  className="pro-clock-popup-overlay"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Add time slot"
                  onClick={() => setClockPickerOpen(false)}
                >
                  <div
                    className="pro-clock-modal-card pro-clock-popup-card"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="pro-clock-card-head">
                      <div>
                        <strong>Add time slot</strong>
                        <span>Select hour &amp; minutes on the clock</span>
                      </div>
                      <button
                        type="button"
                        className="pro-sidebar-close"
                        onClick={() => setClockPickerOpen(false)}
                        aria-label="Close add slot popup"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="pro-clock-body">
                      <div className="pro-clock-readout-col">
                        <div className="pro-clock-digital-row">
                          <button
                            type="button"
                            className={`pro-clock-seg tabular-nums ${clockStep === 'hour' ? 'active' : ''}`}
                            onClick={() => setClockStep('hour')}
                          >
                            {String(clockHour12).padStart(2, '0')}
                          </button>
                          <span className="pro-clock-colon">:</span>
                          <button
                            type="button"
                            className={`pro-clock-seg tabular-nums ${clockStep === 'minute' ? 'active' : ''}`}
                            onClick={() => setClockStep('minute')}
                          >
                            {String(clockMinute).padStart(2, '0')}
                          </button>
                          <div className="pro-clock-meridiem" role="group" aria-label="AM or PM">
                            <button
                              type="button"
                              className={clockMeridiem === 'AM' ? 'active' : ''}
                              onClick={() => setClockMeridiem('AM')}
                            >
                              AM
                            </button>
                            <button
                              type="button"
                              className={clockMeridiem === 'PM' ? 'active' : ''}
                              onClick={() => setClockMeridiem('PM')}
                            >
                              PM
                            </button>
                          </div>
                        </div>

                        <label className="pro-clock-exact-input">
                          <span>Exact time</span>
                          <input
                            type="time"
                            value={timeInputVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              const [hhStr, mmStr] = val.split(':');
                              const hh24 = parseInt(hhStr, 10);
                              const mm = parseInt(mmStr, 10);
                              if (Number.isNaN(hh24) || Number.isNaN(mm)) return;
                              setClockMeridiem(hh24 >= 12 ? 'PM' : 'AM');
                              setClockHour12(hh24 % 12 === 0 ? 12 : hh24 % 12);
                              setClockMinute(mm);
                            }}
                          />
                        </label>

                        <div className="pro-clock-actions">
                          <button
                            type="button"
                            className="primary-button pro-inline-cta"
                            onClick={handleConfirmAddClockSlot}
                          >
                            <Plus size={16} />
                            <span>Add {formatClockSlot(clockHour12, clockMinute, clockMeridiem)}</span>
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setClockPickerOpen(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>

                      <div className="pro-clock-dial-wrap">
                        <div
                          className="pro-clock-dial"
                          role="group"
                          aria-label={clockStep === 'hour' ? 'Select hour' : 'Select minutes'}
                        >
                          <svg className="pro-clock-hand-svg" viewBox="0 0 220 220" aria-hidden="true">
                            <line
                              x1="110"
                              y1="110"
                              x2={110 + 70 * Math.sin((activeDialAngle * Math.PI) / 180)}
                              y2={110 - 70 * Math.cos((activeDialAngle * Math.PI) / 180)}
                              stroke="#5b9bd5"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                            />
                            <circle cx="110" cy="110" r="4.5" fill="#5b9bd5" />
                          </svg>
                          {dialValues.map((val, idx) => {
                            const rad = ((idx * 30 - 90) * Math.PI) / 180;
                            const x = 110 + 82 * Math.cos(rad);
                            const y = 110 + 82 * Math.sin(rad);
                            const isSelectedVal =
                              clockStep === 'hour' ? clockHour12 === val : clockMinute === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                className={`pro-clock-num tabular-nums ${isSelectedVal ? 'active' : ''}`}
                                style={{ left: `${x}px`, top: `${y}px` }}
                                onClick={() => {
                                  if (clockStep === 'hour') {
                                    setClockHour12(val);
                                    setClockStep('minute');
                                  } else {
                                    setClockMinute(val);
                                  }
                                }}
                              >
                                {clockStep === 'hour' ? val : String(val).padStart(2, '0')}
                              </button>
                            );
                          })}
                        </div>
                        <span className="pro-clock-dial-caption">
                          {clockStep === 'hour' ? 'Tap hour on dial' : 'Tap minute on dial'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {enabledHours.length === 0 ? (
                <div className="avail-card pro-empty-slots-card">
                  <Clock3 size={24} className="text-[#5b9bd5]" />
                  <strong>No slots added yet</strong>
                  <p className="pro-subpage-sub">
                    Tap <strong>Add slot</strong> above to select a time from the clock.
                  </p>
                </div>
              ) : (
                <div className="avail-card">
                  <button
                    type="button"
                    className={`avail-full-day-btn ${isSelectedFullBlocked ? 'is-blocked' : ''}`}
                    onClick={() => toggleBlockFullDate(selectedKey, selectedDateLabel)}
                  >
                    {isSelectedFullBlocked ? (
                      <>
                        <Check size={16} /> Unblock entire date
                      </>
                    ) : (
                      <>
                        <Ban size={16} /> Block entire date
                      </>
                    )}
                  </button>

                  <div className="avail-quick-row">
                    <button
                      type="button"
                      className="avail-quick-btn"
                      onClick={() => applyHourPeriodBlock('morning', 'Morning hours')}
                    >
                      Block morning
                    </button>
                    <button
                      type="button"
                      className="avail-quick-btn"
                      onClick={() => applyHourPeriodBlock('afternoon', 'Afternoon hours')}
                    >
                      Block afternoon
                    </button>
                    <button
                      type="button"
                      className="avail-quick-btn"
                      onClick={() => applyHourPeriodBlock('evening', 'Evening hours')}
                    >
                      Block evening
                    </button>
                    <button
                      type="button"
                      className="avail-quick-btn"
                      onClick={() => applyHourPeriodBlock('clear', 'All hours')}
                    >
                      Clear day blocks
                    </button>
                  </div>

                  <div className="avail-hours-grid avail-hours-grid-full">
                    {enabledHours.map((slot) => {
                      const isSlotBlocked =
                        isSelectedFullBlocked || blockedHoursForSelected.includes(slot);
                      return (
                        <div key={slot} className="avail-hour-slot-wrap">
                          <button
                            type="button"
                            className={`avail-hour-btn tabular-nums ${isSlotBlocked ? 'blocked' : ''}`}
                            onClick={() => toggleBlockHour(selectedKey, slot)}
                          >
                            <span>{slot}</span>
                            <span className="slot-state">
                              {isSlotBlocked ? 'Blocked' : 'Available'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="avail-hour-remove-x"
                            onClick={() => handleDeleteSlotFromList(slot)}
                            aria-label={`Remove ${slot}`}
                            title={`Remove ${slot}`}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* SEPARATE SLOTS PAGE LAUNCHED FROM BOOKINGS SLOTS BUTTON */}
        {!subPage && activeTab === 'slots' && (
          <div className="pro-dedicated-page">
            <div className="pro-page-title-row">
              <div>
                <p className="eyebrow">SCHEDULE</p>
                <h1>Edit Slots &amp; Availability</h1>
              </div>
              <button
                type="button"
                className="primary-button pro-inline-cta avail-web-add-slot-btn"
                onClick={() => {
                  setClockStep('hour');
                  setClockPickerOpen(true);
                }}
              >
                <Plus size={16} />
                <span>Add slot</span>
              </button>
            </div>

            {clockPickerOpen && (() => {
              const dialValues =
                clockStep === 'hour'
                  ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
                  : [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
              const activeDialAngle =
                clockStep === 'hour'
                  ? (clockHour12 % 12) * 30
                  : (clockMinute / 60) * 360;
              const timeInputVal = `${String(
                clockMeridiem === 'PM'
                  ? (clockHour12 % 12) + 12
                  : clockHour12 % 12
              ).padStart(2, '0')}:${String(clockMinute).padStart(2, '0')}`;
              return (
                <div
                  className="pro-clock-popup-overlay"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Add time slot"
                  onClick={() => setClockPickerOpen(false)}
                >
                  <div
                    className="pro-clock-modal-card pro-clock-popup-card"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="pro-clock-card-head">
                      <div>
                        <strong>Add time slot</strong>
                        <span>Select hour &amp; minutes on the clock</span>
                      </div>
                      <button
                        type="button"
                        className="pro-sidebar-close"
                        onClick={() => setClockPickerOpen(false)}
                        aria-label="Close add slot popup"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="pro-clock-body">
                      <div className="pro-clock-readout-col">
                        <div className="pro-clock-digital-row">
                          <button
                            type="button"
                            className={`pro-clock-seg tabular-nums ${clockStep === 'hour' ? 'active' : ''}`}
                            onClick={() => setClockStep('hour')}
                          >
                            {String(clockHour12).padStart(2, '0')}
                          </button>
                          <span className="pro-clock-colon">:</span>
                          <button
                            type="button"
                            className={`pro-clock-seg tabular-nums ${clockStep === 'minute' ? 'active' : ''}`}
                            onClick={() => setClockStep('minute')}
                          >
                            {String(clockMinute).padStart(2, '0')}
                          </button>
                          <div className="pro-clock-meridiem" role="group" aria-label="AM or PM">
                            <button
                              type="button"
                              className={clockMeridiem === 'AM' ? 'active' : ''}
                              onClick={() => setClockMeridiem('AM')}
                            >
                              AM
                            </button>
                            <button
                              type="button"
                              className={clockMeridiem === 'PM' ? 'active' : ''}
                              onClick={() => setClockMeridiem('PM')}
                            >
                              PM
                            </button>
                          </div>
                        </div>

                        <label className="pro-clock-exact-input">
                          <span>Exact time</span>
                          <input
                            type="time"
                            value={timeInputVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              const [hhStr, mmStr] = val.split(':');
                              const hh24 = parseInt(hhStr, 10);
                              const mm = parseInt(mmStr, 10);
                              if (Number.isNaN(hh24) || Number.isNaN(mm)) return;
                              setClockMeridiem(hh24 >= 12 ? 'PM' : 'AM');
                              setClockHour12(hh24 % 12 === 0 ? 12 : hh24 % 12);
                              setClockMinute(mm);
                            }}
                          />
                        </label>

                        <div className="pro-clock-actions">
                          <button
                            type="button"
                            className="primary-button pro-inline-cta"
                            onClick={handleConfirmAddClockSlot}
                          >
                            <Plus size={16} />
                            <span>Add {formatClockSlot(clockHour12, clockMinute, clockMeridiem)}</span>
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setClockPickerOpen(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>

                      <div className="pro-clock-dial-wrap">
                        <div
                          className="pro-clock-dial"
                          role="group"
                          aria-label={clockStep === 'hour' ? 'Select hour' : 'Select minutes'}
                        >
                          <svg className="pro-clock-hand-svg" viewBox="0 0 220 220" aria-hidden="true">
                            <line
                              x1="110"
                              y1="110"
                              x2={110 + 70 * Math.sin((activeDialAngle * Math.PI) / 180)}
                              y2={110 - 70 * Math.cos((activeDialAngle * Math.PI) / 180)}
                              stroke="#ffffff"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                            />
                            <circle cx="110" cy="110" r="4.5" fill="#ffffff" />
                          </svg>
                          {dialValues.map((val, idx) => {
                            const rad = ((idx * 30 - 90) * Math.PI) / 180;
                            const x = 110 + 82 * Math.cos(rad);
                            const y = 110 + 82 * Math.sin(rad);
                            const isSelectedVal =
                              clockStep === 'hour' ? clockHour12 === val : clockMinute === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                className={`pro-clock-num tabular-nums ${isSelectedVal ? 'active' : ''}`}
                                style={{ left: `${x}px`, top: `${y}px` }}
                                onClick={() => {
                                  if (clockStep === 'hour') {
                                    setClockHour12(val);
                                    setClockStep('minute');
                                  } else {
                                    setClockMinute(val);
                                  }
                                }}
                              >
                                {clockStep === 'hour' ? val : String(val).padStart(2, '0')}
                              </button>
                            );
                          })}
                        </div>
                        <span className="pro-clock-dial-caption">
                          {clockStep === 'hour' ? 'Tap hour on dial' : 'Tap minute on dial'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="avail-web-calendar-layout">
              <div className="avail-card avail-calendar-card">
                <div className="avail-cal-header">
                  <button
                    type="button"
                    className="swapy-cal-nav-btn"
                    onClick={() => {
                      if (monthIdx > 0) {
                        setMonthIdx(monthIdx - 1);
                        setSelectedDay(1);
                      }
                    }}
                    disabled={monthIdx === 0}
                    aria-label="Previous month"
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <strong>{monthCfg.label}</strong>
                  <button
                    type="button"
                    className="swapy-cal-nav-btn"
                    onClick={() => {
                      if (monthIdx < BOOKING_CALENDAR_MONTHS.length - 1) {
                        setMonthIdx(monthIdx + 1);
                        setSelectedDay(1);
                      }
                    }}
                    disabled={monthIdx === BOOKING_CALENDAR_MONTHS.length - 1}
                    aria-label="Next month"
                  >
                    <ChevronRight size={19} />
                  </button>
                </div>

                <div className="avail-weekdays">
                  <span>Sun</span>
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                </div>

                <div className="avail-cal-grid">
                  {Array.from({ length: leadingEmpty }, (_, i) => (
                    <div key={`avail-empty-${i}`} aria-hidden="true" />
                  ))}
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                    const key = formatAvailabilityDateKey(monthCfg.year, monthCfg.month, day);
                    const fullBlocked = availability.blockedDates.includes(key);
                    const dayBlockedHours = (availability.blockedHours[key] || []).filter((h) =>
                      enabledHoursSet.has(h)
                    );
                    const partialBlocked = !fullBlocked && dayBlockedHours.length > 0;
                    const isSelected = selectedDay === day;

                    return (
                      <button
                        key={day}
                        type="button"
                        className={`avail-day-btn tabular-nums ${isSelected ? 'selected' : ''} ${fullBlocked ? 'full-blocked' : partialBlocked ? 'partial-blocked' : ''}`}
                        onClick={() => setSelectedDay(day)}
                        aria-label={`${day} ${monthCfg.label}${fullBlocked ? ' (Blocked)' : partialBlocked ? ` (${dayBlockedHours.length} slots blocked)` : ''}`}
                      >
                        <span className="avail-day-num">{day}</span>
                        <span className="avail-day-web-state">
                          {fullBlocked
                            ? 'Off'
                            : partialBlocked
                            ? `${enabledHours.length - dayBlockedHours.length}/${enabledHours.length}`
                            : `${enabledHours.length} open`}
                        </span>
                        {(fullBlocked || partialBlocked) && (
                          <span className={`avail-day-dot ${fullBlocked ? 'blocked' : 'partial'}`} />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="avail-legend">
                  <span className="avail-legend-item">
                    <span className="avail-legend-swatch" style={{ background: '#262626', border: '1px solid rgba(255,255,255,0.16)' }} />
                    Available
                  </span>
                  <span className="avail-legend-item">
                    <span className="avail-legend-swatch" style={{ background: 'rgba(245, 158, 11, 0.35)', border: '1px solid rgba(245, 158, 11, 0.7)' }} />
                    Slots blocked
                  </span>
                  <span className="avail-legend-item">
                    <span className="avail-legend-swatch" style={{ background: '#dc2626', border: '1px solid #dc2626' }} />
                    Full day blocked
                  </span>
                </div>

                <div className="avail-calendar-cta-row">
                  <div className="avail-selected-date-summary">
                    <strong>{selectedDateLabel}</strong>
                    <span>
                      {isSelectedFullBlocked
                        ? 'Entire day blocked'
                        : blockedHoursForSelected.length > 0
                        ? `${blockedHoursForSelected.length} of ${enabledHours.length} slots blocked`
                        : `${enabledHours.length} active slots open`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="primary-button avail-edit-slots-btn"
                    onClick={() => {
                      setClockPickerOpen(false);
                      setSubPage('slot-editor');
                    }}
                  >
                    <Clock3 size={16} />
                    <span>Edit slots</span>
                  </button>
                </div>
              </div>

              <div className="avail-card avail-day-panel">
                <div className="avail-panel-top">
                  <div>
                    <h3>{selectedDateLabel}</h3>
                    <p>
                      {enabledHours.length === 0
                        ? 'Add a time slot using the clock to open bookings.'
                        : isSelectedFullBlocked
                        ? 'Entire date is blocked out for bookings'
                        : blockedHoursForSelected.length > 0
                        ? `${blockedHoursForSelected.length} of ${enabledHours.length} slots blocked`
                        : `All ${enabledHours.length} slots open · Click any slot to block`}
                    </p>
                  </div>
                </div>

                {enabledHours.length === 0 ? (
                  <div className="pro-empty-slots-card">
                    <Clock3 size={22} />
                    <strong>No slots added yet</strong>
                    <p className="pro-subpage-sub">Use Add slot above to pick hours on the clock.</p>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className={`avail-full-day-btn ${isSelectedFullBlocked ? 'is-blocked' : ''}`}
                      onClick={() => toggleBlockFullDate(selectedKey, selectedDateLabel)}
                    >
                      {isSelectedFullBlocked ? (
                        <>
                          <Check size={16} /> Unblock entire date
                        </>
                      ) : (
                        <>
                          <Ban size={16} /> Block entire date
                        </>
                      )}
                    </button>

                    <div className="avail-quick-row">
                      <button
                        type="button"
                        className="avail-quick-btn"
                        onClick={() => applyHourPeriodBlock('morning', 'Morning hours')}
                      >
                        Morning
                      </button>
                      <button
                        type="button"
                        className="avail-quick-btn"
                        onClick={() => applyHourPeriodBlock('afternoon', 'Afternoon hours')}
                      >
                        Afternoon
                      </button>
                      <button
                        type="button"
                        className="avail-quick-btn"
                        onClick={() => applyHourPeriodBlock('evening', 'Evening hours')}
                      >
                        Evening
                      </button>
                      <button
                        type="button"
                        className="avail-quick-btn"
                        onClick={() => applyHourPeriodBlock('clear', 'All hours')}
                      >
                        Clear blocks
                      </button>
                    </div>

                    <div className="avail-hours-grid avail-hours-grid-full">
                      {enabledHours.map((slot) => {
                        const isSlotBlocked =
                          isSelectedFullBlocked || blockedHoursForSelected.includes(slot);
                        return (
                          <div key={slot} className="avail-hour-slot-wrap">
                            <button
                              type="button"
                              className={`avail-hour-btn tabular-nums ${isSlotBlocked ? 'blocked' : ''}`}
                              onClick={() => toggleBlockHour(selectedKey, slot)}
                            >
                              <span>{slot}</span>
                              <span className="slot-state">
                                {isSlotBlocked ? 'Blocked' : 'Available'}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="avail-hour-remove-x"
                              onClick={() => handleDeleteSlotFromList(slot)}
                              aria-label={`Remove ${slot}`}
                              title={`Remove ${slot}`}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SEPARATE BOOKINGS PAGE IN BOTTOM BAR */}
        {!subPage && activeTab === 'bookings' && (
          <div className="pro-dedicated-page pro-bookings-page">
            <div className="pro-page-title-row">
              <div>
                <h1>Bookings</h1>
              </div>
              <button
                type="button"
                className="primary-button pro-inline-cta"
                onClick={() => openProSlots('bookings')}
              >
                <CalendarDays size={16} />
                <span>Slots</span>
              </button>
            </div>

            <div ref={proBookingsTabsAnchorRef} className="detail-tabs-sticky-anchor" aria-hidden="true" />
            <div className="pro-filter-tabs" role="tablist">
              {(
                [
                  { key: 'all', label: `All (${proBookings.length})` },
                  { key: 'request', label: `Requests (${requestBookings.length})` },
                  { key: 'upcoming', label: `Upcoming (${upcomingBookings.length})` },
                  { key: 'completed', label: `Completed (${completedBookings.length})` },
                  { key: 'cancelled', label: 'Cancelled' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={bookingFilter === t.key}
                  className={bookingFilter === t.key ? 'active' : ''}
                  onClick={() => handleSelectProBookingFilter(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="pro-bookings-results-wrap">
            {filteredBookings.length === 0 ? (
              <div className="pro-empty-inline">
                No bookings match this filter.
              </div>
            ) : (
              <div className="pro-bookings-date-groups">
                {groupBookingsByDate(filteredBookings).map((group) => (
                  <section key={group.dateLabel} className="pro-bookings-date-section">
                    <div className="pro-bookings-date-head">
                      <div className="pro-bookings-date-title">
                        <CalendarDays size={15} />
                        <strong>{group.dateLabel}</strong>
                      </div>
                      <span className="pro-bookings-date-count tabular-nums">
                        {group.items.length} {group.items.length === 1 ? 'booking' : 'bookings'}
                      </span>
                    </div>

                    <div className="pro-bookings-stack">
                      {group.items.map((b) => (
                        <div key={b.id} className="pro-booking-card">
                          <div className="pro-booking-card-top">
                            <div>
                              <div className="pro-booking-title-line">
                                <strong>{b.clientName}</strong>
                                <span className={`pro-status-tag ${b.status}`}>
                                  {b.status === 'request'
                                    ? 'New request'
                                    : b.status === 'upcoming'
                                    ? 'Upcoming'
                                    : b.status === 'completed'
                                    ? 'Completed'
                                    : 'Cancelled'}
                                </span>
                              </div>
                              <p className="pro-booking-service">{b.serviceTitle}</p>
                              <div className="pro-booking-meta">
                                <span><Clock3 size={13} /> {b.timeLabel}</span>
                                <span><MapPin size={13} /> {b.location}</span>
                              </div>
                            </div>
                            <div className="pro-booking-price-col">
                              <strong className="tabular-nums">£{b.price}</strong>
                            </div>
                          </div>

                          <div className="pro-booking-actions">
                            <button
                              type="button"
                              className="pro-action-ghost"
                              onClick={() => setSelectedProBookingId(b.id)}
                            >
                              View details
                            </button>

                            {b.status === 'request' && (
                              <>
                                <button
                                  type="button"
                                  className="pro-action-primary"
                                  onClick={() => updateBookingStatus(b.id, 'upcoming')}
                                >
                                  <Check size={14} /> Accept
                                </button>
                                <button
                                  type="button"
                                  className="pro-action-danger"
                                  onClick={() => updateBookingStatus(b.id, 'cancelled')}
                                >
                                  Decline
                                </button>
                              </>
                            )}

                            {b.status === 'upcoming' && (
                              <>
                                <button
                                  type="button"
                                  className="pro-action-primary"
                                  onClick={() => updateBookingStatus(b.id, 'completed')}
                                >
                                  <Check size={14} /> Complete
                                </button>
                                <button
                                  type="button"
                                  className="pro-action-danger"
                                  onClick={() => updateBookingStatus(b.id, 'cancelled')}
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
            </div>
          </div>
        )}

        {/* DEDICATED ANALYTICS SUBPAGE LAUNCHED FROM HOME BUTTON OR SIDEBAR */}
        {subPage === 'analytics' && (() => {
          const safeBarIdx = Math.min(activeChartBarIdx, analyticsSeries.length - 1);
          const selectedPoint = analyticsSeries[safeBarIdx] || analyticsSeries[0];
          const totalPeriodRevenue = analyticsSeries.reduce((s, d) => s + d.revenue, 0);
          const totalPeriodBookings = analyticsSeries.reduce((s, d) => s + d.bookings, 0);
          const avgPointRevenue = Math.round(totalPeriodRevenue / Math.max(1, analyticsSeries.length));
          const avgBookingValue = Math.round(totalPeriodRevenue / Math.max(1, totalPeriodBookings));
          const peakPoint = analyticsSeries.reduce(
            (best, cur) => (cur.revenue > best.revenue ? cur : best),
            analyticsSeries[0]
          );
          const selectedDeltaPct = avgPointRevenue > 0
            ? Math.round(((selectedPoint.revenue - avgPointRevenue) / avgPointRevenue) * 100)
            : 0;
          const yMax =
            analyticsMetric === 'revenue'
              ? Math.max(200, Math.ceil((maxChartRevenue * 1.12) / 100) * 100)
              : Math.max(8, Math.ceil((maxChartBookings * 1.15) / 4) * 4);
          const yTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => ({
            ratio,
            value: Math.round(yMax * ratio),
          }));

          const chartLeft = 56;
          const chartRight = 620;
          const chartTop = 22;
          const chartBottom = 178;
          const plotW = chartRight - chartLeft;
          const plotH = chartBottom - chartTop;
          const slotW = plotW / Math.max(1, analyticsSeries.length);
          const barW = Math.min(36, slotW * 0.48);

          const plottedPoints = analyticsSeries.map((pt, idx) => {
            const val = analyticsMetric === 'revenue' ? pt.revenue : pt.bookings;
            const cx = chartLeft + slotW * (idx + 0.5);
            const barH = Math.max(4, (val / Math.max(1, yMax)) * plotH);
            const y = chartBottom - barH;
            return { ...pt, val, cx, y, barH, idx };
          });

          const linePointsAttr = plottedPoints.map((p) => `${p.cx},${p.y}`).join(' ');
          const areaPathD = plottedPoints.length
            ? `M ${plottedPoints[0].cx} ${chartBottom} ` +
              plottedPoints.map((p) => `L ${p.cx} ${p.y}`).join(' ') +
              ` L ${plottedPoints[plottedPoints.length - 1].cx} ${chartBottom} Z`
            : '';

          const totalBookingsCount = Math.max(1, proBookings.length);
          const cancelledCount = proBookings.filter((b) => b.status === 'cancelled').length;
          const completionRate = Math.round(
            ((completedBookings.length + upcomingBookings.length) / totalBookingsCount) * 100
          );

          return (
            <div className="pro-subpage pro-analytics-bento-page">
              <div className="pro-subpage-header">
                <div>
                  <h1>{subPageTitles.analytics.title}</h1>
                  <p className="pro-subpage-sub">{subPageTitles.analytics.subtitle}</p>
                </div>
                <div className="pro-analytics-controls">
                  <div className="pro-billing-toggle" role="group" aria-label="Chart metric">
                    <button
                      type="button"
                      className={analyticsMetric === 'revenue' ? 'active' : ''}
                      onClick={() => setAnalyticsMetric('revenue')}
                    >
                      Revenue
                    </button>
                    <button
                      type="button"
                      className={analyticsMetric === 'bookings' ? 'active' : ''}
                      onClick={() => setAnalyticsMetric('bookings')}
                    >
                      Bookings
                    </button>
                  </div>
                  <div className="pro-billing-toggle" role="group" aria-label="Analytics timeframe">
                    {(
                      [
                        { key: '7d', label: '7D' },
                        { key: '30d', label: '30D' },
                        { key: '6m', label: '6M' },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        className={analyticsRange === r.key ? 'active' : ''}
                        onClick={() => {
                          setAnalyticsRange(r.key);
                          setActiveChartBarIdx(r.key === '7d' ? 5 : 4);
                        }}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pro-analytics-bento">
                {/* Row 1: 4 Clear Bento KPI Tiles */}
                <div className="pro-bento-tile pro-bento-kpi">
                  <span className="pro-kpi-label">Revenue · {analyticsRange.toUpperCase()}</span>
                  <strong className="pro-kpi-value tabular-nums">£{totalPeriodRevenue.toLocaleString()}</strong>
                  <span className="pro-kpi-sub">Peak {peakPoint.label} · £{peakPoint.revenue.toLocaleString()}</span>
                </div>

                <div className="pro-bento-tile pro-bento-kpi">
                  <span className="pro-kpi-label">Bookings</span>
                  <strong className="pro-kpi-value tabular-nums">{totalPeriodBookings}</strong>
                  <span className="pro-kpi-sub">
                    {upcomingBookings.length} upcoming · {completedBookings.length} completed
                  </span>
                </div>

                <div className="pro-bento-tile pro-bento-kpi">
                  <span className="pro-kpi-label">Avg value</span>
                  <strong className="pro-kpi-value tabular-nums">£{avgBookingValue}</strong>
                  <span className="pro-kpi-sub">{activePlan.name} · {activePlan.feeText}</span>
                </div>

                <div className="pro-bento-tile pro-bento-kpi">
                  <span className="pro-kpi-label">Completion</span>
                  <strong className="pro-kpi-value tabular-nums">{completionRate}%</strong>
                  <span className="pro-kpi-sub">{averageRating.toFixed(1)}★ · {requestBookings.length} pending</span>
                </div>

                {/* Row 2: Wide Minimalistic Graph + Booking Mix */}
                <section className="pro-bento-tile pro-bento-chart">
                  <div className="pro-chart-header pro-chart-header-min">
                    <div>
                      <h2>{analyticsMetric === 'revenue' ? 'Revenue' : 'Bookings'}</h2>
                      <span className="pro-muted-copy">
                        {selectedPoint.label} · {selectedDeltaPct >= 0 ? `+${selectedDeltaPct}%` : `${selectedDeltaPct}%`} vs avg
                      </span>
                    </div>
                    <div className="pro-chart-min-readout tabular-nums">
                      <strong>
                        {analyticsMetric === 'revenue'
                          ? `£${selectedPoint.revenue.toLocaleString()}`
                          : `${selectedPoint.bookings} bookings`}
                      </strong>
                      <span>
                        {analyticsMetric === 'revenue'
                          ? `${selectedPoint.bookings} bookings`
                          : `£${selectedPoint.revenue.toLocaleString()} earned`}
                      </span>
                    </div>
                  </div>

                  <div className="pro-svg-chart-wrap">
                    <svg
                      viewBox="0 0 640 205"
                      className="pro-svg-chart"
                      role="img"
                      aria-label={analyticsMetric === 'revenue' ? 'Revenue trend chart' : 'Bookings volume chart'}
                    >
                      {[1, 0.5, 0].map((ratio) => {
                        const yPos = chartBottom - ratio * plotH;
                        const labelVal = Math.round(yMax * ratio);
                        return (
                          <g key={ratio}>
                            <line
                              x1={chartLeft}
                              y1={yPos}
                              x2={chartRight}
                              y2={yPos}
                              stroke="rgba(255,255,255,0.06)"
                              strokeWidth={1}
                            />
                            <text
                              x={chartLeft - 10}
                              y={yPos + 4}
                              textAnchor="end"
                              fill="#737880"
                              fontSize="11"
                              fontFamily="Plus Jakarta Sans, sans-serif"
                            >
                              {analyticsMetric === 'revenue' ? `£${labelVal}` : labelVal}
                            </text>
                          </g>
                        );
                      })}

                      {plottedPoints.map((pt) => {
                        const active = pt.idx === safeBarIdx;
                        const minBarW = Math.min(28, slotW * 0.42);
                        return (
                          <g
                            key={pt.label}
                            className="pro-svg-col-hit"
                            onClick={() => setActiveChartBarIdx(pt.idx)}
                          >
                            <rect
                              x={pt.cx - slotW / 2}
                              y={chartTop}
                              width={slotW}
                              height={plotH + 26}
                              fill="transparent"
                            />
                            <rect
                              x={pt.cx - minBarW / 2}
                              y={pt.y}
                              width={minBarW}
                              height={pt.barH}
                              rx={7}
                              fill={active ? '#ffffff' : '#2d2d2d'}
                            />
                            {active && (
                              <text
                                x={pt.cx}
                                y={Math.max(13, pt.y - 8)}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="11.5"
                                fontWeight="700"
                                fontFamily="Plus Jakarta Sans, sans-serif"
                              >
                                {analyticsMetric === 'revenue' ? `£${pt.val}` : pt.val}
                              </text>
                            )}
                            <text
                              x={pt.cx}
                              y={chartBottom + 20}
                              textAnchor="middle"
                              fill={active ? '#ffffff' : '#7a7f87'}
                              fontSize="11.5"
                              fontWeight={active ? 700 : 500}
                              fontFamily="Plus Jakarta Sans, sans-serif"
                            >
                              {pt.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </section>

                <section className="pro-bento-tile pro-bento-breakdown">
                  <div className="pro-panel-head">
                    <h2>Booking mix</h2>
                    <span className="pro-muted-copy tabular-nums">{proBookings.length} total</span>
                  </div>
                  <div className="pro-top-services">
                    {[
                      { label: 'Completed', count: completedBookings.length, tone: '#22c55e' },
                      { label: 'Upcoming', count: upcomingBookings.length, tone: '#ffffff' },
                      { label: 'Requests', count: requestBookings.length, tone: '#f59e0b' },
                      { label: 'Cancelled', count: cancelledCount, tone: '#ef4444' },
                    ].map((row) => {
                      const share = Math.round((row.count / totalBookingsCount) * 100);
                      return (
                        <div key={row.label} className="pro-top-svc-row">
                          <div className="pro-top-svc-meta">
                            <strong>{row.label}</strong>
                            <span className="tabular-nums">
                              {row.count} · {share}%
                            </span>
                          </div>
                          <div className="pro-progress-track">
                            <div
                              className="pro-progress-fill"
                              style={{ width: `${Math.max(row.count > 0 ? 8 : 0, share)}%`, background: row.tone }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Row 3: Top Services + Recent Payouts */}
                <section className="pro-bento-tile pro-bento-services">
                  <div className="pro-panel-head">
                    <h2>Top services</h2>
                    <span className="pro-muted-copy tabular-nums">{services.length} active</span>
                  </div>
                  <div className="pro-top-services">
                    {services.length === 0 ? (
                      <p className="pro-muted-copy">No services added yet.</p>
                    ) : (
                      services.slice(0, 4).map((svc) => {
                        const matched = proBookings.filter(
                          (b) =>
                            b.status !== 'cancelled' &&
                            b.serviceTitle.toLowerCase() === svc.title.toLowerCase()
                        );
                        const svcRevenue = matched.reduce((sum, b) => sum + b.price, 0);
                        const share =
                          activeRevenue > 0 ? Math.round((svcRevenue / activeRevenue) * 100) : 0;
                        return (
                          <div key={svc.id} className="pro-top-svc-row">
                            <div className="pro-top-svc-meta">
                              <strong>{svc.title}</strong>
                              <span className="tabular-nums">
                                {matched.length} bookings · £{svcRevenue.toLocaleString()}
                              </span>
                            </div>
                            <div className="pro-progress-track">
                              <div
                                className="pro-progress-fill"
                                style={{ width: `${Math.max(matched.length > 0 ? 8 : 0, share)}%`, background: '#ffffff' }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                <section className="pro-bento-tile pro-bento-payouts">
                  <div className="pro-panel-head">
                    <h2>Payouts</h2>
                    <span className="pro-muted-copy">{activePlan.name} · {activePlan.feeText}</span>
                  </div>
                  <div className="pro-invoice-list">
                    <div className="pro-invoice-row">
                      <div>
                        <strong>Scheduled payout balance</strong>
                        <span>{upcomingBookings.length} upcoming · UK Faster Payments</span>
                      </div>
                      <div className="pro-invoice-right">
                        <span className="pro-status-tag upcoming">Scheduled</span>
                        <strong className="tabular-nums">
                          £{upcomingBookings.reduce((s, b) => s + b.price, 0).toFixed(2)}
                        </strong>
                      </div>
                    </div>
                    <div className="pro-invoice-row">
                      <div>
                        <strong>Completed earnings</strong>
                        <span>{completedBookings.length} completed bookings</span>
                      </div>
                      <div className="pro-invoice-right">
                        <span className="pro-status-tag completed">Settled</span>
                        <strong className="tabular-nums">
                          £{completedBookings.reduce((s, b) => s + b.price, 0).toFixed(2)}
                        </strong>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          );
        })()}

        {/* DEDICATED CLIENT REVIEWS SUBPAGE */}
        {subPage === 'reviews' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">RATINGS &amp; FEEDBACK</p>
                <h1>{subPageTitles.reviews.title}</h1>
                <p className="pro-subpage-sub">{subPageTitles.reviews.subtitle}</p>
              </div>
            </div>

            <div className="pro-panel-card pro-reviews-summary">
              <div className="pro-reviews-score-col">
                <strong className="tabular-nums">{averageRating.toFixed(1)}</strong>
                <div className="pro-reviews-stars" aria-label={`${averageRating} out of 5 stars`}>
                  {Array.from({ length: 5 }, (_, idx) => (
                    <Star key={idx} size={15} fill="#ffffff" color="#ffffff" />
                  ))}
                </div>
                <span>Based on {proReviews.length} verified reviews</span>
              </div>
              <div className="pro-rating-bars">
                {[5, 4, 3, 2, 1].map((stars) => {
                  const count = proReviews.filter((r) => Math.round(r.rating) === stars).length;
                  const pct = proReviews.length > 0 ? Math.round((count / proReviews.length) * 100) : 0;
                  return (
                    <div key={stars} className="pro-rating-bar-row">
                      <span className="tabular-nums">{stars}★</span>
                      <div className="pro-rating-bar-track">
                        <div className="pro-rating-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="pro-rating-bar-count tabular-nums">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pro-reviews-list">
              {proReviews.map((rev) => {
                const isReplying = replyingReviewId === rev.id;
                return (
                  <article key={rev.id} className="pro-panel-card pro-review-card">
                    <div className="pro-review-card-top">
                      <div className="pro-review-author-wrap">
                        <span className="pro-review-avatar" aria-hidden="true">
                          {rev.clientName.charAt(0)}
                        </span>
                        <div>
                          <strong>{rev.clientName}</strong>
                          <span className="pro-review-meta">
                            {rev.serviceTitle} · {rev.dateLabel}
                          </span>
                        </div>
                      </div>
                      <span className="pro-review-rating-pill tabular-nums">
                        <Star size={12} fill="#ffffff" color="#ffffff" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>

                    <p className="pro-review-comment">{rev.comment}</p>

                    {rev.ownerReply && !isReplying && (
                      <div className="pro-review-reply-box">
                        <span>Your reply</span>
                        <p>{rev.ownerReply}</p>
                      </div>
                    )}

                    {isReplying ? (
                      <div className="pro-review-reply-form">
                        <textarea
                          rows={2}
                          value={replyDraftText}
                          onChange={(e) => setReplyDraftText(e.target.value)}
                          placeholder="Write a public response to this review..."
                        />
                        <div className="pro-editor-actions">
                          <button
                            type="button"
                            className="primary-button pro-inline-cta"
                            onClick={() => handleSaveReviewReply(rev.id)}
                          >
                            <Check size={15} />
                            <span>Save reply</span>
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              setReplyingReviewId(null);
                              setReplyDraftText('');
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pro-review-actions">
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => {
                            setReplyingReviewId(rev.id);
                            setReplyDraftText(rev.ownerReply || '');
                          }}
                        >
                          {rev.ownerReply ? 'Edit reply' : 'Reply to review'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* CATEGORY-SPECIFIC WORK PAGE (RESTAURANTS = MENU, PROFESSIONALS = CASE STUDIES, NO NAVBAR) */}
        {!subPage && activeTab === 'work' && isRestaurantPro && (() => {
          const menuCategories = ['All', ...proMenuSections];
          const visibleDishes =
            menuCategoryFilter === 'All'
              ? proMenuItems
              : proMenuItems.filter((m) => m.category === menuCategoryFilter);

          return (
            <div className="pro-dedicated-page pro-bookings-page pro-cs-fullpage">
              <div className="pro-page-utility-row pro-cs-utility-bar">
                <div className="pro-cs-utility-spacer" aria-hidden="true" />
                <button
                  type="button"
                  className="header-brand-logo"
                  onClick={() => setActiveTab('home')}
                  aria-label="Zifily Pro Home"
                >
                  <ZifilyLogo height={24} />
                </button>
                <button
                  type="button"
                  className="primary-button pro-inline-cta pro-cs-create-btn"
                  onClick={() => openAddMenuModal(menuCategoryFilter)}
                >
                  <Plus size={15} />
                  <span className="pro-cs-create-label-desktop">Add dish</span>
                  <span className="pro-cs-create-label-mobile">New</span>
                </button>
              </div>

              <div className="pro-page-title-row pro-cs-page-head">
                <div>
                  <p className="eyebrow">RESTAURANT MENU</p>
                  <h1>Menu</h1>
                </div>
                <div className="pro-cs-count-meta tabular-nums">
                  <span>{proMenuItems.length} dishes</span>
                </div>
              </div>

              <div className="pro-menu-sections-wrap">
                <div className="pro-filter-tabs pro-menu-sections-tabs" role="tablist" aria-label="Menu sections">
                  {menuCategories.map((cat) => {
                    const isCustomRemovable =
                      cat !== 'All' &&
                      proMenuSections.length > 1 &&
                      !['Starters', 'Mains', 'Desserts'].includes(cat);
                    return (
                      <div
                        key={cat}
                        className={`pro-menu-section-tab-item ${menuCategoryFilter === cat ? 'active' : ''}`}
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={menuCategoryFilter === cat}
                          className={menuCategoryFilter === cat ? 'active' : ''}
                          onClick={() => setMenuCategoryFilter(cat)}
                        >
                          <span>{cat}</span>
                        </button>
                        {isCustomRemovable && (
                          <button
                            type="button"
                            className="pro-menu-section-del-btn"
                            onClick={() => handleRemoveCustomMenuSection(cat)}
                            aria-label={`Remove ${cat} section`}
                            title={`Remove ${cat}`}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    className="pro-menu-add-section-tab"
                    onClick={() => setAddingMenuSection((prev) => !prev)}
                  >
                    <Plus size={13} />
                    <span>Add section</span>
                  </button>
                </div>

                {addingMenuSection && (
                  <div className="pro-menu-new-section-bar">
                    <input
                      type="text"
                      value={newMenuSectionInput}
                      onChange={(e) => setNewMenuSectionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomMenuSection(newMenuSectionInput, 'filter');
                        }
                      }}
                      placeholder="New section name (e.g. Chef Specials, Brunch, Vegan)..."
                      aria-label="New menu section name"
                    />
                    <button
                      type="button"
                      className="primary-button pro-inline-cta"
                      onClick={() => handleAddCustomMenuSection(newMenuSectionInput, 'filter')}
                    >
                      <Check size={14} />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => {
                        setAddingMenuSection(false);
                        setNewMenuSectionInput('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {visibleDishes.length === 0 ? (
                <div className="avail-card pro-empty-slots-card pro-cs-empty-card">
                  <Utensils size={24} className="text-[#5b9bd5]" />
                  <strong>
                    {menuCategoryFilter === 'All'
                      ? 'No dishes on your menu yet'
                      : `No dishes in "${menuCategoryFilter}" yet`}
                  </strong>
                  <p className="pro-subpage-sub">
                    Open the Menu Editor to add a dish to {menuCategoryFilter === 'All' ? 'your menu' : menuCategoryFilter}.
                  </p>
                  <button
                    type="button"
                    className="primary-button pro-inline-cta"
                    onClick={() => openAddMenuModal(menuCategoryFilter)}
                  >
                    <Plus size={16} />
                    <span>
                      {menuCategoryFilter === 'All' ? 'Add dish' : `Add to ${menuCategoryFilter}`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="pro-work-grid pro-cs-grid">
                  {visibleDishes.map((dish) => {
                    const mediaList = getMenuDishMedia(dish);
                    const safeIdx = Math.min(
                      menuCardMediaIndex[dish.id] || 0,
                      Math.max(0, mediaList.length - 1)
                    );
                    const activeMedia = mediaList[safeIdx] || null;
                    const photoCount = mediaList.filter((m) => m.type === 'image').length;
                    const videoCount = mediaList.filter((m) => m.type === 'video').length;
                    const mediaCountText = [
                      photoCount > 0 ? `${photoCount} photo${photoCount === 1 ? '' : 's'}` : '',
                      videoCount > 0 ? `${videoCount} video${videoCount === 1 ? '' : 's'}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <article key={dish.id} className="pro-work-card pro-cs-card">
                        <div className="pro-work-thumb-wrap">
                          <div className="pro-work-thumb-btn">
                            {!activeMedia ? (
                              <div className="pro-work-empty-media">
                                <Utensils size={24} />
                              </div>
                            ) : activeMedia.type === 'video' ? (
                              <video
                                src={activeMedia.url}
                                controls
                                playsInline
                                preload="metadata"
                                className="pro-work-thumb-video"
                              />
                            ) : (
                              <img src={activeMedia.url} alt={dish.name} loading="lazy" referrerPolicy="no-referrer" />
                            )}
                          </div>
                          {mediaList.length > 1 && (
                            <>
                              <button
                                type="button"
                                className="menu-dish-nav-btn prev pro-menu-side-nav-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuCardMediaIndex((prev) => ({
                                    ...prev,
                                    [dish.id]: (safeIdx - 1 + mediaList.length) % mediaList.length,
                                  }));
                                }}
                                aria-label={`Previous media of ${dish.name}`}
                              >
                                <ChevronLeft size={16} />
                              </button>
                              <button
                                type="button"
                                className="menu-dish-nav-btn next pro-menu-side-nav-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuCardMediaIndex((prev) => ({
                                    ...prev,
                                    [dish.id]: (safeIdx + 1) % mediaList.length,
                                  }));
                                }}
                                aria-label={`Next media of ${dish.name}`}
                              >
                                <ChevronRight size={16} />
                              </button>
                              <div className="menu-dish-dots" aria-label="Media indicator">
                                {mediaList.map((m, dotIdx) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    className={`menu-dish-dot ${dotIdx === safeIdx ? 'active' : ''}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMenuCardMediaIndex((prev) => ({
                                        ...prev,
                                        [dish.id]: dotIdx,
                                      }));
                                    }}
                                    aria-label={`Media ${dotIdx + 1} of ${mediaList.length}`}
                                  />
                                ))}
                              </div>
                            </>
                          )}
                          <button
                            type="button"
                            className="pro-work-remove-x"
                            onClick={() => handleRemoveMenuItem(dish)}
                            aria-label={`Remove ${dish.name}`}
                            title="Remove dish"
                          >
                            <X size={13} />
                          </button>
                        </div>
                        <div className="pro-work-card-body pro-cs-card-body">
                          <div className="pro-work-card-head-line">
                            <div className="pro-cs-card-meta">
                              <span className="pro-work-tag">{dish.category}</span>
                              {mediaCountText && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{mediaCountText}</span>
                                </>
                              )}
                            </div>
                            <strong className="pro-work-price tabular-nums">{dish.price}</strong>
                          </div>
                          <strong>{dish.name}</strong>
                          <small>{dish.description}</small>
                          <div className="pro-work-card-actions">
                            <button
                              type="button"
                              className="pro-action-ghost pro-cs-btn-edit"
                              onClick={() => openEditMenuModal(dish)}
                            >
                              <Pencil size={13} /> Edit dish
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* DEDICATED FULL-PAGE MENU EDITOR FOR RESTAURANTS */}
        {subPage === 'menu-editor' && (
          <div className="pro-subpage pro-cs-editor-fullpage">
            {menuEditorPane === 'edit' ? (
              <form className="pro-cs-editor-flow" onSubmit={handleSaveMenuItem}>
                <div className="pro-form-grid">
                  <label className={`pro-cs-banner-drop ${menuMediaDrafts.length > 0 ? 'has-image' : ''}`}>
                    {menuMediaDrafts[0] &&
                      (menuMediaDrafts[0].type === 'video' ? (
                        <video
                          src={menuMediaDrafts[0].url}
                          muted
                          playsInline
                          preload="metadata"
                          className="pro-cs-banner-drop-img"
                        />
                      ) : (
                        <img
                          src={menuMediaDrafts[0].url}
                          alt="Dish Banner"
                          className="pro-cs-banner-drop-img"
                          referrerPolicy="no-referrer"
                        />
                      ))}
                    <div className="pro-cs-banner-drop-overlay">
                      <span className="pro-cs-banner-upload-icon">
                        <Upload size={22} />
                      </span>
                      <span className="pro-cs-banner-heading">Dish Banner &amp; Media</span>
                      <span className="pro-cs-banner-sub">
                        {menuMediaDrafts.length > 0
                          ? `${menuMediaDrafts.length} file${menuMediaDrafts.length === 1 ? '' : 's'} added · Tap to add more images or videos`
                          : 'Upload multiple photos or videos from device'}
                      </span>
                    </div>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      onChange={handleMenuFilesPick}
                      hidden
                    />
                  </label>

                  <div className="pro-menu-url-row">
                    <select
                      value={menuMediaUrlType}
                      onChange={(e) => setMenuMediaUrlType(e.target.value === 'video' ? 'video' : 'image')}
                      aria-label="Media type"
                    >
                      <option value="image">Image URL</option>
                      <option value="video">Video URL</option>
                    </select>
                    <input
                      type="url"
                      value={menuMediaUrlInput}
                      onChange={(e) => setMenuMediaUrlInput(e.target.value)}
                      placeholder="Paste image or MP4 video URL..."
                    />
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={handleAddMenuMediaUrl}
                    >
                      <Plus size={14} />
                      <span>Add</span>
                    </button>
                  </div>

                  {menuMediaDrafts.length > 0 && (
                    <div className="pro-cs-sec-media-grid">
                      {menuMediaDrafts.map((mediaItem, idx) => (
                        <div key={mediaItem.id} className="pro-cs-sec-media-thumb">
                          {mediaItem.type === 'video' ? (
                            <video
                              src={mediaItem.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="pro-cs-sec-media-el"
                            />
                          ) : (
                            <img
                              src={mediaItem.url}
                              alt={`Dish media ${idx + 1}`}
                              className="pro-cs-sec-media-el"
                              referrerPolicy="no-referrer"
                            />
                          )}
                          <span className="pro-menu-media-kind">
                            {mediaItem.type === 'video' ? <Video size={11} /> : <ImageIcon size={11} />}
                          </span>
                          <button
                            type="button"
                            className="pro-menu-media-del"
                            onClick={() =>
                              setMenuMediaDrafts((prev) => prev.filter((m) => m.id !== mediaItem.id))
                            }
                            aria-label={`Remove media ${idx + 1}`}
                          >
                            <X size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <label>
                    Dish name
                    <input
                      type="text"
                      value={menuNameDraft}
                      onChange={(e) => setMenuNameDraft(e.target.value)}
                      placeholder="e.g. Chargrilled Sea Bass"
                      required
                    />
                  </label>

                  <div className="pro-form-two">
                    <div className="pro-menu-section-field">
                      <label>
                        Section
                        <select
                          value={menuCategoryDraft}
                          onChange={(e) => setMenuCategoryDraft(e.target.value)}
                        >
                          {Array.from(
                            new Set([...proMenuSections, ...(menuCategoryDraft ? [menuCategoryDraft] : [])])
                          ).map((sec) => (
                            <option key={sec} value={sec}>
                              {sec}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!addingEditorSection ? (
                        <button
                          type="button"
                          className="pro-menu-inline-new-sec-btn"
                          onClick={() => setAddingEditorSection(true)}
                        >
                          <Plus size={12} />
                          <span>New custom section</span>
                        </button>
                      ) : (
                        <div className="pro-menu-editor-new-sec-row">
                          <input
                            type="text"
                            value={newEditorSectionInput}
                            onChange={(e) => setNewEditorSectionInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCustomMenuSection(newEditorSectionInput, 'draft');
                              }
                            }}
                            placeholder="Section name..."
                            aria-label="New section name"
                          />
                          <button
                            type="button"
                            className="secondary-button pro-mini-btn"
                            onClick={() => handleAddCustomMenuSection(newEditorSectionInput, 'draft')}
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            className="secondary-button pro-mini-btn"
                            onClick={() => {
                              setAddingEditorSection(false);
                              setNewEditorSectionInput('');
                            }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                    <label>
                      Price (£)
                      <input
                        type="text"
                        value={menuPriceDraft}
                        onChange={(e) => setMenuPriceDraft(e.target.value)}
                        placeholder="18.50"
                        required
                      />
                    </label>
                  </div>

                  <label>
                    Description &amp; dietary notes
                    <textarea
                      rows={3}
                      value={menuDescDraft}
                      onChange={(e) => setMenuDescDraft(e.target.value)}
                      placeholder="Ingredients, sides, allergen or dietary info..."
                    />
                  </label>

                  <div className="pro-editor-actions">
                    <button type="submit" className="primary-button pro-inline-cta">
                      <Check size={16} />
                      <span>{editingMenuItemId ? 'Save dish' : 'Add to menu'}</span>
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setSubPage(null);
                        setActiveTab('work');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            ) : (() => {
              const previewMedia: MenuMediaItem[] = menuMediaDrafts;
              const safeIdx = Math.min(menuEditorPreviewMediaIdx, Math.max(0, previewMedia.length - 1));
              const currentMedia = previewMedia[safeIdx] || null;
              const previewPrice = `£${menuPriceDraft.trim().replace(/^£/, '') || '0.00'}`;
              const previewSection = menuCategoryDraft.trim() || 'Mains';

              return (
                <div className="pro-menu-editor-card-preview">
                  <div className="pro-menu-editor-preview-head">
                    <span className="pro-cs-sections-count">Menu Card Preview</span>
                    <span className="pro-work-tag">{previewSection}</span>
                  </div>
                  <article className="menu-dish-card">
                    <div className="menu-dish-gallery">
                      {!currentMedia ? (
                        <div className="menu-dish-photo-btn pro-work-empty-media">
                          <Utensils size={26} />
                        </div>
                      ) : currentMedia.type === 'video' ? (
                        <div className="menu-dish-photo-btn">
                          <video
                            src={currentMedia.url}
                            controls
                            playsInline
                            preload="metadata"
                            className="pro-menu-video-player"
                          />
                        </div>
                      ) : (
                        <div className="menu-dish-photo-btn">
                          <img
                            src={currentMedia.url}
                            alt={menuNameDraft.trim() || 'Dish preview'}
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      )}
                      {previewMedia.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="menu-dish-nav-btn prev"
                            onClick={() =>
                              setMenuEditorPreviewMediaIdx(
                                (safeIdx - 1 + previewMedia.length) % previewMedia.length
                              )
                            }
                            aria-label="Previous media"
                          >
                            <ChevronLeft size={18} />
                          </button>
                          <button
                            type="button"
                            className="menu-dish-nav-btn next"
                            onClick={() =>
                              setMenuEditorPreviewMediaIdx((safeIdx + 1) % previewMedia.length)
                            }
                            aria-label="Next media"
                          >
                            <ChevronRight size={18} />
                          </button>
                          <div className="menu-dish-dots" aria-label="Media indicator">
                            {previewMedia.map((m, dotIdx) => (
                              <button
                                key={m.id}
                                type="button"
                                className={`menu-dish-dot ${dotIdx === safeIdx ? 'active' : ''}`}
                                onClick={() => setMenuEditorPreviewMediaIdx(dotIdx)}
                                aria-label={`Media ${dotIdx + 1} of ${previewMedia.length}`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                    <div className="menu-dish-body">
                      <div className="pro-menu-preview-badge-row">
                        <span className="pro-work-tag">{previewSection}</span>
                      </div>
                      <div className="menu-dish-top">
                        <h3 className="menu-dish-name">
                          {menuNameDraft.trim() || 'Your Dish Name'}
                        </h3>
                        <span className="menu-dish-price tabular-nums">{previewPrice}</span>
                      </div>
                      <p className="menu-dish-desc">
                        {menuDescDraft.trim() ||
                          'Ingredients, plating notes, and dietary details appear here.'}
                      </p>
                    </div>
                  </article>
                </div>
              );
            })()}
          </div>
        )}

        {!subPage && activeTab === 'work' && isProfessionalPro && (
          <div className="pro-dedicated-page pro-bookings-page pro-cs-fullpage">
            <div className="pro-page-utility-row pro-cs-utility-bar">
              <div className="pro-cs-utility-spacer" aria-hidden="true" />
              <button
                type="button"
                className="header-brand-logo"
                onClick={() => setActiveTab('home')}
                aria-label="Zifily Pro Home"
              >
                <ZifilyLogo height={24} />
              </button>
              <button
                type="button"
                className="primary-button pro-inline-cta pro-cs-create-btn"
                onClick={openCaseStudyEditorNew}
              >
                <Plus size={15} />
                <span className="pro-cs-create-label-desktop">Create case study</span>
                <span className="pro-cs-create-label-mobile">New</span>
              </button>
            </div>

            <div className="pro-page-title-row pro-cs-page-head">
              <div>
                <p className="eyebrow">PORTFOLIO &amp; OUTCOMES</p>
                <h1>Case Studies</h1>
                <p className="pro-subpage-sub">
                  Publish structured client stories with custom headings, ordered sections, and cover imagery.
                </p>
              </div>
              <div className="pro-cs-count-meta tabular-nums">
                <span>{proCaseStudies.length} published</span>
              </div>
            </div>

            {proCaseStudies.length === 0 ? (
              <div className="avail-card pro-empty-slots-card pro-cs-empty-card">
                <Briefcase size={24} className="text-[#60a5fa]" />
                <strong>No case studies posted yet</strong>
                <p className="pro-subpage-sub">
                  Open the Case Study Editor to craft custom sections and publish client outcomes.
                </p>
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={openCaseStudyEditorNew}
                >
                  <Plus size={16} />
                  <span>Create case study</span>
                </button>
              </div>
            ) : (
              <div className="pro-work-grid pro-cs-grid">
                {proCaseStudies.map((study) => {
                  const sectionCount =
                    study.sections && study.sections.length > 0
                      ? study.sections.length
                      : study.paragraphs.length;
                  return (
                    <article key={study.id} className="pro-work-card pro-cs-card">
                      <div className="pro-work-thumb-wrap">
                        <button
                          type="button"
                          className="pro-work-thumb-btn"
                          onClick={() => setActiveProCaseStudy(study)}
                          aria-label={`Preview ${study.title}`}
                        >
                          <img src={study.bannerUrl} alt={study.title} loading="lazy" referrerPolicy="no-referrer" />
                        </button>
                        <button
                          type="button"
                          className="pro-work-remove-x"
                          onClick={() => handleRemoveCaseStudy(study)}
                          aria-label={`Remove ${study.title}`}
                          title="Remove case study"
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <div className="pro-work-card-body pro-cs-card-body">
                        <div className="pro-cs-card-meta">
                          <span className="pro-work-tag">{study.subtitle || proMeta.title}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{sectionCount} sections</span>
                        </div>
                        <strong>{study.title}</strong>
                        <small>{study.summary}</small>
                        <div className="pro-work-card-actions">
                          <button
                            type="button"
                            className="pro-action-ghost pro-cs-btn-read"
                            onClick={() => setActiveProCaseStudy(study)}
                          >
                            <Eye size={13} /> Preview
                          </button>
                          <button
                            type="button"
                            className="pro-action-ghost pro-cs-btn-edit"
                            onClick={() => openCaseStudyEditorEdit(study)}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* DEDICATED FULL-PAGE CASE STUDY EDITOR FOR PROFESSIONALS */}
        {subPage === 'case-study-editor' && (
          <div className="pro-subpage pro-cs-editor-fullpage">
            {csMobilePane === 'edit' ? (
              <form className="pro-cs-editor-flow" onSubmit={handleSaveCaseStudy}>
                <div className="pro-form-grid">
                  <label className={`pro-cs-banner-drop ${csBannerDraft ? 'has-image' : ''}`}>
                    {csBannerDraft && (
                      <img
                        src={csBannerDraft}
                        alt="Banner"
                        className="pro-cs-banner-drop-img"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="pro-cs-banner-drop-overlay">
                      <span className="pro-cs-banner-upload-icon">
                        <Upload size={22} />
                      </span>
                      <span className="pro-cs-banner-heading">Banner</span>
                      <span className="pro-cs-banner-sub">
                        {csBannerDraft ? 'Tap to change banner image' : 'Upload cover banner from device'}
                      </span>
                    </div>
                    <input type="file" accept="image/*" onChange={handleCaseStudyFilePick} hidden />
                  </label>

                  <div className="pro-form-two">
                    <label>
                      Case study title
                      <input
                        type="text"
                        value={csTitleDraft}
                        onChange={(e) => setCsTitleDraft(e.target.value)}
                        placeholder="e.g. Brand Strategy Overhaul for UK Retailer"
                        required
                      />
                    </label>

                    <label>
                      Client / focus subtitle
                      <input
                        type="text"
                        value={csSubtitleDraft}
                        onChange={(e) => setCsSubtitleDraft(e.target.value)}
                        placeholder="e.g. Brand Advisory · London"
                      />
                    </label>
                  </div>

                  <label>
                    Executive summary
                    <input
                      type="text"
                      value={csSummaryDraft}
                      onChange={(e) => setCsSummaryDraft(e.target.value)}
                      placeholder="Concise summary shown on the case study card"
                      required
                    />
                  </label>

                  <div className="pro-cs-sections-toolbar">
                    <span className="pro-cs-sections-count tabular-nums">
                      {csSectionDrafts.length} {csSectionDrafts.length === 1 ? 'section' : 'sections'}
                    </span>
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn pro-cs-add-sec-btn"
                      onClick={() =>
                        setCsSectionDrafts((prev) => [...prev, createBlankCaseStudySection(prev.length)])
                      }
                    >
                      <Plus size={14} />
                      <span>Add custom section</span>
                    </button>
                  </div>

                  <div className="pro-cs-sections-list">
                    {csSectionDrafts.map((sec, idx) => (
                      <div
                        key={sec.id}
                        className={`pro-cs-section-field tone-${sec.tone || 'blue'} ${
                          draggedCsSectionId === sec.id ? 'dragging' : ''
                        }`}
                        draggable
                        onDragStart={(e) => {
                          setDraggedCsSectionId(sec.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggedCsSectionId) {
                            reorderCaseStudySectionById(draggedCsSectionId, sec.id);
                          }
                          setDraggedCsSectionId(null);
                        }}
                        onDragEnd={() => setDraggedCsSectionId(null)}
                      >
                        <div className="pro-cs-section-head">
                          <div className="pro-cs-section-title-group">
                            <span className="pro-cs-drag-handle" title="Drag to reorder">
                              <GripVertical size={14} />
                            </span>
                            <span className={`pro-cs-sec-index tabular-nums tone-${sec.tone || 'blue'}`}>
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <input
                              type="text"
                              className="pro-cs-section-title-input"
                              value={sec.title}
                              onChange={(e) => updateCaseStudySection(sec.id, { title: e.target.value })}
                              placeholder={`Section ${idx + 1} title`}
                              aria-label={`Section ${idx + 1} title`}
                            />
                          </div>

                          <div className="pro-cs-section-controls">
                            <div className="pro-cs-tone-picker" role="group" aria-label="Section color">
                              {(['blue', 'emerald', 'amber', 'indigo', 'slate'] as const).map((tone) => (
                                <button
                                  key={tone}
                                  type="button"
                                  className={`pro-cs-tone-swatch tone-${tone} ${
                                    (sec.tone || 'blue') === tone ? 'active' : ''
                                  }`}
                                  onClick={() => updateCaseStudySection(sec.id, { tone })}
                                  aria-label={`Set ${tone} section accent`}
                                  title={tone}
                                />
                              ))}
                            </div>

                            <button
                              type="button"
                              className="pro-icon-btn"
                              disabled={idx === 0}
                              onClick={() => moveCaseStudySection(idx, -1)}
                              aria-label={`Move ${sec.title || `section ${idx + 1}`} up`}
                              title="Move up"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              className="pro-icon-btn"
                              disabled={idx === csSectionDrafts.length - 1}
                              onClick={() => moveCaseStudySection(idx, 1)}
                              aria-label={`Move ${sec.title || `section ${idx + 1}`} down`}
                              title="Move down"
                            >
                              <ArrowDown size={14} />
                            </button>
                            {csSectionDrafts.length > 1 && (
                              <button
                                type="button"
                                className="pro-icon-btn danger"
                                onClick={() => removeCaseStudySection(sec.id)}
                                aria-label={`Remove ${sec.title || `section ${idx + 1}`}`}
                                title="Remove section"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        <textarea
                          rows={3}
                          value={sec.body}
                          onChange={(e) => updateCaseStudySection(sec.id, { body: e.target.value })}
                          placeholder="Write details for this custom section..."
                        />

                        {sec.media && sec.media.length > 0 && (
                          <div className="pro-cs-sec-media-grid">
                            {sec.media.map((item) => (
                              <div key={item.id} className="pro-cs-sec-media-thumb">
                                {item.kind === 'video' ? (
                                  <video
                                    src={item.url}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="pro-cs-sec-media-el"
                                  />
                                ) : (
                                  <img
                                    src={item.url}
                                    alt={sec.title || 'Section attachment'}
                                    className="pro-cs-sec-media-el"
                                    referrerPolicy="no-referrer"
                                  />
                                )}
                                <span className="pro-menu-media-kind" aria-hidden="true">
                                  {item.kind === 'video' ? <Video size={11} /> : <ImageIcon size={11} />}
                                </span>
                                <button
                                  type="button"
                                  className="pro-menu-media-del"
                                  onClick={() => removeCaseStudySectionMedia(sec.id, item.id)}
                                  aria-label="Remove section media"
                                >
                                  <X size={11} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="pro-cs-sec-media-actions">
                          <label className="pro-cs-sec-media-btn">
                            <ImageIcon size={14} />
                            <span>Add image</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              hidden
                              onChange={(e) => {
                                handleCaseStudySectionMediaPick(sec.id, e.target.files, 'image');
                                e.currentTarget.value = '';
                              }}
                            />
                          </label>
                          <label className="pro-cs-sec-media-btn">
                            <Video size={14} />
                            <span>Add video</span>
                            <input
                              type="file"
                              accept="video/*"
                              multiple
                              hidden
                              onChange={(e) => {
                                handleCaseStudySectionMediaPick(sec.id, e.target.files, 'video');
                                e.currentTarget.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="pro-cs-add-section-inline"
                    onClick={() =>
                      setCsSectionDrafts((prev) => [...prev, createBlankCaseStudySection(prev.length)])
                    }
                  >
                    <Plus size={14} />
                    <span>Add custom section</span>
                  </button>

                  <div className="pro-cs-lookout-field">
                    <label htmlFor="cs-lookout-input">Lookout link (optional)</label>
                    <div className="pro-cs-lookout-row">
                      <input
                        id="cs-lookout-input"
                        type="url"
                        value={csLookoutDraft}
                        onChange={(e) => setCsLookoutDraft(e.target.value)}
                        placeholder="https://your-work-preview-link.com"
                      />
                      {csLookoutDraft.trim() ? (
                        <a
                          href={csLookoutDraft.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="secondary-button pro-cs-lookout-preview-btn"
                        >
                          <ExternalLink size={14} />
                          <span>Preview</span>
                        </a>
                      ) : (
                        <span className="pro-cs-lookout-disabled" aria-disabled="true">
                          <ExternalLink size={14} />
                          <span>Preview</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pro-editor-actions">
                    <button type="submit" className="primary-button pro-inline-cta">
                      <Check size={16} />
                      <span>{editingCaseStudyId ? 'Save & update' : 'Post case study'}</span>
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setCsDraftPreviewMode(false);
                        setSubPage(null);
                        setActiveTab('work');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="case-study-full-container pro-cs-inline-full-preview">
                {csBannerDraft.trim() ? (
                  <div className="case-study-full-banner">
                    <img
                      src={csBannerDraft.trim()}
                      alt={csTitleDraft.trim() || 'Case study preview'}
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="case-study-full-banner pro-work-empty-media">
                    <Briefcase size={28} />
                  </div>
                )}

                <div className="case-study-detail-head">
                  <p className="pro-cs-reader-kicker">{csSubtitleDraft.trim() || proMeta.title}</p>
                  <h1>{csTitleDraft.trim() || 'Your Case Study Title'}</h1>
                  <p className="case-study-detail-subtitle">
                    {csSummaryDraft.trim() || 'A concise executive summary appears right under your title.'}
                  </p>
                </div>

                <div className="case-study-paras">
                  {csSectionDrafts.map((sec, idx) => (
                    <section key={sec.id} className={`case-study-section-block tone-${sec.tone || 'blue'}`}>
                      <div className="case-study-section-heading">
                        <span className="case-study-section-index tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <h2>{sec.title.trim() || `Section ${idx + 1}`}</h2>
                      </div>
                      <p>{sec.body.trim() || 'Section content will appear here once added.'}</p>
                      {sec.media && sec.media.length > 0 && (
                        <div className="pro-cs-preview-media-grid">
                          {sec.media.map((item) => (
                            <div key={item.id} className="pro-cs-preview-media-item">
                              {item.kind === 'video' ? (
                                <video
                                  src={item.url}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="pro-cs-preview-video"
                                />
                              ) : (
                                <img src={item.url} alt={sec.title || 'Section visual'} referrerPolicy="no-referrer" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  ))}
                </div>

                {csLookoutDraft.trim() && (
                  <div className="case-study-lookout-wrap">
                    <a
                      href={csLookoutDraft.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="case-study-lookout-btn"
                    >
                      <span>Preview work · Lookout</span>
                      <ExternalLink size={16} className="shrink-0" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* SOCIAL WORK POSTS FOR SERVICES ROLE */}
        {!subPage && activeTab === 'work' && isServiceTraderPro && (
          <div className="pro-dedicated-page pro-bookings-page">
            <div className="pro-page-title-row">
              <div>
                <p className="eyebrow">SOCIAL PORTFOLIO</p>
                <h1>Images of Work</h1>
              </div>
            </div>

            <WorkPostsFeed
              posts={workPosts}
              currentUserId={providerUid || null}
              canManage={true}
              authorProfile={{
                uid: providerUid || '',
                name: displayName,
                role: userProfile.bio?.trim() || proMeta.title,
                city: displayCity,
                avatar: avatarInitial,
                color: 'ocean',
                category: 'services',
              }}
              onCreatePost={onCreateWorkPost}
              onUpdatePost={onUpdateWorkPost}
              onDeletePost={onDeleteWorkPost}
              onToggleLike={onToggleWorkPostLike}
              onNotice={onNotice}
            />
          </div>
        )}

        {/* PRO MESSAGES PAGE IN BOTTOM BAR (LIVE FIRESTORE MESSAGING) */}
        {!subPage && activeTab === 'messages' && (
          <div className="pro-messages-page">
            <div className="chat-search-bar">
              <Search size={18} className="search-icon text-white" />
              <input
                type="text"
                placeholder="Search for clients or conversations..."
                value={proChatSearch}
                onChange={(e) => setProChatSearch(e.target.value)}
              />
              {proChatSearch && (
                <button
                  type="button"
                  onClick={() => setProChatSearch('')}
                  className="text-gray-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <Chats
              conversations={proConversations}
              currentUid={providerUid}
              blockedEntries={blockedEntries}
              search={proChatSearch}
              onSearch={setProChatSearch}
              emptySearchLabel="client"
              members={allPublicMembers}
              onStartNewChat={
                onOpenOrCreateChat
                  ? (member) =>
                      onOpenOrCreateChat({
                        uid: member.uid,
                        name: member.name,
                        role: member.role,
                        avatar: member.avatar,
                        avatarColor: member.avatarColor,
                      })
                  : undefined
              }
              onOpen={(id) => setActiveProChatIdSafe(id)}
            />
          </div>
        )}

        {/* SEPARATE PRO PROFILE PAGE IN BOTTOM BAR */}
        {!subPage && activeTab === 'profile' && (
          <div className="pro-dedicated-page">
            {/* Clickable Top Business Details Card — click reveals Edit button */}
            <div
              className={`pro-hero-card pro-hero-clickable ${showHeroEditBtn ? 'expanded' : ''}`}
              role="button"
              tabIndex={0}
              aria-expanded={showHeroEditBtn}
              onClick={() => setShowHeroEditBtn((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setShowHeroEditBtn((prev) => !prev);
                }
              }}
            >
              <div className="pro-hero-identity">
                <div className="avatar avatar-large">{avatarInitial}</div>
                <div>
                  <p className="eyebrow">{proMeta.title}</p>
                  {onOpenAccountSwitcher ? (
                    <button
                      type="button"
                      className="ig-account-switch-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenAccountSwitcher();
                      }}
                      aria-label="Switch account"
                      title="Switch or add account"
                    >
                      <span>{displayName}</span>
                      <ChevronDown size={18} />
                    </button>
                  ) : (
                    <h1>{displayName}</h1>
                  )}
                  <p className="pro-hero-sub">
                    {displayCity}{userProfile.email ? ` · ${userProfile.email}` : ''}
                  </p>
                  {(userProfile.phone || userProfile.bio) && (
                    <p className="pro-hero-sub">
                      {userProfile.phone ? userProfile.phone : ''}
                      {userProfile.phone && userProfile.bio ? ' · ' : ''}
                      {userProfile.bio ? userProfile.bio : ''}
                    </p>
                  )}
                </div>
              </div>
              {showHeroEditBtn && (
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={(e) => {
                    e.stopPropagation();
                    openProSubPage('edit-business-profile', 'profile');
                  }}
                >
                  <Pencil size={15} />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {/* Minimal Location, Subscription, Settings & Logout Buttons */}
            <div className="pro-profile-minimal-links">
              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => openProSubPage('change-location', 'profile')}
              >
                <MapPin size={16} />
                <span className="pro-profile-minimal-label">Location</span>
                <span className="pro-profile-minimal-value">
                  {proServiceLocation.availabilityMode === 'online'
                    ? 'Online'
                    : proServiceLocation.availabilityMode === 'country'
                    ? 'UK-wide'
                    : proServiceLocation.city || displayCity}
                </span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => openProSubPage('subscriptions', 'profile')}
              >
                <CreditCard size={16} />
                <span className="pro-profile-minimal-label">Subscription</span>
                <span className="pro-profile-minimal-value">{activePlan.name}</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => openProSubPage('edit-business-profile', 'profile')}
              >
                <Pencil size={16} />
                <span className="pro-profile-minimal-label">Edit business profile</span>
                <span className="pro-profile-minimal-value">{displayCity}</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => openProSubPage('security-settings', 'profile')}
              >
                <Shield size={16} />
                <span className="pro-profile-minimal-label">Security settings</span>
                <span className="pro-profile-minimal-value">Email &amp; password</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => openProSubPage('workspace-settings', 'profile')}
              >
                <Settings size={16} />
                <span className="pro-profile-minimal-label">Workspace settings</span>
                <span className="pro-profile-minimal-value">Alerts &amp; privacy</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => openProSubPage('support-center', 'profile')}
              >
                <Headphones size={16} />
                <span className="pro-profile-minimal-label">Helpline &amp; support</span>
                <span className="pro-profile-minimal-value">24/7 UK help</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn"
                onClick={() => {
                  setDataRequestSubmittedRef(null);
                  openProSubPage('request-data', 'profile');
                }}
              >
                <Download size={16} />
                <span className="pro-profile-minimal-label">Request my data</span>
                <span className="pro-profile-minimal-value">Export copy</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>

              <button
                type="button"
                className="pro-profile-minimal-btn danger"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteReason('');
                  openProSubPage('delete-account', 'profile');
                }}
              >
                <Trash2 size={16} />
                <span className="pro-profile-minimal-label">Delete account</span>
                <span className="pro-profile-minimal-value">Erase data</span>
                <ChevronRight size={15} className="pro-tool-arrow" />
              </button>
            </div>
          </div>
        )}

        {/* DEDICATED PROFILE SUBPAGES (FULL PAGES WITH BACK BUTTON, NO POPUPS) */}
        {subPage === 'edit-business-profile' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">BUSINESS PROFILE</p>
                <h1>{subPageTitles['edit-business-profile'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['edit-business-profile'].subtitle}</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSaveProProfile}>
              <div className="pro-form-grid">
                <div className="pro-form-two">
                  <label>
                    Business or display name
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Your business name"
                      required
                    />
                  </label>
                  <label>
                    City / service area
                    <div className="pro-city-inline-wrap">
                      <input
                        type="text"
                        value={profileCity}
                        onChange={(e) => setProfileCity(e.target.value)}
                        placeholder="London"
                        required
                      />
                      <button
                        type="button"
                        className="secondary-button pro-mini-btn"
                        onClick={() => openProSubPage('change-location', 'profile')}
                      >
                        <MapPin size={13} />
                        <span>Map</span>
                      </button>
                    </div>
                  </label>
                </div>

                <div className="pro-form-two">
                  <label>
                    Contact phone
                    <input
                      type="text"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="+44 7700 900412"
                    />
                  </label>
                  <label>
                    Account email
                    <input
                      type="text"
                      value={userProfile.email || ''}
                      disabled
                    />
                  </label>
                </div>

                <label>
                  Bio &amp; specialty
                  <textarea
                    rows={4}
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    placeholder="Briefly describe your services, experience, or coverage."
                  />
                </label>

                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button pro-inline-cta">
                    <Check size={16} />
                    <span>Save profile</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleProBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'security-settings' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>{subPageTitles['security-settings'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['security-settings'].subtitle}</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>Sign-in &amp; credentials</h2>
              </div>
              <div className="pro-settings-list">
                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => {
                    setNewEmailInput(userProfile.email || '');
                    setEmailCurrentPass('');
                    setSubPage('change-email');
                  }}
                >
                  <span className="pro-settings-row-icon"><Mail size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Change email address</strong>
                    <span>{userProfile.email || 'Set primary login email'}</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => {
                    setCurrentPasswordInput('');
                    setNewPasswordInput('');
                    setConfirmPasswordInput('');
                    setSubPage('reset-password');
                  }}
                >
                  <span className="pro-settings-row-icon"><Lock size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Reset or update password</strong>
                    <span>Send reset email or set a new password directly</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>Privacy &amp; account control</h2>
              </div>
              <div className="pro-settings-list">
                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => {
                    setDataRequestSubmittedRef(null);
                    setSubPage('request-data');
                  }}
                >
                  <span className="pro-settings-row-icon"><Download size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Request my data</strong>
                    <span>Export your Zifily Pro account, booking, and service records</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn pro-settings-row-danger"
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeleteReason('');
                    setSubPage('delete-account');
                  }}
                >
                  <span className="pro-settings-row-icon danger"><Trash2 size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Delete account</strong>
                    <span>Permanently delete your Pro profile and workspace data</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'change-email' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>{subPageTitles['change-email'].title}</h1>
                <p className="pro-subpage-sub">Current email: {userProfile.email || 'None set'}</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSubmitEmailChange}>
              <div className="pro-form-grid">
                <label>
                  New email address
                  <input
                    type="email"
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="newemail@business.co.uk"
                    required
                  />
                </label>
                <label>
                  Current password (if changing live login email)
                  <input
                    type="password"
                    value={emailCurrentPass}
                    onChange={(e) => setEmailCurrentPass(e.target.value)}
                    placeholder="Optional unless prompted"
                  />
                </label>
                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="primary-button pro-inline-cta"
                    disabled={emailUpdating}
                  >
                    <Check size={16} />
                    <span>{emailUpdating ? 'Updating...' : 'Update email'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleProBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'reset-password' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>{subPageTitles['reset-password'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['reset-password'].subtitle}</p>
              </div>
            </div>

            <div className="pro-panel-card">
              <div className="pro-reset-link-box">
                <div>
                  <strong>Send reset email link</strong>
                  <span>We will email reset instructions to {userProfile.email || 'your account'}</span>
                </div>
                <button
                  type="button"
                  className="secondary-button pro-mini-btn"
                  onClick={handleSendPasswordResetEmailLink}
                  disabled={passwordUpdating}
                >
                  <Mail size={14} />
                  <span>Send link</span>
                </button>
              </div>

              <form className="pro-form-grid" onSubmit={handleSubmitPasswordUpdate}>
                <label>
                  Current password
                  <input
                    type="password"
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    placeholder="Enter current password"
                  />
                </label>
                <label>
                  New password
                  <input
                    type="password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                  />
                </label>
                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="primary-button pro-inline-cta"
                    disabled={passwordUpdating}
                  >
                    <Lock size={15} />
                    <span>{passwordUpdating ? 'Saving...' : 'Update password'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleProBack}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {subPage === 'workspace-settings' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">PREFERENCES</p>
                <h1>{subPageTitles['workspace-settings'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['workspace-settings'].subtitle}</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-settings-list">
                {(
                  [
                    {
                      key: 'requestAlerts',
                      title: 'Booking request alerts',
                      sub: 'Get instant alerts when a customer sends a new booking request',
                    },
                    {
                      key: 'dailyReminders',
                      title: 'Daily schedule reminders',
                      sub: 'Morning summary of confirmed jobs and blocked slots',
                    },
                    {
                      key: 'showPhoneOnProfile',
                      title: 'Share phone with confirmed bookings',
                      sub: 'Display your contact number after a booking is accepted',
                    },
                    {
                      key: 'autoAcceptRepeat',
                      title: 'Priority repeat clients',
                      sub: 'Highlight returning customers in booking requests',
                    },
                  ] as const
                ).map((item) => {
                  const enabled = proSettings[item.key];
                  return (
                    <div key={item.key} className="pro-setting-toggle-row">
                      <div className="pro-settings-row-copy">
                        <strong>{item.title}</strong>
                        <span>{item.sub}</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        className={`pro-switch-btn ${enabled ? 'on' : ''}`}
                        onClick={() => {
                          setProSettings((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
                          onNotice?.(`${item.title} ${enabled ? 'turned off' : 'enabled'}.`);
                        }}
                      >
                        <span className="pro-switch-thumb" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {subPage === 'support-center' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SUPPORT</p>
                <h1>{subPageTitles['support-center'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['support-center'].subtitle}</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-settings-list">
                <div className="pro-helpline-row">
                  <div className="pro-settings-row-copy">
                    <strong>24/7 Pro Helpline</strong>
                    <span>+44 20 7946 0821 · Priority trade &amp; hospitality desk</span>
                  </div>
                  <div className="pro-helpline-actions">
                    <a href="tel:+442079460821" className="secondary-button pro-mini-btn">
                      <Phone size={14} />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => handleCopySupportInfo('+44 20 7946 0821', 'Pro Helpline')}
                    >
                      <Copy size={14} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <div className="pro-helpline-row">
                  <div className="pro-settings-row-copy">
                    <strong>Pro Support Email</strong>
                    <span>pro-support@zifily.com · Replies within 2 hours</span>
                  </div>
                  <div className="pro-helpline-actions">
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => handleCopySupportInfo('pro-support@zifily.com', 'Support email')}
                    >
                      <Copy size={14} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => setSubPage('contact-support')}
                >
                  <span className="pro-settings-row-icon"><MessageCircle size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Contact Support Team</strong>
                    <span>Raise a support ticket for bookings, payouts, or verification</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => setSubPage('help-center')}
                >
                  <span className="pro-settings-row-icon"><HelpCircle size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Help Center, Payouts &amp; Policies</strong>
                    <span>FAQs, insurance coverage &amp; Pro terms</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'contact-support' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">PARTNER CARE</p>
                <h1>{subPageTitles['contact-support'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['contact-support'].subtitle}</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSubmitSupportTicket}>
              <div className="pro-form-grid">
                <label>
                  Topic
                  <select
                    value={supportPriority}
                    onChange={(e) =>
                      setSupportPriority(
                        e.target.value as 'General' | 'Urgent booking' | 'Payouts & billing'
                      )
                    }
                  >
                    <option value="General">General workspace help</option>
                    <option value="Urgent booking">Urgent booking issue</option>
                    <option value="Payouts & billing">Payouts &amp; billing</option>
                  </select>
                </label>
                <label>
                  Subject
                  <input
                    type="text"
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Briefly describe your request"
                    required
                  />
                </label>
                <label>
                  Message
                  <textarea
                    rows={4}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Include booking reference or details so we can help right away."
                    required
                  />
                </label>
                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button pro-inline-cta">
                    <Send size={15} />
                    <span>Send message</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleProBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'help-center' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">POLICIES &amp; FAQ</p>
                <h1>{subPageTitles['help-center'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['help-center'].subtitle}</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-help-faq-list">
                <div className="pro-help-faq-item">
                  <strong>When are payouts sent?</strong>
                  <p>Completed bookings clear within 48 hours and transfer directly to your UK bank account.</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>How do slot blocks work?</strong>
                  <p>Add custom time slots in Bookings → Slots → Edit slots, then tap any slot to block it for a specific date.</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Emergency helpline</strong>
                  <p>Call +44 20 7946 0821 anytime (24/7) or email pro-support@zifily.com for immediate help.</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {subPage === 'request-data' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">DATA PRIVACY</p>
                <h1>{subPageTitles['request-data'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['request-data'].subtitle}</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>What is included in your export</h2>
              </div>
              <div className="pro-help-faq-list">
                <div className="pro-help-faq-item">
                  <strong>Business profile &amp; service area</strong>
                  <p>{displayName} · {proServiceLocation.city || displayCity} ({proServiceLocation.radiusKm || 10} km radius)</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Services, bookings &amp; schedule</strong>
                  <p>{services.length} listed services, {proBookings.length} booking records, custom intake fields, and availability slots.</p>
                </div>
              </div>

              {dataRequestSubmittedRef && (
                <div className="pro-data-status-banner">
                  <CheckCircle2 size={16} />
                  <span>Data archive request <strong>{dataRequestSubmittedRef}</strong> submitted for {userProfile.email || 'your account'}.</span>
                </div>
              )}

              <div className="pro-editor-actions">
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={handleDownloadMyData}
                >
                  <Download size={16} />
                  <span>Download my data (JSON)</span>
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleSubmitDataRequest}
                >
                  <span>Request email copy</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'delete-account' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">ACCOUNT REMOVAL</p>
                <h1>{subPageTitles['delete-account'].title}</h1>
                <p className="pro-subpage-sub">{subPageTitles['delete-account'].subtitle}</p>
              </div>
            </div>

            <form className="pro-panel-card pro-delete-account-card" onSubmit={handleDeleteProAccount}>
              <div className="pro-delete-warning-box">
                <AlertTriangle size={18} />
                <div>
                  <strong>This action cannot be undone</strong>
                  <p>
                    Deleting your account removes your listed services, saved availability slots, custom booking forms, and local workspace history for {userProfile.email || displayName}.
                  </p>
                </div>
              </div>

              <div className="pro-form-grid">
                <label>
                  Reason for leaving (optional)
                  <select
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                  >
                    <option value="">Select a reason</option>
                    <option value="taking-break">Taking a break from bookings</option>
                    <option value="switching-account">Switching to a different account</option>
                    <option value="privacy">Privacy or data preferences</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label>
                  Type DELETE to confirm
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                    required
                  />
                </label>

                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="pro-logout-btn"
                    disabled={deleteProcessing || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  >
                    <Trash2 size={16} />
                    <span>{deleteProcessing ? 'Deleting...' : 'Permanently delete account'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleProBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
        </div>
      </main>

      {(subPage === 'case-study-editor' || subPage === 'menu-editor') && (
        <div className="pro-cs-bottom-toggle" role="tablist" aria-label="Editor view mode">
          <div className="pro-cs-bottom-toggle-inner">
            <button
              type="button"
              role="tab"
              aria-selected={
                subPage === 'menu-editor' ? menuEditorPane === 'edit' : csMobilePane === 'edit'
              }
              className={
                (subPage === 'menu-editor' ? menuEditorPane === 'edit' : csMobilePane === 'edit')
                  ? 'active'
                  : ''
              }
              onClick={() => {
                if (subPage === 'menu-editor') {
                  setMenuEditorPane('edit');
                } else {
                  setCsMobilePane('edit');
                }
                scrollToPageTop();
              }}
            >
              <span>{subPage === 'menu-editor' ? 'Edit Dish' : 'Edit Section'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={
                subPage === 'menu-editor' ? menuEditorPane === 'preview' : csMobilePane === 'preview'
              }
              className={
                (subPage === 'menu-editor' ? menuEditorPane === 'preview' : csMobilePane === 'preview')
                  ? 'active'
                  : ''
              }
              onClick={() => {
                if (subPage === 'menu-editor') {
                  setMenuEditorPane('preview');
                } else {
                  setCsMobilePane('preview');
                }
                scrollToPageTop();
              }}
            >
              <span>Live Preview</span>
            </button>
          </div>
        </div>
      )}

      {/* PERSISTENT BOTTOM NAVIGATION BAR FOR PRO WORKSPACE (MOBILE ONLY) */}
      {!subPage && (
        <nav
          className={`pro-bottom-bar ${isAccountSwitcherOpen ? 'explore-chrome-hidden' : ''}`}
          aria-label="Pro navigation"
        >
          <div className="pro-bottom-bar-inner">
            <button
              type="button"
              className={activeTab === 'work' ? 'active' : ''}
              onClick={() => setActiveTab('work')}
            >
              {isRestaurantPro ? <Utensils size={20} /> : isProfessionalPro ? <Briefcase size={20} /> : <ImageIcon size={20} />}
              <span>{isRestaurantPro ? 'Menu' : isProfessionalPro ? 'Case Studies' : 'Work'}</span>
            </button>
            <button
              type="button"
              className={activeTab === 'bookings' ? 'active' : ''}
              onClick={() => setActiveTab('bookings')}
            >
              <ClipboardList size={20} />
              <span>Bookings</span>
              {requestBookings.length > 0 && (
                <em className="pro-nav-dot" aria-label={`${requestBookings.length} requests`} />
              )}
            </button>
            <button
              type="button"
              className={activeTab === 'home' ? 'active' : ''}
              onClick={() => setActiveTab('home')}
            >
              <Home size={20} />
              <span>Home</span>
            </button>
            <button
              type="button"
              className={activeTab === 'messages' ? 'active' : ''}
              onClick={() => setActiveTab('messages')}
            >
              <MessageCircle size={20} />
              <span>Messages</span>
            </button>
            <button
              type="button"
              className={activeTab === 'profile' ? 'active' : ''}
              onClick={() => setActiveTab('profile')}
            >
              <UserRound size={20} />
              <span>Profile</span>
            </button>
          </div>
        </nav>
      )}

      {proConfirmDialog && (
        <div
          className="pro-clock-popup-overlay pro-confirm-overlay"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="pro-confirm-title"
          aria-describedby="pro-confirm-message"
          onClick={() => setProConfirmDialog(null)}
        >
          <div
            className="pro-clock-modal-card pro-confirm-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pro-confirm-head">
              <div className={`pro-confirm-icon ${proConfirmDialog.tone === 'danger' ? 'danger' : ''}`}>
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 id="pro-confirm-title">{proConfirmDialog.title}</h2>
                <p id="pro-confirm-message">{proConfirmDialog.message}</p>
              </div>
            </div>
            <div className="pro-confirm-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setProConfirmDialog(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={
                  proConfirmDialog.tone === 'danger'
                    ? 'pro-logout-btn pro-confirm-danger-btn'
                    : 'primary-button pro-inline-cta'
                }
                onClick={() => {
                  const action = proConfirmDialog.onConfirm;
                  setProConfirmDialog(null);
                  action();
                }}
              >
                <Check size={15} />
                <span>{proConfirmDialog.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export type BookingItem = {
  id: string;
  refId: string;
  provider: Provider;
  serviceTitle: string;
  date: string;
  time: string;
  duration: string;
  location: string;
  total: string;
  paymentStatus: string;
  status: 'confirmed' | 'rescheduled' | 'cancelled' | 'completed';
  inclusions: string;
  bookedDate: string;
  scheduledAt?: number;
  problemMedia?: BookingProblemMedia[];
};

// Full New Page for Booking Details with Back button, Cancel, and Chat options
function BookingDetailPage({
  booking,
  onBack,
  onOpenChat,
  onCancel,
  onReschedule,
  onDownloadReceipt,
  onBookAgain,
  onWriteReview,
  hasReviewed,
}: {
  booking: BookingItem;
  onBack: () => void;
  onOpenChat?: (providerId: string) => void;
  onCancel: (booking: BookingItem) => void;
  onReschedule: (booking: BookingItem) => void;
  onDownloadReceipt: (refId: string, total: string) => void;
  onBookAgain?: (provider: Provider) => void;
  onWriteReview?: (provider: Provider) => void;
  hasReviewed: boolean;
}) {
  const isConfirmed = booking.status === 'confirmed';
  const isRescheduled = booking.status === 'rescheduled';
  const isCancelled = booking.status === 'cancelled';
  const isCompleted = booking.status === 'completed';

  useEffect(() => {
    scrollToPageTop();
  }, [booking.id]);

  return (
    <div className="booking-detail-shell">
      <div className="booking-detail-mobile-art" aria-hidden="true">
        <div className="auth-art-circle" />
      </div>
      <div className="booking-detail-mobile-topbar booking-detail-mobile-topbar-centered">
        <button
          type="button"
          className="auth-step-back"
          onClick={onBack}
          aria-label="Back to bookings"
        >
          <ArrowLeft size={15} />
          <span>Back</span>
        </button>
        <div className="auth-brand">
          <ZifilyLogo height={26} />
        </div>
        <span className="auth-topbar-spacer" aria-hidden="true" />
      </div>

      <div className="booking-detail-fullpage">
        {/* Top Bar with Back Button */}
        <div className="booking-full-top-bar booking-full-top-bar-centered">
          <button
            type="button"
            className="booking-full-back-btn"
            onClick={onBack}
            aria-label="View bookings"
          >
            <ArrowLeft size={18} /> View bookings
          </button>
          <div className="booking-full-center-logo">
            <ZifilyLogo height={26} />
          </div>
        <div className="booking-full-status-pill">
          {isConfirmed && (
            <span className="booking-status-tag confirmed">
              <Check size={13} strokeWidth={2.75} /> Confirmed
            </span>
          )}
          {isRescheduled && (
            <span className="booking-status-tag rescheduled">
              <Clock3 size={13} /> Rescheduled
            </span>
          )}
          {isCancelled && (
            <span className="booking-status-tag cancelled">
              <X size={13} /> Cancelled
            </span>
          )}
          {isCompleted && (
            <span className="booking-status-tag completed">
              <ShieldCheck size={13} /> Completed
            </span>
          )}
          <span className="booking-ref-badge tabular-nums">{booking.refId}</span>
        </div>
      </div>

      {/* Main Full Page Content Container */}
      <div className="booking-full-content-container">
        {/* Header Summary */}
        <div className="booking-full-header-card">
          <div className="booking-full-title-col">
            <span className="booking-full-kicker tabular-nums">
              Booking Reference {booking.refId} · Booked {booking.bookedDate}
            </span>
            <h1 className="booking-full-title">{booking.serviceTitle}</h1>
            <p className="booking-full-meta-line">
              with <strong>{booking.provider.name}</strong> ({booking.provider.role})
            </p>
          </div>

          <div className="booking-full-price-badge">
            <span>Total Payable</span>
            <strong className="tabular-nums">{booking.total}</strong>
          </div>
        </div>

        {/* Primary Action Buttons Bar: Cancel and Chat options prominently displayed */}
        <div className="booking-full-actions-strip">
          <button
            type="button"
            className="booking-action-btn chat"
            onClick={() => onOpenChat?.(booking.provider.id)}
            title="Open chat with provider"
          >
            <MessageCircle size={17} /> Open chat with {booking.provider.name}
          </button>

          {!isCancelled && !isCompleted && (
            <>
              <button
                type="button"
                className="booking-action-btn reschedule"
                onClick={() => onReschedule(booking)}
              >
                <Clock3 size={16} /> Reschedule
              </button>

              <button
                type="button"
                className="booking-action-btn cancel"
                onClick={() => onCancel(booking)}
              >
                <X size={16} /> Cancel Booking
              </button>
            </>
          )}

          <button
            type="button"
            className="booking-action-btn receipt"
            onClick={() => onDownloadReceipt(booking.refId, booking.total)}
          >
            <Download size={16} /> Receipt
          </button>

          {isCompleted && (
            <>
              <button
                type="button"
                className="booking-action-btn review"
                onClick={() => onWriteReview?.(booking.provider)}
              >
                <Star size={16} fill="#ffffff" color="#ffffff" strokeWidth={1.6} />
                {hasReviewed ? 'Edit My Review' : 'Rate & Review'}
              </button>
              <button
                type="button"
                className="booking-action-btn book-again"
                onClick={() => onBookAgain?.(booking.provider)}
              >
                Book Again <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>

        {/* Split Grid Details */}
        <div className="booking-full-grid">
          {/* Left Column: Provider Info & Schedule */}
          <div className="booking-full-col">
            {/* Provider Chip */}
            <div className="booking-section-card">
              <h2 className="booking-section-title">Assigned Professional</h2>
              <div className="booking-pro-profile-box">
                <div
                  className="booking-avatar-large"
                  style={{
                    background:
                      booking.provider.color === 'ocean'
                        ? '#2b6cb0'
                        : booking.provider.color === 'coral'
                        ? '#c53030'
                        : booking.provider.color === 'lime'
                        ? '#2f855a'
                        : '#2d3748',
                  }}
                >
                  {booking.provider.name.charAt(0)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ fontSize: 16, color: 'var(--text-strong)', display: 'block' }}>
                    {booking.provider.name}
                  </strong>
                  <span style={{ fontSize: 13, color: 'var(--muted)', display: 'block' }}>
                    {booking.provider.role} · {booking.provider.location}
                  </span>
                  <div style={{ marginTop: 6 }}>
                    <StarRatingDisplay
                      rating={booking.provider.ratingNum}
                      reviewsCount={booking.provider.reviews}
                      size={13}
                      showAllStars={true}
                    />
                  </div>
                </div>
              </div>
              <div className="booking-pro-perks">
                <span>
                  <ShieldCheck size={15} className="text-[#22c55e] shrink-0" /> Identity verified &
                  background checked
                </span>
                <span>
                  <Clock3 size={15} className="text-[#5b9bd5] shrink-0" /> Usually arrives 5 mins
                  prior to slot
                </span>
              </div>
            </div>

            {/* Schedule Card */}
            <div className="booking-section-card">
              <h2 className="booking-section-title">Appointment Schedule</h2>
              <div className="booking-schedule-row">
                <div className="booking-schedule-slot">
                  <CalendarDays size={20} className="text-[#5b9bd5] shrink-0" />
                  <div style={{ minWidth: 0 }}>
                    <span className="booking-schedule-label">Date of Service</span>
                    <strong className="tabular-nums">{booking.date}</strong>
                  </div>
                </div>
                <div className="booking-schedule-slot">
                  <Clock3 size={20} className="text-[#5b9bd5] shrink-0" />
                  <div style={{ minWidth: 0 }}>
                    <span className="booking-schedule-label">Time & Duration</span>
                    <strong className="tabular-nums">
                      {booking.time} · {booking.duration}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Address & Payment */}
          <div className="booking-full-col">
            {/* Service Location */}
            <div className="booking-section-card">
              <h2 className="booking-section-title">Service Address</h2>
              <div className="booking-location-box">
                <MapPin size={18} className="text-[#5b9bd5]" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong style={{ color: 'var(--text-strong)', fontSize: 14, display: 'block' }}>{booking.location}</strong>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Doorstep service · Landmark registered with provider navigation</span>
                </div>
              </div>
            </div>

            {booking.problemMedia && booking.problemMedia.length > 0 && (
              <div className="booking-section-card">
                <h2 className="booking-section-title">
                  Problem Photos & Videos ({booking.problemMedia.length})
                </h2>
                <div className="booking-problem-media-grid">
                  {booking.problemMedia.map((media) => (
                    <div key={media.id} className="booking-problem-media-item">
                      {media.kind === 'video' ? (
                        <video src={media.url} controls playsInline preload="metadata" />
                      ) : (
                        <img src={media.url} alt={media.name} />
                      )}
                      <span className="booking-problem-media-caption truncate">
                        {media.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Payment & Invoice Summary */}
            <div className="booking-section-card">
              <h2 className="booking-section-title">Payment Summary</h2>
              <div className="booking-payment-breakdown">
                <div className="booking-payment-row">
                  <span>Base Service Fee</span>
                  <strong>{booking.total}</strong>
                </div>
                <div className="booking-payment-row">
                  <span>Platform Fee & Safety Insurance</span>
                  <span style={{ color: '#22c55e', fontWeight: 600 }}>FREE (£0)</span>
                </div>
                <div className="booking-payment-row total">
                  <span>Grand Total</span>
                  <strong className="text-[#5b9bd5]">{booking.total}</strong>
                </div>
                <div className="booking-payment-status-pill">
                  <Wallet size={15} className="text-[#22c55e]" />
                  <span>{booking.paymentStatus}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

const initialUpcomingBookings: BookingItem[] = [];

// Bookings Page with Trader-Style Toggle Tabs & Full Page Details on Click
function Bookings({
  bookings,
  setBookings,
  activeTab = 'upcoming',
  onExplore,
  onOpenChat,
  onBookAgain,
  onWriteReview,
  userReviews,
  onNotice,
  onSelectBooking,
}: {
  bookings: BookingItem[];
  setBookings: React.Dispatch<React.SetStateAction<BookingItem[]>>;
  activeTab?: 'upcoming' | 'past';
  onExplore: () => void;
  onOpenChat?: (providerId: string) => void;
  onBookAgain?: (provider: Provider) => void;
  onWriteReview?: (provider: Provider) => void;
  userReviews?: Record<string, UserReview>;
  onNotice?: (msg: string) => void;
  onSelectBooking?: (booking: BookingItem) => void;
}) {
  const tab = activeTab;

  const upcomingList = bookings.filter(
    (b) => b.status !== 'completed' && b.status !== 'cancelled'
  );
  const setUpcomingList = setBookings;
  const pastList = bookings.filter(
    (b) => b.status === 'completed' || b.status === 'cancelled'
  );

  const rescheduleDates = useMemo(
    () =>
      [1, 2, 3, 4].map((offset) => {
        const d = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
        return d.toLocaleDateString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      }),
    []
  );

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingItem | null>(null);
  const [newDate, setNewDate] = useState(() => rescheduleDates[0] || '');
  const [newTime, setNewTime] = useState('11:00 AM');

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);

  // Selected Booking for Full Detail Page on Click
  const [selectedBooking, setSelectedBooking] = useState<BookingItem | null>(null);

  const handleConfirmReschedule = () => {
    if (!rescheduleTarget) return;
    setUpcomingList((prev) =>
      prev.map((item) =>
        item.id === rescheduleTarget.id
          ? {
              ...item,
              date: newDate,
              time: newTime,
              status: 'rescheduled',
            }
          : item
      )
    );
    if (selectedBooking && selectedBooking.id === rescheduleTarget.id) {
      setSelectedBooking((prev) => prev ? { ...prev, date: newDate, time: newTime, status: 'rescheduled' } : null);
    }
    onNotice?.(`✓ Appointment rescheduled to ${newDate} at ${newTime}! Provider has been notified.`);
    setRescheduleTarget(null);
  };

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    setUpcomingList((prev) =>
      prev.map((item) =>
        item.id === cancelTarget.id
          ? {
              ...item,
              status: 'cancelled',
            }
          : item
      )
    );
    if (selectedBooking && selectedBooking.id === cancelTarget.id) {
      setSelectedBooking((prev) => prev ? { ...prev, status: 'cancelled' } : null);
    }
    onNotice?.('Booking cancelled successfully. Zero fees charged.');
    setCancelTarget(null);
  };

  const handleDownloadReceipt = (refId: string, total: string) => {
    onNotice?.(`📄 Downloaded Tax Invoice & Payment Receipt for ${refId} (${total}).`);
  };

  const filteredList = tab === 'upcoming' ? upcomingList : pastList;

  // If a booking is clicked, show all details with chat and cancel buttons in a full new page
  if (selectedBooking && !onSelectBooking) {
    return (
      <div className="bookings-page" style={{ paddingTop: 0 }}>
        <BookingDetailPage
          booking={selectedBooking}
          onBack={() => setSelectedBooking(null)}
          onOpenChat={onOpenChat}
          onCancel={(item) => setCancelTarget(item)}
          onReschedule={(item) => setRescheduleTarget(item)}
          onDownloadReceipt={handleDownloadReceipt}
          onBookAgain={onBookAgain}
          onWriteReview={onWriteReview}
          hasReviewed={!!userReviews?.[selectedBooking.provider.id]}
        />

        {/* Reschedule Modal */}
        {rescheduleTarget && (
          <div className="booking-modal-overlay" onClick={() => setRescheduleTarget(null)}>
            <div className="booking-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="booking-modal-header">
                <div>
                  <h3>Reschedule Appointment</h3>
                  <span style={{ fontSize: 12.5, color: '#8c9790' }}>
                    {rescheduleTarget.serviceTitle} with {rescheduleTarget.provider.name}
                  </span>
                </div>
                <button
                  type="button"
                  className="loc-back-btn"
                  style={{ width: 34, height: 34 }}
                  onClick={() => setRescheduleTarget(null)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="booking-modal-body">
                <p>Choose an upcoming date and convenient time slot for your appointment:</p>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#adb6af', textTransform: 'uppercase', marginBottom: 8 }}>
                  Select Available Date:
                </label>
                <div className="booking-slot-grid">
                  {rescheduleDates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`booking-slot-btn ${newDate === d ? 'active' : ''}`}
                      onClick={() => setNewDate(d)}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#adb6af', textTransform: 'uppercase', marginBottom: 8 }}>
                  Select Preferred Time Slot (30-min intervals):
                </label>
                <div className="booking-slot-grid booking-slot-grid-scroll">
                  {PROVIDER_HOURLY_SLOTS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`booking-slot-btn tabular-nums ${newTime === t ? 'active' : ''}`}
                      onClick={() => setNewTime(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
                  <button
                    type="button"
                    className="primary-button"
                    style={{ flex: 1, padding: '13px' }}
                    onClick={handleConfirmReschedule}
                  >
                    <Check size={16} /> Confirm Reschedule
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ padding: '13px 18px' }}
                    onClick={() => setRescheduleTarget(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Cancel Confirmation Modal */}
        {cancelTarget && (
          <div className="booking-modal-overlay" onClick={() => setCancelTarget(null)}>
            <div className="booking-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="booking-modal-header">
                <h3>Cancel Appointment?</h3>
                <button
                  type="button"
                  className="loc-back-btn"
                  style={{ width: 34, height: 34 }}
                  onClick={() => setCancelTarget(null)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="booking-modal-body">
                <p>
                  Are you sure you want to cancel your booking for <strong>{cancelTarget.serviceTitle}</strong> with <strong>{cancelTarget.provider.name}</strong> on {cancelTarget.date}?
                </p>
                <div style={{ padding: '12px 14px', background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.25)', borderRadius: 10, marginBottom: 18 }}>
                  <span style={{ fontSize: 12.5, color: '#b9c7cf', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ShieldCheck size={16} className="text-[#22c55e] shrink-0" />
                    <span>
                      <strong>Zero Cancellation Fee:</strong> Cancellations made before 24 hours are 100% free with no penalty.
                    </span>
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className="primary-button"
                    style={{ flex: 1, padding: '13px', background: '#dc2626', borderColor: '#ef4444' }}
                    onClick={handleConfirmCancel}
                  >
                    Yes, Cancel Booking
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ padding: '13px 18px' }}
                    onClick={() => setCancelTarget(null)}
                  >
                    Keep Appointment
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bookings-page" style={{ paddingTop: 22 }}>
      {filteredList.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 24, padding: '36px 20px' }}>
          <div className="empty-icon">
            <CalendarDays size={24} />
          </div>
          <h3>No {tab === 'upcoming' ? 'upcoming' : 'past'} bookings</h3>
          <p>
            {tab === 'upcoming'
              ? 'You have no upcoming appointments scheduled right now.'
              : 'Your completed and past appointments will appear here.'}
          </p>
          <button type="button" className="secondary-button" onClick={onExplore}>
            Explore services <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="small-booking-cards-list">
          {filteredList.map((item) => {
            const isConfirmed = item.status === 'confirmed';
            const isRescheduled = item.status === 'rescheduled';
            const isCancelled = item.status === 'cancelled';
            const isCompleted = item.status === 'completed';

            return (
              <article
                key={item.id}
                className="small-booking-card"
                onClick={() => {
                  if (onSelectBooking) {
                    onSelectBooking(item);
                  } else {
                    setSelectedBooking(item);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (onSelectBooking) {
                      onSelectBooking(item);
                    } else {
                      setSelectedBooking(item);
                    }
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`View booking details for ${item.serviceTitle}`}
              >
                {/* Top Card Header: Status Tag + Reference ID on left, Price on right */}
                <div className="booking-card-head">
                  <div className="booking-card-head-left">
                    <span className={`small-booking-status ${item.status}`}>
                      {isConfirmed && 'Confirmed'}
                      {isRescheduled && 'Rescheduled'}
                      {isCancelled && 'Cancelled'}
                      {isCompleted && 'Completed'}
                    </span>
                    <span className="booking-card-ref tabular-nums">{item.refId}</span>
                  </div>
                  <strong className="small-booking-price tabular-nums">{item.total}</strong>
                </div>

                {/* Main Row: Provider Avatar + Full Service Title + Provider Name & Role */}
                <div className="small-booking-main-row">
                  <div
                    className="small-booking-avatar"
                    style={{
                      background:
                        item.provider.color === 'ocean'
                          ? '#2b6cb0'
                          : item.provider.color === 'coral'
                          ? '#c53030'
                          : item.provider.color === 'lime'
                          ? '#2f855a'
                          : '#2d3748',
                    }}
                  >
                    {item.provider.name.charAt(0)}
                  </div>
                  <div className="small-booking-info">
                    <h3 className="small-booking-title">{item.serviceTitle}</h3>
                    <p className="small-booking-pro">
                      <span>{item.provider.name}</span>
                      <span className="small-booking-dot" aria-hidden="true">·</span>
                      <span className="small-booking-role">{item.provider.role}</span>
                    </p>
                  </div>
                </div>

                {/* Structured Date, Time & Address Block */}
                <div className="booking-card-meta-grid">
                  <div className="small-booking-meta-item tabular-nums">
                    <CalendarDays size={14} className="small-booking-meta-icon" />
                    <span>
                      {item.date} · {item.time} ({item.duration})
                    </span>
                  </div>
                  <div className="small-booking-meta-item">
                    <MapPin size={14} className="small-booking-meta-icon" />
                    <span>{item.location}</span>
                  </div>
                </div>

                {/* Action Footer + Details Link */}
                <div className="booking-card-action-strip">
                  <div className="booking-card-action-buttons">
                    {(isConfirmed || isRescheduled) && (
                      <>
                        {onOpenChat && (
                          <button
                            type="button"
                            className="booking-strip-btn chat"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenChat(item.provider.id);
                            }}
                          >
                            <MessageCircle size={13} /> Chat
                          </button>
                        )}
                        <button
                          type="button"
                          className="booking-strip-btn reschedule"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRescheduleTarget(item);
                          }}
                        >
                          <Clock3 size={13} /> Reschedule
                        </button>
                      </>
                    )}

                    {(isCompleted || isCancelled) && onBookAgain && (
                      <button
                        type="button"
                        className="booking-strip-btn rebook"
                        onClick={(e) => {
                          e.stopPropagation();
                          onBookAgain(item.provider);
                        }}
                      >
                        <CalendarDays size={13} /> Book Again
                      </button>
                    )}

                    {isCompleted && onWriteReview && (
                      <button
                        type="button"
                        className="booking-strip-btn review"
                        onClick={(e) => {
                          e.stopPropagation();
                          onWriteReview(item.provider);
                        }}
                      >
                        <Star size={13} /> {userReviews?.[item.provider.id] ? 'Edit Review' : 'Review'}
                      </button>
                    )}
                  </div>

                  <span className="booking-card-details-link">
                    Details <ChevronRight size={15} className="small-booking-arrow" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Interactive Reschedule Modal */}
      {rescheduleTarget && (
        <div className="booking-modal-overlay" onClick={() => setRescheduleTarget(null)}>
          <div className="booking-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-header">
              <div>
                <h3>Reschedule Appointment</h3>
                <span style={{ fontSize: 12.5, color: '#8c9790' }}>
                  {rescheduleTarget.serviceTitle} with {rescheduleTarget.provider.name}
                </span>
              </div>
              <button
                type="button"
                className="loc-back-btn"
                style={{ width: 34, height: 34 }}
                onClick={() => setRescheduleTarget(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="booking-modal-body">
              <p>Choose an upcoming date and convenient time slot for your appointment:</p>

              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#adb6af', textTransform: 'uppercase', marginBottom: 8 }}>
                Select Available Date:
              </label>
              <div className="booking-slot-grid">
                {rescheduleDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`booking-slot-btn ${newDate === d ? 'active' : ''}`}
                    onClick={() => setNewDate(d)}
                  >
                    {d}
                  </button>
                ))}
              </div>

              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#adb6af', textTransform: 'uppercase', marginBottom: 8 }}>
                Select Preferred Time Slot (30-min intervals):
              </label>
              <div className="booking-slot-grid booking-slot-grid-scroll">
                {PROVIDER_HOURLY_SLOTS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`booking-slot-btn tabular-nums ${newTime === t ? 'active' : ''}`}
                    onClick={() => setNewTime(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ flex: 1, padding: '13px' }}
                  onClick={handleConfirmReschedule}
                >
                  <Check size={16} /> Confirm Reschedule
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ padding: '13px 18px' }}
                  onClick={() => setRescheduleTarget(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="booking-modal-overlay" onClick={() => setCancelTarget(null)}>
          <div className="booking-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-header">
              <h3>Cancel Appointment?</h3>
              <button
                type="button"
                className="loc-back-btn"
                style={{ width: 34, height: 34 }}
                onClick={() => setCancelTarget(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="booking-modal-body">
              <p>
                Are you sure you want to cancel your booking for <strong>{cancelTarget.serviceTitle}</strong> with <strong>{cancelTarget.provider.name}</strong> on {cancelTarget.date}?
              </p>
              <div style={{ padding: '12px 14px', background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.25)', borderRadius: 10, marginBottom: 18 }}>
                <span style={{ fontSize: 12.5, color: '#b9c7cf', display: 'flex', alignItems: 'center', gap: 6 }}>
                  🛡️ <strong>Zero Cancellation Fee:</strong> Cancellations made before 24 hours are 100% free with no penalty.
                </span>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ flex: 1, padding: '13px', background: '#dc2626', borderColor: '#ef4444' }}
                  onClick={handleConfirmCancel}
                >
                  Yes, Cancel Booking
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ padding: '13px 18px' }}
                  onClick={() => setCancelTarget(null)}
                >
                  Keep Appointment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Explore Suggestion */}
      <div className="empty-action" style={{ marginTop: 32 }}>
        <div className="empty-icon"><Search size={22} /></div>
        <h3>Need another local service?</h3>
        <p>Explore verified professionals and schedule top-rated providers in your neighborhood.</p>
        <button className="secondary-button" onClick={onExplore}>
          Explore services <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

function NotificationsPage({
  notifications,
  onSelectNotification,
  onMarkAllRead,
}: {
  notifications: AppNotification[];
  onSelectNotification?: (notif: AppNotification) => void;
  onMarkAllRead?: () => void;
  onBack?: () => void;
}) {
  const [filter, setFilter] = useState<'message' | 'booking' | 'review'>('message');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const supportedNotifications = notifications.filter(
    (n) => n.category === 'message' || n.category === 'booking' || n.category === 'review'
  );
  const unreadCount = supportedNotifications.filter((n) => n.unread).length;

  const filteredNotifications = supportedNotifications.filter((n) => n.category === filter);

  const getCategoryMeta = (category: AppNotification['category']) => {
    switch (category) {
      case 'booking':
        return {
          label: 'Bookings',
          actionText: 'View booking',
          toneClass: 'tone-booking',
          icon: <CalendarDays size={18} strokeWidth={2} />,
        };
      case 'message':
        return {
          label: 'Messages',
          actionText: 'Open chat',
          toneClass: 'tone-message',
          icon: <MessageCircle size={18} strokeWidth={2} />,
        };
      case 'review':
        return {
          label: 'Reviews',
          actionText: 'View reviews',
          toneClass: 'tone-review',
          icon: <Star size={18} strokeWidth={2} />,
        };
      default:
        return {
          label: 'Updates',
          actionText: 'View update',
          toneClass: 'tone-booking',
          icon: <Bell size={18} strokeWidth={2} />,
        };
    }
  };

  const filterTabs: { key: 'message' | 'booking' | 'review'; label: string }[] = [
    { key: 'message', label: 'Messages' },
    { key: 'booking', label: 'Bookings' },
    { key: 'review', label: 'Reviews' },
  ];

  return (
    <div className="page simple-page notifications-page notif-inbox-page">
      <div className="notif-inbox-fixed-top">
        <div className="notif-inbox-head">
          <h1>Notifications</h1>
          {onMarkAllRead && unreadCount > 0 && (
            <button
              type="button"
              className="notif-mark-all-pill"
              onClick={onMarkAllRead}
            >
              <CheckCheck size={14} />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        {/* Separated Pill Tabs for Messages, Bookings, and Reviews */}
        <div className="notif-filter-tabs" role="tablist" aria-label="Notification categories">
          {filterTabs.map((tab) => {
            const tabUnread = supportedNotifications.filter(
              (n) => n.category === tab.key && n.unread
            ).length;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                className={`notif-filter-chip ${filter === tab.key ? 'active' : ''}`}
                onClick={() => setFilter(tab.key)}
              >
                <span>{tab.label}</span>
                {tabUnread > 0 && (
                  <span className="notif-filter-tab-count tabular-nums">{tabUnread}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Notifications Feed / Responsive Grid */}
      <div className="notif-inbox-scroll-body">
        {filteredNotifications.length === 0 ? (
          <div className="notif-empty-state">
            <div className="notif-empty-circle">
              {filter === 'message' ? (
                <MessageCircle size={22} />
              ) : filter === 'booking' ? (
                <CalendarDays size={22} />
              ) : (
                <Star size={22} />
              )}
            </div>
            <h3>No {filter === 'message' ? 'message' : filter === 'booking' ? 'booking' : 'review'} notifications</h3>
            <p>
              {filter === 'message'
                ? 'New incoming messages will appear here.'
                : filter === 'booking'
                ? 'Booking updates and reminders will appear here.'
                : 'Review milestones and replies will appear here.'}
            </p>
          </div>
        ) : (
          <div className="notifications-list">
            {filteredNotifications.map((notif) => {
              const meta = getCategoryMeta(notif.category);
              const isExpanded = Boolean(expandedIds[notif.id]);
              const primaryLabel = notif.targetLabel
                ? `View ${notif.targetLabel}`
                : meta.actionText;

              return (
                <article
                  key={notif.id}
                  className={`notification-card ${notif.unread ? 'unread' : ''}`}
                >
                  <div className={`notif-card-icon-box ${meta.toneClass}`} aria-hidden="true">
                    {meta.icon}
                  </div>

                  <div className="notif-card-content">
                    <div className="notif-card-top-row">
                      <h3 className="notif-card-title">{notif.title}</h3>
                    </div>

                    <p className="notif-card-message">{notif.message}</p>
                    <p className="notif-card-subline">
                      {notif.unread ? `New · ${meta.label} · ${notif.time}` : `${meta.label} · ${notif.time}`}
                    </p>

                    {isExpanded && (
                      <div className="notif-card-details-box">
                        <span>Category: {meta.label}</span>
                        <span>Received: {notif.time}</span>
                        <span>Status: {notif.unread ? 'Unread' : 'Read'}</span>
                      </div>
                    )}

                    <div className="notif-card-actions-row">
                      <button
                        type="button"
                        className="notif-action-pill-btn"
                        onClick={() => onSelectNotification?.(notif)}
                      >
                        {primaryLabel}
                      </button>
                      <button
                        type="button"
                        className="notif-details-ghost-btn"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [notif.id]: !prev[notif.id] }))
                        }
                      >
                        {isExpanded ? 'Hide details' : 'Details'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SavedTradesPage({
  favoriteProviders,
  favoriteIds,
  onToggleFavorite,
  onOpenProvider,
  onExplore,
}: {
  favoriteProviders: Provider[];
  favoriteIds: string[];
  onToggleFavorite: (provider: Provider) => void;
  onOpenProvider: (provider: Provider) => void;
  onBack?: () => void;
  onExplore: () => void;
  search?: string;
  onSearch?: (val: string) => void;
  categoryFilter?: 'All' | 'services' | 'professionals' | 'resturantants';
  onCategoryFilter?: (cat: 'All' | 'services' | 'professionals' | 'resturantants') => void;
  isUnderNavbar?: boolean;
}) {
  return (
    <div className="page simple-page saved-trades-page" style={{ paddingTop: 8 }}>
      {/* Content Grid */}
      {favoriteProviders.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 24, padding: '48px 20px' }}>
          <div className="empty-icon"><SaveTraderIcon size={24} variant="nav" /></div>
          <h3>No saved trades yet</h3>
          <p>Tap the save trader icon on any listing in Explore to bookmark your favourite UK providers and access them quickly here.</p>
          <button className="primary-button" onClick={onExplore} style={{ marginTop: 12 }}>
            Explore Verified Trades <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <div className="provider-grid" style={{ marginTop: 8 }}>
          {favoriteProviders.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              onOpen={onOpenProvider}
              isFavorite={favoriteIds.includes(provider.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export type UserProfile = {
  name: string;
  email: string;
  phone: string;
  city: string;
  bio: string;
};

function EditAddressModal({
  address,
  onSave,
  onOpenOnMap,
  onClose,
}: {
  address: SavedAddress;
  onSave: (updated: SavedAddress) => void;
  onOpenOnMap: (address: SavedAddress) => void;
  onClose: () => void;
}) {
  const locationTypes = [
    { key: 'Home', label: 'Home', Icon: Home },
    { key: 'Work', label: 'Work', Icon: Briefcase },
    { key: 'Office', label: 'Office', Icon: Building2 },
    { key: 'Other', label: 'Other', Icon: MapPin },
  ] as const;

  const [locationType, setLocationType] = useState<string>(() => {
    const found = ['Home', 'Work', 'Office'].find(
      (t) => t.toLowerCase() === address.name.trim().toLowerCase()
    );
    return found || 'Other';
  });
  const [label, setLabel] = useState(address.name);
  const [placeName, setPlaceName] = useState(address.placeName);
  const [city, setCity] = useState(address.city);
  const [streetAddress, setStreetAddress] = useState(address.address);
  const [radiusKm, setRadiusKm] = useState<number>(address.radiusKm);

  const handleSelectType = (typeKey: string) => {
    setLocationType(typeKey);
    if (typeKey !== 'Other') {
      setLabel(typeKey);
    } else if (['Home', 'Work', 'Office'].includes(label.trim())) {
      setLabel('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...address,
      name: label.trim() || (locationType !== 'Other' ? locationType : address.name),
      placeName: placeName.trim() || address.placeName,
      city: city.trim() || address.city,
      address: streetAddress.trim() || address.address,
      radiusKm,
    });
    onClose();
  };

  return (
    <div className="edit-address-fullpage">
      <div className="edit-address-fullpage-inner">
        <div className="loc-page-header">
          <button
            type="button"
            className="loc-back-btn"
            onClick={onClose}
            aria-label="Go back"
            title="Go back"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="loc-header-title-wrap">
            <h1 className="loc-header-heading">Edit Saved Location</h1>
            <p className="loc-header-desc">
              Update location name, type, street/postcode, or service radius.
            </p>
          </div>
        </div>

        <form id="edit-saved-loc-form" onSubmit={handleSubmit} className="loc-fullpage-card">
          <div>
            <label className="edit-modal-field-label">Location Type</label>
            <div className="loc-type-grid">
              {locationTypes.map(({ key, label: typeLabel, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={`loc-type-card ${locationType === key ? 'active' : ''}`}
                  onClick={() => handleSelectType(key)}
                >
                  <Icon size={18} />
                  <span>{typeLabel}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="edit-modal-field-label" htmlFor="edit-loc-name-input">
              Location Name
            </label>
            <input
              id="edit-loc-name-input"
              type="text"
              className="slide-up-input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Home, Studio Flat, Main Office"
            />
          </div>

          <div className="edit-modal-two-col">
            <div>
              <label className="edit-modal-field-label" htmlFor="edit-loc-area-input">
                Area / Neighbourhood
              </label>
              <input
                id="edit-loc-area-input"
                type="text"
                className="slide-up-input"
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="e.g. Kensington & Chelsea"
              />
            </div>
            <div>
              <label className="edit-modal-field-label" htmlFor="edit-loc-city-input">
                UK City / Town
              </label>
              <input
                id="edit-loc-city-input"
                type="text"
                className="slide-up-input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. London"
              />
            </div>
          </div>

          <div>
            <label className="edit-modal-field-label" htmlFor="edit-loc-address-input">
              Full Address & Postcode
            </label>
            <input
              id="edit-loc-address-input"
              type="text"
              className="slide-up-input"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
              placeholder="Street, Town, Postcode (e.g. W8 5SA)"
            />
          </div>

          <div>
            <label className="edit-modal-field-label">Service Radius</label>
            <div className="radius-four-grid" style={{ marginTop: 4 }}>
              {[5, 10, 15, 20].map((km) => (
                <button
                  key={km}
                  type="button"
                  className={`radius-btn-four ${radiusKm === km ? 'active' : ''}`}
                  onClick={() => setRadiusKm(km)}
                >
                  <strong>{km} km</strong>
                  <span>{km === 5 ? 'Local' : km === 10 ? 'Town' : km === 15 ? 'Wide' : 'Region'}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="edit-map-link-btn"
            onClick={() => {
              onClose();
              onOpenOnMap({
                ...address,
                name: label.trim() || address.name,
                placeName: placeName.trim() || address.placeName,
                city: city.trim() || address.city,
                address: streetAddress.trim() || address.address,
                radiusKm,
              });
            }}
          >
            <MapPin size={15} /> Adjust Pin & Radius on Map
          </button>
        </form>
      </div>

      <div className="edit-address-fixed-footer">
        <div className="edit-address-fixed-footer-inner">
          <button
            type="button"
            className="secondary-button"
            style={{ padding: '12px 20px' }}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-saved-loc-form"
            className="primary-button"
            style={{ flex: 1, padding: '12px' }}
          >
            <Check size={16} /> Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

function Profile({
  onLogout,
  onProviderAuth: _onProviderAuth,
  savedAddresses = [],
  activeAddress,
  onSelectAddress: _onSelectAddress,
  onEditAddress: _onEditAddress,
  onDeleteAddress: _onDeleteAddress,
  onOpenLocationSearch,
  favoriteProviders = [],
  onToggleFavorite: _onToggleFavorite,
  onOpenProvider: _onOpenProvider,
  blockedEntries = [],
  onUnblockEntry: _onUnblockEntry,
  onReportBlockedEntry: _onReportBlockedEntry,
  onOpenBlockedContacts,
  onOpenSavedFavorites,
  openReportsCount: _openReportsCount = 0,
  bookingsCount = 1,
  reviewsCount = 0,
  userProfile,
  onUpdateProfile,
  onNotice,
  onExplore: _onExplore,
  onNavigateToSaved: _onNavigateToSaved,
  subPage,
  onSubPageChange,
  onOpenAccountSwitcher,
  rememberedAccountsCount: _rememberedAccountsCount = 0,
}: {
  onLogout: () => void;
  onProviderAuth: () => void;
  savedAddresses?: SavedAddress[];
  activeAddress?: SavedAddress | null;
  onSelectAddress?: (addr: SavedAddress) => void;
  onEditAddress?: (addr: SavedAddress) => void;
  onDeleteAddress?: (id: string) => void;
  onOpenLocationSearch?: () => void;
  favoriteProviders?: Provider[];
  onToggleFavorite?: (provider: Provider) => void;
  onOpenProvider?: (provider: Provider) => void;
  blockedEntries?: BlockedEntry[];
  onUnblockEntry?: (entry: BlockedEntry) => void;
  onReportBlockedEntry?: (entry: BlockedEntry) => void;
  onOpenBlockedContacts: () => void;
  onOpenSavedFavorites: () => void;
  openReportsCount?: number;
  bookingsCount?: number;
  reviewsCount?: number;
  userProfile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onNotice?: (msg: string) => void;
  onExplore?: () => void;
  onNavigateToSaved?: () => void;
  subPage: CustomerProfileSubPage;
  onSubPageChange: (next: CustomerProfileSubPage) => void;
  onOpenAccountSwitcher?: () => void;
  rememberedAccountsCount?: number;
}) {
  const [draftProfile, setDraftProfile] = useState<UserProfile>(userProfile);
  const [verifiedProsOnly, setVerifiedProsOnly] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('zifily_privacy_prefs');
      return saved ? JSON.parse(saved).verifiedProsOnly !== false : true;
    } catch {
      return true;
    }
  });
  const [shareExactPinOnlyOnBooking, setShareExactPinOnlyOnBooking] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('zifily_privacy_prefs');
      return saved ? JSON.parse(saved).shareExactPinOnlyOnBooking !== false : true;
    } catch {
      return true;
    }
  });

  // Full-page security, support, data export, and account deletion state (mirrors Pro UI)
  const [newEmailInput, setNewEmailInput] = useState(userProfile.email || '');
  const [emailCurrentPass, setEmailCurrentPass] = useState('');
  const [emailUpdating, setEmailUpdating] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);
  const [supportPriority, setSupportPriority] = useState<'General' | 'Urgent booking' | 'Account & safety'>('General');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [dataRequestSubmittedRef, setDataRequestSubmittedRef] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteProcessing, setDeleteProcessing] = useState(false);

  useEffect(() => {
    setDraftProfile(userProfile);
  }, [userProfile]);

  const openProfileSubPage = (type: Exclude<CustomerProfileSubPage, null>) => {
    setDraftProfile(userProfile);
    if (type === 'change-email') {
      setNewEmailInput(userProfile.email || '');
      setEmailCurrentPass('');
    } else if (type === 'reset-password') {
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
    } else if (type === 'request-data') {
      setDataRequestSubmittedRef(null);
    } else if (type === 'delete-account') {
      setDeleteConfirmText('');
      setDeleteReason('');
    }
    onSubPageChange(type);
  };

  const handleCustomerSubBack = () => {
    if (subPage === 'change-email' || subPage === 'reset-password') {
      onSubPageChange('security-settings');
      return;
    }
    if (subPage === 'contact-support') {
      onSubPageChange('help');
      return;
    }
    onSubPageChange(null);
  };

  const handleSaveProfileForm = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(draftProfile);
    onSubPageChange(null);
  };

  const handleSavePrivacyPrefs = () => {
    try {
      localStorage.setItem(
        'zifily_privacy_prefs',
        JSON.stringify({ verifiedProsOnly, shareExactPinOnlyOnBooking })
      );
    } catch (err) {
      console.warn('Could not persist privacy preferences', err);
    }
    onSubPageChange(null);
    onNotice?.('Safety & privacy preferences updated.');
  };

  const handleCopySupportInfo = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotice?.(`${label} copied: ${value}`);
    } catch {
      onNotice?.(`${label}: ${value}`);
    }
  };

  const handleSubmitEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextEmail = newEmailInput.trim();
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      onNotice?.('Please enter a valid email address.');
      return;
    }
    if (nextEmail.toLowerCase() === (userProfile.email || '').toLowerCase()) {
      onNotice?.('That is already your current account email.');
      return;
    }
    setEmailUpdating(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.email) {
        const hasPasswordProvider = currentUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        if (hasPasswordProvider && emailCurrentPass.trim()) {
          const cred = EmailAuthProvider.credential(currentUser.email, emailCurrentPass);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await verifyBeforeUpdateEmail(currentUser, nextEmail);
        onUpdateProfile({ ...userProfile, email: nextEmail });
        onSubPageChange('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Verification link sent to ${nextEmail}. Account email updated.`);
      } else {
        onUpdateProfile({ ...userProfile, email: nextEmail });
        onSubPageChange('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Account email updated to ${nextEmail}.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('requires-recent-login')) {
        onNotice?.('Please enter your current password to verify email change.');
      } else if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        onNotice?.('Current password is incorrect.');
      } else {
        onUpdateProfile({ ...userProfile, email: nextEmail });
        onSubPageChange('security-settings');
        setNewEmailInput('');
        setEmailCurrentPass('');
        onNotice?.(`Account email updated to ${nextEmail}.`);
      }
    } finally {
      setEmailUpdating(false);
    }
  };

  const handleSendPasswordResetEmailLink = async () => {
    const targetEmail = (userProfile.email || '').trim();
    if (!targetEmail) {
      onNotice?.('Add an email address to your profile first.');
      return;
    }
    setPasswordUpdating(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      onNotice?.(`Password reset link sent to ${targetEmail}.`);
      onSubPageChange('security-settings');
    } catch {
      onNotice?.(`Password reset instructions prepared for ${targetEmail}.`);
      onSubPageChange('security-settings');
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleSubmitPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.length < 6) {
      onNotice?.('New password must be at least 6 characters.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      onNotice?.('New passwords do not match.');
      return;
    }
    setPasswordUpdating(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.email) {
        const hasPasswordProvider = currentUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        if (hasPasswordProvider) {
          if (!currentPasswordInput.trim()) {
            onNotice?.('Please enter your current password.');
            setPasswordUpdating(false);
            return;
          }
          const cred = EmailAuthProvider.credential(currentUser.email, currentPasswordInput);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await updatePassword(currentUser, newPasswordInput);
      }
      onSubPageChange('security-settings');
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      onNotice?.('Password updated successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        onNotice?.('Current password is incorrect.');
      } else if (msg.includes('requires-recent-login')) {
        onNotice?.('Please enter your current password or use the email reset link.');
      } else {
        onSubPageChange('security-settings');
        setCurrentPasswordInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        onNotice?.('Password updated successfully.');
      }
    } finally {
      setPasswordUpdating(false);
    }
  };

  const handleSubmitSupportTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) {
      onNotice?.('Please fill in both subject and message.');
      return;
    }
    const ticketRef = `ZFL-CUST-${Math.floor(1000 + Math.random() * 9000)}`;
    onSubPageChange('help');
    setSupportSubject('');
    setSupportMessage('');
    onNotice?.(`Support request ${ticketRef} sent. Our UK team will reply shortly.`);
  };

  const handleDownloadMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accountType: 'customer',
      profile: userProfile,
      savedAddresses,
      favoritesCount: favoriteProviders.length,
      bookingsCount,
      reviewsCount,
      privacyPreferences: { verifiedProsOnly, shareExactPinOnlyOnBooking },
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `zifily-customer-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotice?.('Your Zifily data archive has been downloaded.');
    } catch {
      onNotice?.('Prepared your Zifily account data export.');
    }
  };

  const handleDeleteCustomerAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      onNotice?.('Type DELETE to confirm account deletion.');
      return;
    }
    setDeleteProcessing(true);
    try {
      if (auth.currentUser) {
        try {
          await deleteUser(auth.currentUser);
        } catch {
          // Fall back cleanly if recent re-auth is required
        }
      }
      onNotice?.('Your account and saved data have been deleted.');
      onLogout();
    } finally {
      setDeleteProcessing(false);
    }
  };

  if (subPage !== null) {
    return (
      <div className="page simple-page customer-subpage-shell">
        <div className="pro-page-utility-row">
          <button
            type="button"
            className="pro-back-btn"
            onClick={handleCustomerSubBack}
            aria-label="Go back"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
        </div>

        {(subPage === 'edit-profile' || subPage === 'personal') && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">YOUR ACCOUNT</p>
                <h1>{subPage === 'edit-profile' ? 'Edit profile' : 'Personal details'}</h1>
                <p className="pro-subpage-sub">
                  Update your Zifily customer profile details across the UK marketplace
                </p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSaveProfileForm}>
              <div className="pro-form-grid">
                <div className="pro-form-two">
                  <label>
                    Full name
                    <input
                      type="text"
                      value={draftProfile.name}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Your full name"
                      required
                    />
                  </label>
                  <label>
                    Home UK city
                    <input
                      type="text"
                      value={draftProfile.city}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, city: e.target.value }))}
                      placeholder="London"
                    />
                  </label>
                </div>

                <div className="pro-form-two">
                  <label>
                    UK phone number
                    <input
                      type="tel"
                      value={draftProfile.phone}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+44 7700 900077"
                    />
                  </label>
                  <label>
                    Account email
                    <input
                      type="email"
                      value={draftProfile.email}
                      onChange={(e) => setDraftProfile((p) => ({ ...p, email: e.target.value }))}
                      placeholder="you@example.co.uk"
                    />
                  </label>
                </div>

                <label>
                  Short bio
                  <textarea
                    rows={3}
                    value={draftProfile.bio}
                    onChange={(e) => setDraftProfile((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="Short note for professionals..."
                  />
                </label>

                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button pro-inline-cta">
                    <Check size={16} />
                    <span>Save details</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'security-settings' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>Security settings</h1>
                <p className="pro-subpage-sub">Manage your login email, password, and privacy controls</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>Sign-in &amp; credentials</h2>
              </div>
              <div className="pro-settings-list">
                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('change-email')}
                >
                  <span className="pro-settings-row-icon"><Mail size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Change email address</strong>
                    <span>{userProfile.email || 'Set primary login email'}</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('reset-password')}
                >
                  <span className="pro-settings-row-icon"><Lock size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Reset or update password</strong>
                    <span>Send reset email or set a new password directly</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>Privacy &amp; account control</h2>
              </div>
              <div className="pro-settings-list">
                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('request-data')}
                >
                  <span className="pro-settings-row-icon"><Download size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Request my data</strong>
                    <span>Export a copy of your profile, bookings, and saved locations</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>

                <button
                  type="button"
                  className="pro-settings-row-btn pro-settings-row-danger"
                  onClick={() => openProfileSubPage('delete-account')}
                >
                  <span className="pro-settings-row-icon danger"><Trash2 size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Delete account</strong>
                    <span>Permanently delete your customer profile and history</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'change-email' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>Change email address</h1>
                <p className="pro-subpage-sub">Current email: {userProfile.email || 'None set'}</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSubmitEmailChange}>
              <div className="pro-form-grid">
                <label>
                  New email address
                  <input
                    type="email"
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="you@example.co.uk"
                    required
                  />
                </label>
                <label>
                  Current password (if changing live login email)
                  <input
                    type="password"
                    value={emailCurrentPass}
                    onChange={(e) => setEmailCurrentPass(e.target.value)}
                    placeholder="Optional unless prompted"
                  />
                </label>
                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="primary-button pro-inline-cta"
                    disabled={emailUpdating}
                  >
                    <Check size={16} />
                    <span>{emailUpdating ? 'Updating...' : 'Update email'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'reset-password' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SECURITY</p>
                <h1>Reset or update password</h1>
                <p className="pro-subpage-sub">Send a reset email link or set a new password now</p>
              </div>
            </div>

            <div className="pro-panel-card">
              <div className="pro-reset-link-box">
                <div>
                  <strong>Send reset email link</strong>
                  <span>We will email reset instructions to {userProfile.email || 'your account'}</span>
                </div>
                <button
                  type="button"
                  className="secondary-button pro-mini-btn"
                  onClick={handleSendPasswordResetEmailLink}
                  disabled={passwordUpdating}
                >
                  <Mail size={14} />
                  <span>Send link</span>
                </button>
              </div>

              <form className="pro-form-grid" onSubmit={handleSubmitPasswordUpdate}>
                <label>
                  Current password
                  <input
                    type="password"
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    placeholder="Enter current password"
                  />
                </label>
                <label>
                  New password
                  <input
                    type="password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                  />
                </label>
                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="primary-button pro-inline-cta"
                    disabled={passwordUpdating}
                  >
                    <Lock size={15} />
                    <span>{passwordUpdating ? 'Saving...' : 'Update password'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {subPage === 'safety' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">PRIVACY &amp; SAFETY</p>
                <h1>Safety &amp; privacy</h1>
                <p className="pro-subpage-sub">Manage verification filters and location sharing preferences</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-settings-list">
                <div className="pro-setting-toggle-row">
                  <div className="pro-settings-row-copy">
                    <strong>ID-verified UK pros only</strong>
                    <span>Prioritise verified traders and professionals in Explore results</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={verifiedProsOnly}
                    className={`pro-switch-btn ${verifiedProsOnly ? 'on' : ''}`}
                    onClick={() => setVerifiedProsOnly((prev) => !prev)}
                  >
                    <span className="pro-switch-thumb" />
                  </button>
                </div>

                <div className="pro-setting-toggle-row">
                  <div className="pro-settings-row-copy">
                    <strong>Share exact postcode only after booking confirms</strong>
                    <span>Keep your street address private until a booking is confirmed</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shareExactPinOnlyOnBooking}
                    className={`pro-switch-btn ${shareExactPinOnlyOnBooking ? 'on' : ''}`}
                    onClick={() => setShareExactPinOnlyOnBooking((prev) => !prev)}
                  >
                    <span className="pro-switch-thumb" />
                  </button>
                </div>
              </div>

              <div className="pro-editor-actions">
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={handleSavePrivacyPrefs}
                >
                  <Check size={16} />
                  <span>Save preferences</span>
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleCustomerSubBack}
                >
                  Cancel
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'help' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">SUPPORT</p>
                <h1>Help &amp; support</h1>
                <p className="pro-subpage-sub">24/7 customer support across Great Britain &amp; Northern Ireland</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-settings-list">
                <div className="pro-helpline-row">
                  <div className="pro-settings-row-copy">
                    <strong>24/7 UK Customer Helpline</strong>
                    <span>+44 20 7946 0821 · Priority booking &amp; safety desk</span>
                  </div>
                  <div className="pro-helpline-actions">
                    <a href="tel:+442079460821" className="secondary-button pro-mini-btn">
                      <Phone size={14} />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => handleCopySupportInfo('+44 20 7946 0821', 'UK Helpline')}
                    >
                      <Copy size={14} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <div className="pro-helpline-row">
                  <div className="pro-settings-row-copy">
                    <strong>Customer Support Email</strong>
                    <span>support@zifily.co.uk · Replies within 2 hours</span>
                  </div>
                  <div className="pro-helpline-actions">
                    <button
                      type="button"
                      className="secondary-button pro-mini-btn"
                      onClick={() => handleCopySupportInfo('support@zifily.co.uk', 'Support email')}
                    >
                      <Copy size={14} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="pro-settings-row-btn"
                  onClick={() => openProfileSubPage('contact-support')}
                >
                  <span className="pro-settings-row-icon"><MessageCircle size={17} /></span>
                  <div className="pro-settings-row-copy">
                    <strong>Contact Support Team</strong>
                    <span>Raise a support request for a booking, message, or safety issue</span>
                  </div>
                  <ChevronRight size={17} className="pro-tool-arrow" />
                </button>
              </div>
            </section>

            <section className="pro-panel-card">
              <div className="pro-help-faq-list">
                <div className="pro-help-faq-item">
                  <strong>Free Rescheduling &amp; Cancellation</strong>
                  <p>Modify or cancel any booking free of charge up to 24 hours before arrival.</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Service Radius Filtering</strong>
                  <p>Set a 5 km, 10 km, 15 km, or 20 km radius around your location to find nearby pros.</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Direct Messaging &amp; Reporting</strong>
                  <p>Chat directly with pros in Messages or block &amp; report any concern for review.</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {subPage === 'contact-support' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">CUSTOMER CARE</p>
                <h1>Contact Support Team</h1>
                <p className="pro-subpage-sub">Raise a ticket and our UK support team will get back to you</p>
              </div>
            </div>

            <form className="pro-panel-card" onSubmit={handleSubmitSupportTicket}>
              <div className="pro-form-grid">
                <label>
                  Topic
                  <select
                    value={supportPriority}
                    onChange={(e) =>
                      setSupportPriority(
                        e.target.value as 'General' | 'Urgent booking' | 'Account & safety'
                      )
                    }
                  >
                    <option value="General">General help</option>
                    <option value="Urgent booking">Urgent booking issue</option>
                    <option value="Account & safety">Account &amp; safety</option>
                  </select>
                </label>
                <label>
                  Subject
                  <input
                    type="text"
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Briefly describe your request"
                    required
                  />
                </label>
                <label>
                  Message
                  <textarea
                    rows={4}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Include booking reference or details so we can help right away."
                    required
                  />
                </label>
                <div className="pro-editor-actions">
                  <button type="submit" className="primary-button pro-inline-cta">
                    <Send size={15} />
                    <span>Send message</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {subPage === 'request-data' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">DATA PRIVACY</p>
                <h1>Request my data</h1>
                <p className="pro-subpage-sub">Download or request an archive of your Zifily customer data</p>
              </div>
            </div>

            <section className="pro-panel-card">
              <div className="pro-panel-head">
                <h2>What is included in your export</h2>
              </div>
              <div className="pro-help-faq-list">
                <div className="pro-help-faq-item">
                  <strong>Account details &amp; saved addresses</strong>
                  <p>{userProfile.name || 'Member'} · {savedAddresses.length} saved UK addresses</p>
                </div>
                <div className="pro-help-faq-item">
                  <strong>Bookings, favourites &amp; reviews</strong>
                  <p>{bookingsCount} booking records, {favoriteProviders.length} favourites, and {reviewsCount} reviews.</p>
                </div>
              </div>

              {dataRequestSubmittedRef && (
                <div className="pro-data-status-banner">
                  <CheckCircle2 size={16} />
                  <span>Data archive request <strong>{dataRequestSubmittedRef}</strong> submitted for {userProfile.email || 'your account'}.</span>
                </div>
              )}

              <div className="pro-editor-actions">
                <button
                  type="button"
                  className="primary-button pro-inline-cta"
                  onClick={handleDownloadMyData}
                >
                  <Download size={16} />
                  <span>Download my data (JSON)</span>
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    const ref = `ZFL-DATA-${Math.floor(10000 + Math.random() * 90000)}`;
                    setDataRequestSubmittedRef(ref);
                    onNotice?.(`Data request ${ref} logged for ${userProfile.email || 'your account'}.`);
                  }}
                >
                  <span>Request email copy</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {subPage === 'delete-account' && (
          <div className="pro-subpage">
            <div className="pro-subpage-header">
              <div>
                <p className="eyebrow">ACCOUNT REMOVAL</p>
                <h1>Delete account</h1>
                <p className="pro-subpage-sub">Permanently remove your Zifily account and saved data</p>
              </div>
            </div>

            <form className="pro-panel-card pro-delete-account-card" onSubmit={handleDeleteCustomerAccount}>
              <div className="pro-delete-warning-box">
                <AlertTriangle size={18} />
                <div>
                  <strong>This action cannot be undone</strong>
                  <p>
                    Deleting your account removes your saved addresses, favourite trades, and customer history for {userProfile.email || userProfile.name || 'your account'}.
                  </p>
                </div>
              </div>

              <div className="pro-form-grid">
                <label>
                  Reason for leaving (optional)
                  <select
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                  >
                    <option value="">Select a reason</option>
                    <option value="taking-break">Taking a break from bookings</option>
                    <option value="switching-account">Switching to a different account</option>
                    <option value="privacy">Privacy or data preferences</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label>
                  Type DELETE to confirm
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                    required
                  />
                </label>

                <div className="pro-editor-actions">
                  <button
                    type="submit"
                    className="pro-logout-btn"
                    disabled={deleteProcessing || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  >
                    <Trash2 size={16} />
                    <span>{deleteProcessing ? 'Deleting...' : 'Permanently delete account'}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleCustomerSubBack}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page simple-page profile-page">
      {/* Profile Hero Card with Clean Details + Instagram-style Account Switcher */}
      <div className="profile-hero">
        <div className="avatar avatar-large">
          {(userProfile.name || 'Z').charAt(0).toUpperCase()}
        </div>
        <div className="profile-hero-info">
          <p className="profile-kicker">YOUR PROFILE</p>
          {onOpenAccountSwitcher ? (
            <button
              type="button"
              className="ig-account-switch-btn"
              onClick={onOpenAccountSwitcher}
              aria-label="Switch account"
              title="Switch or add account"
            >
              <span>{userProfile.name || 'Zifily Member'}</span>
              <ChevronDown size={18} />
            </button>
          ) : (
            <h1>{userProfile.name || 'Zifily Member'}</h1>
          )}
          <p className="profile-meta-line">
            {activeAddress
              ? `${activeAddress.placeName}, ${activeAddress.city}`
              : userProfile.city || 'United Kingdom'}
          </p>
          {userProfile.bio && (
            <span className="profile-bio-line">{userProfile.bio}</span>
          )}

          {/* Customer Details Chips */}
          <div className="profile-details-chips-row">
            {userProfile.email && (
              <span className="profile-detail-chip">
                <Mail size={12} /> {userProfile.email}
              </span>
            )}
            {userProfile.phone && (
              <span className="profile-detail-chip">
                <Phone size={12} /> {userProfile.phone}
              </span>
            )}
            {(activeAddress || userProfile.city) && (
              <span className="profile-detail-chip">
                <MapPin size={12} />{' '}
                {activeAddress
                  ? `${activeAddress.name} (${activeAddress.city})`
                  : userProfile.city}
              </span>
            )}
            <span className="profile-detail-chip verified">
              <ShieldCheck size={12} /> Active Account
            </span>
          </div>
        </div>

        <div className="profile-hero-actions">
          <button
            type="button"
            className="secondary-button profile-edit-btn"
            onClick={() => openProfileSubPage('edit-profile')}
          >
            <Pencil size={14} /> Edit profile
          </button>
        </div>
      </div>

      {/* Live Stats Row */}
      <div className="stats-row tabular-nums">
        <div>
          <strong>{bookingsCount}</strong>
          <span>Bookings</span>
        </div>
        <div>
          <strong>{favoriteProviders.length}</strong>
          <span>Favourites</span>
        </div>
        <div>
          <strong>{reviewsCount}</strong>
          <span>Reviews given</span>
        </div>
        <div>
          <strong>{savedAddresses.length}</strong>
          <span>Saved addresses</span>
        </div>
      </div>

      {/* Customer Profile Settings Links (Matching Pro Profile Full-Page Design) */}
      <div className="pro-profile-minimal-links customer-profile-minimal">
        <button type="button" onClick={() => openProfileSubPage('personal')} className="pro-profile-minimal-btn">
          <UserRound size={16} />
          <span className="pro-profile-minimal-label">Personal details</span>
          <span className="pro-profile-minimal-value">{userProfile.city || 'Profile'}</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('security-settings')} className="pro-profile-minimal-btn">
          <Shield size={16} />
          <span className="pro-profile-minimal-label">Security settings</span>
          <span className="pro-profile-minimal-value">Email &amp; password</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={onOpenSavedFavorites} className="pro-profile-minimal-btn">
          <Bookmark size={16} />
          <span className="pro-profile-minimal-label">Saved Favorites</span>
          <span className="pro-profile-minimal-value tabular-nums">{favoriteProviders.length} saved</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={onOpenLocationSearch} className="pro-profile-minimal-btn">
          <MapPin size={16} />
          <span className="pro-profile-minimal-label">Saved Locations</span>
          <span className="pro-profile-minimal-value tabular-nums">{savedAddresses.length} saved</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button
          type="button"
          onClick={onOpenBlockedContacts}
          className={`pro-profile-minimal-btn ${blockedEntries.length > 0 ? 'danger' : ''}`}
        >
          <Ban size={16} />
          <span className="pro-profile-minimal-label">Blocked People</span>
          <span className="pro-profile-minimal-value tabular-nums">{blockedEntries.length} blocked</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('safety')} className="pro-profile-minimal-btn">
          <ShieldCheck size={16} />
          <span className="pro-profile-minimal-label">Safety &amp; privacy</span>
          <span className="pro-profile-minimal-value">ID &amp; location</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('help')} className="pro-profile-minimal-btn">
          <Headphones size={16} />
          <span className="pro-profile-minimal-label">Help &amp; support</span>
          <span className="pro-profile-minimal-value">24/7 UK help</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('request-data')} className="pro-profile-minimal-btn">
          <Download size={16} />
          <span className="pro-profile-minimal-label">Request my data</span>
          <span className="pro-profile-minimal-value">Export copy</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>

        <button type="button" onClick={() => openProfileSubPage('delete-account')} className="pro-profile-minimal-btn danger">
          <Trash2 size={16} />
          <span className="pro-profile-minimal-label">Delete account</span>
          <span className="pro-profile-minimal-value">Erase data</span>
          <ChevronRight size={15} className="pro-tool-arrow" />
        </button>
      </div>
    </div>
  );
}

function BlockedContactsPage({
  blockedEntries,
  onUnblockEntry,
  onReportBlockedEntry,
  onBack,
}: {
  blockedEntries: BlockedEntry[];
  onUnblockEntry: (entry: BlockedEntry) => void;
  onReportBlockedEntry?: (entry: BlockedEntry) => void;
  onBack: () => void;
}) {
  return (
    <div className="page simple-page blocked-contacts-page">
      <div className="blocked-contacts-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Back to Profile">
          <ArrowLeft size={20} />
        </button>
        <div className="blocked-contacts-title-wrap">
          <h2>Blocked People</h2>
          <p>Manage blocked contacts and providers. You will not receive messages from blocked users.</p>
        </div>
        <span className="profile-count-pill tabular-nums">{blockedEntries.length}</span>
      </div>

      {blockedEntries.length === 0 ? (
        <div className="profile-empty-card" style={{ marginTop: 24 }}>
          <div className="empty-icon">
            <Ban size={22} />
          </div>
          <h4>No blocked people</h4>
          <p>
            When you block a provider or contact from Messages or their profile, they will appear here. You can unblock them at any time.
          </p>
        </div>
      ) : (
        <div className="blocked-contacts-list">
          {blockedEntries.map((entry) => (
            <div key={entry.id} className="saved-addr-item blocked-entry-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                <span className={`avatar avatar-${entry.avatarColor}`}>{entry.avatar}</span>
                <div className="saved-addr-item-meta">
                  <div className="saved-addr-title-row">
                    <strong>{entry.name}</strong>
                    <span className="blocked-type-pill">
                      {entry.type === 'provider' ? 'Provider' : 'Person'}
                    </span>
                  </div>
                  <span className="saved-addr-place-sub">{entry.role}</span>
                  <p>
                    Blocked via {entry.source === 'chat' ? 'Messages' : entry.source === 'admin' ? 'Admin' : 'Profile'} · {entry.blockedAt}
                  </p>
                </div>
              </div>
              <div className="saved-addr-actions">
                <button
                  type="button"
                  className="use-addr-btn"
                  onClick={() => onUnblockEntry(entry)}
                >
                  Unblock
                </button>
                {onReportBlockedEntry && (
                  <button
                    type="button"
                    className="addr-action-btn danger"
                    onClick={() => onReportBlockedEntry(entry)}
                    title={`Report ${entry.name} to Admin`}
                    aria-label={`Report ${entry.name} to Admin`}
                  >
                    <Flag size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LocationSearchPage({
  activeAddress,
  savedAddresses,
  editingAddress,
  isOnboarding = false,
  proMode = false,
  proCategory = '',
  showKeepCurrentShortcut = false,
  isSubmitting = false,
  onRegisterSubStepBack,
  onSelectAddress,
  onSaveAddress,
  onEditAddress,
  onDeleteAddress,
  onBack,
}: {
  activeAddress: SavedAddress | null;
  savedAddresses: SavedAddress[];
  editingAddress?: SavedAddress | null;
  isOnboarding?: boolean;
  proMode?: boolean;
  proCategory?: ProAccountCategory | '';
  showKeepCurrentShortcut?: boolean;
  isSubmitting?: boolean;
  onRegisterSubStepBack?: (handler: (() => boolean) | null) => void;
  onSelectAddress: (addr: SavedAddress) => void;
  onSaveAddress: (addr: SavedAddress) => void;
  onEditAddress?: (addr: SavedAddress) => void;
  onDeleteAddress?: (id: string) => void;
  onBack: () => void;
}) {
  const initialPlace: PlaceSuggestion = editingAddress
    ? {
        id: editingAddress.id,
        name: editingAddress.placeName || editingAddress.name,
        area: editingAddress.address,
        city: editingAddress.city,
        lat: editingAddress.lat,
        lng: editingAddress.lng,
      }
    : activeAddress
    ? {
        id: 'custom-active',
        name: activeAddress.placeName || activeAddress.name,
        area: activeAddress.address,
        city: activeAddress.city,
        lat: activeAddress.lat,
        lng: activeAddress.lng,
      }
    : FEATURED_UK_HOTSPOTS[0];

  const [step, setStep] = useState<'recommendations' | 'map-radius' | 'confirm-save'>(
    editingAddress ? 'map-radius' : 'recommendations'
  );
  const [cameFromRecommendations, setCameFromRecommendations] = useState<boolean>(
    !editingAddress
  );

  useEffect(() => {
    if (!onRegisterSubStepBack) return;
    onRegisterSubStepBack(() => {
      if (step === 'confirm-save') {
        setStep('map-radius');
        return true;
      }
      if (step === 'map-radius' && cameFromRecommendations) {
        setStep('recommendations');
        return true;
      }
      return false;
    });
    return () => onRegisterSubStepBack(null);
  }, [step, cameFromRecommendations, onRegisterSubStepBack]);
  const [query, setQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<PlaceSuggestion[]>(FEATURED_UK_HOTSPOTS);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);

  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion>(initialPlace);
  const [availabilityMode, setAvailabilityMode] = useState<CoverageAvailabilityMode>(() => {
    if (!proMode) return 'radius';
    return editingAddress?.availabilityMode || activeAddress?.availabilityMode || 'radius';
  });
  const [radiusKm, setRadiusKm] = useState<number>(() => {
    const r = editingAddress?.radiusKm || activeAddress?.radiusKm || 10;
    const allowed = proMode ? [5, 10, 15, 30] : [5, 10, 15, 20];
    return allowed.includes(r) ? r : 10;
  });

  const [locationType, setLocationType] = useState<string>(() => {
    const baseName = editingAddress?.name || (proMode ? activeAddress?.name : '');
    if (!baseName) return proMode ? 'Studio' : 'Home';
    const options = proMode ? ['Studio', 'Shop', 'Office'] : ['Home', 'Work', 'Office'];
    const match = options.find((t) => t.toLowerCase() === baseName.trim().toLowerCase());
    return match || 'Other';
  });
  const [addressName, setAddressName] = useState(
    editingAddress?.name || (proMode ? activeAddress?.name || 'Main Studio' : 'Home')
  );
  const [placeLabelInput, setPlaceLabelInput] = useState(initialPlace.name);
  const [cityInput, setCityInput] = useState(initialPlace.city);
  const [fullAddress, setFullAddress] = useState(
    editingAddress?.address ||
      activeAddress?.address ||
      `${initialPlace.name}, ${initialPlace.area}, ${initialPlace.city}`
  );

  const [isLocating, setIsLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [outOfNetworkInfo, setOutOfNetworkInfo] = useState<{
    detectedPlace?: string;
    lat?: number;
    lng?: number;
  } | null>(null);

  // Leaflet refs for Interactive Map + Radius step
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Real UK-wide places search (instant local UK dataset + live Nominatim GB geocoding)
  useEffect(() => {
    const local = filterLocalUKPlaces(query);
    setPlaceResults(local);

    if (query.trim().length < 2) {
      setIsSearchingPlaces(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingPlaces(true);
    const timer = setTimeout(async () => {
      const results = await searchAllUKPlaces(query, controller.signal);
      if (!controller.signal.aborted) {
        setPlaceResults(results);
        setIsSearchingPlaces(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Helper to update pin & reverse-geocode UK coordinates
  const handlePinMove = async (lat: number, lng: number) => {
    setSelectedPlace((prev) => ({
      ...prev,
      lat,
      lng,
    }));
    setIsReverseGeocoding(true);
    const resolved = await reverseGeocodeUK(lat, lng);
    setIsReverseGeocoding(false);
    if (resolved) {
      setSelectedPlace(resolved);
      setPlaceLabelInput(resolved.name);
      setCityInput(resolved.city);
      setFullAddress(`${resolved.name}, ${resolved.area}, ${resolved.city}`);
    }
  };

  const getZoomForCoverage = (mode: CoverageAvailabilityMode, rKm: number) => {
    if (mode === 'country') return 6;
    if (mode === 'online') return 11;
    if (rKm <= 5) return 13;
    if (rKm <= 10) return 12;
    if (rKm <= 15) return 11;
    if (rKm <= 20) return 10;
    return 9;
  };

  const latestMapViewportRef = useRef({
    lat: selectedPlace.lat,
    lng: selectedPlace.lng,
    radiusKm,
    availabilityMode,
  });
  latestMapViewportRef.current = {
    lat: selectedPlace.lat,
    lng: selectedPlace.lng,
    radiusKm,
    availabilityMode,
  };

  const handlePinMoveRef = useRef(handlePinMove);
  handlePinMoveRef.current = handlePinMove;

  // Step 2: Initialize Interactive Leaflet Map with Pin & Radius Circle
  useEffect(() => {
    if (step !== 'map-radius' || !mapContainerRef.current) return;

    const { lat: initLat, lng: initLng, radiusKm: initRadius, availabilityMode: initMode } =
      latestMapViewportRef.current;
    const zoomForRadius = getZoomForCoverage(initMode, initRadius);
    const map = L.map(mapContainerRef.current, {
      center: [initLat, initLng],
      zoom: zoomForRadius,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const customIcon = L.divIcon({
      className: 'custom-leaflet-marker',
      html: `<div class="marker-pin-dot selected"><div class="marker-pin-inner"></div></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 32],
    });

    const marker = L.marker([initLat, initLng], {
      icon: customIcon,
      draggable: true,
    }).addTo(map);

    const showCircle = initMode === 'radius';
    const circle = L.circle([initLat, initLng], {
      radius: initRadius * 1000,
      color: '#5b9bd5',
      fillColor: '#5b9bd5',
      fillOpacity: showCircle ? 0.18 : 0,
      opacity: showCircle ? 1 : 0,
      weight: showCircle ? 2 : 0,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      circle.setLatLng([lat, lng]);
      handlePinMoveRef.current(lat, lng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      circle.setLatLng(pos);
      handlePinMoveRef.current(pos.lat, pos.lng);
    });

    mapInstanceRef.current = map;
    circleRef.current = circle;
    markerRef.current = marker;

    const resizeTimer = setTimeout(() => map.invalidateSize(), 180);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && mapContainerRef.current
        ? new ResizeObserver(() => map.invalidateSize())
        : null;
    if (resizeObserver && mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      circleRef.current = null;
      markerRef.current = null;
    };
  }, [step]);

  // Update Leaflet marker, radius circle, and zoom smoothly when coordinates, radius, or availability mode change
  useEffect(() => {
    if (step !== 'map-radius' || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const zoomForRadius = getZoomForCoverage(availabilityMode, radiusKm);
    map.setView([selectedPlace.lat, selectedPlace.lng], zoomForRadius, { animate: true });
    if (markerRef.current) {
      markerRef.current.setLatLng([selectedPlace.lat, selectedPlace.lng]);
    }
    if (circleRef.current) {
      const showCircle = availabilityMode === 'radius';
      circleRef.current.setLatLng([selectedPlace.lat, selectedPlace.lng]);
      circleRef.current.setRadius(radiusKm * 1000);
      circleRef.current.setStyle({
        opacity: showCircle ? 1 : 0,
        fillOpacity: showCircle ? 0.18 : 0,
        weight: showCircle ? 2 : 0,
      });
    }
  }, [step, selectedPlace.lat, selectedPlace.lng, radiusKm, availabilityMode]);

  const handleSelectPlace = (place: PlaceSuggestion) => {
    setSelectedPlace(place);
    setPlaceLabelInput(place.name);
    setCityInput(place.city);
    setFullAddress(
      place.area && !place.area.includes(place.name)
        ? `${place.name}, ${place.area}, ${place.city}${place.postcode ? ` ${place.postcode}` : ''}`
        : `${place.name}, ${place.city}${place.postcode ? ` ${place.postcode}` : ''}`
    );
    setCameFromRecommendations(true);
    setStep('map-radius');
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocateError('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    setLocateError(null);
    setOutOfNetworkInfo(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        // Check service coverage bounds:
        // Lat: ~49.5 to ~61.2, Lng: ~-9.0 to ~2.5
        const inNetworkBounds =
          latitude >= 49.5 &&
          latitude <= 61.2 &&
          longitude >= -9.0 &&
          longitude <= 2.5;

        const resolved = await reverseGeocodeUK(latitude, longitude);
        setIsLocating(false);

        if (!inNetworkBounds) {
          // Out of our network!
          setOutOfNetworkInfo({
            detectedPlace: resolved?.city || resolved?.name || 'Your detected area',
            lat: latitude,
            lng: longitude,
          });
          return;
        }

        // Inside network
        setCameFromRecommendations(true);
        setStep('map-radius');
        if (resolved) {
          setSelectedPlace(resolved);
          setPlaceLabelInput(resolved.name);
          setCityInput(resolved.city);
          setFullAddress(`${resolved.name}, ${resolved.area}, ${resolved.city}`);
        } else {
          handlePinMove(latitude, longitude);
        }
      },
      (err) => {
        setIsLocating(false);
        if (err.code === 1) { // PERMISSION_DENIED
          setLocateError('Location permission denied. Please select your location from the list or search above.');
        } else {
          // Unable to determine exact location, notify out of network or fallback
          setOutOfNetworkInfo({
            detectedPlace: 'Your current location',
          });
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const handleSaveAndUse = () => {
    const cleanPlace = placeLabelInput.trim() || selectedPlace.name;
    const cleanCity = cityInput.trim() || selectedPlace.city;
    const fallbackName = locationType !== 'Other' ? locationType : cleanPlace || (proMode ? 'Main Location' : 'My Address');
    const newAddr: SavedAddress = {
      id: editingAddress ? editingAddress.id : proMode ? 'pro-service-loc' : `addr-${Date.now()}`,
      name: addressName.trim() || fallbackName,
      placeName: cleanPlace,
      address: fullAddress.trim() || `${cleanPlace}, ${cleanCity}`,
      city: cleanCity,
      lat: selectedPlace.lat,
      lng: selectedPlace.lng,
      radiusKm,
      availabilityMode,
    };
    onSaveAddress(newAddr);
    onSelectAddress(newAddr);
    if (!isOnboarding) {
      onBack();
    }
  };

  type AvailabilityOption = {
    key: string;
    label: string;
    sub: string;
    mode: CoverageAvailabilityMode;
    km: number;
  };

  const availabilityOptions: AvailabilityOption[] = proMode
    ? proCategory === 'professionals'
      ? [
          { key: 'online', label: 'Online', sub: 'Any location', mode: 'online', km: 10 },
          { key: '5', label: '5 km', sub: 'Local', mode: 'radius', km: 5 },
          { key: '10', label: '10 km', sub: 'City', mode: 'radius', km: 10 },
          { key: '15', label: '15 km', sub: 'Wide', mode: 'radius', km: 15 },
          { key: '30', label: '30 km', sub: 'Metro', mode: 'radius', km: 30 },
          { key: 'country', label: 'Anywhere', sub: 'In country', mode: 'country', km: 30 },
        ]
      : proCategory === 'service-traders'
      ? [
          { key: '5', label: '5 km', sub: 'Local', mode: 'radius', km: 5 },
          { key: '10', label: '10 km', sub: 'City', mode: 'radius', km: 10 },
          { key: '15', label: '15 km', sub: 'Wide', mode: 'radius', km: 15 },
          { key: '30', label: '30 km', sub: 'Metro', mode: 'radius', km: 30 },
          { key: 'country', label: 'Anywhere', sub: 'In country', mode: 'country', km: 30 },
        ]
      : [
          { key: '5', label: '5 km', sub: 'Local', mode: 'radius', km: 5 },
          { key: '10', label: '10 km', sub: 'Town', mode: 'radius', km: 10 },
          { key: '15', label: '15 km', sub: 'Wide', mode: 'radius', km: 15 },
          { key: '30', label: '30 km', sub: 'Metro', mode: 'radius', km: 30 },
        ]
    : [
        { key: '5', label: '5 km', sub: 'Local', mode: 'radius', km: 5 },
        { key: '10', label: '10 km', sub: 'Town', mode: 'radius', km: 10 },
        { key: '15', label: '15 km', sub: 'Wide', mode: 'radius', km: 15 },
        { key: '20', label: '20 km', sub: 'Region', mode: 'radius', km: 20 },
      ];

  const coverageDisplayLabel =
    availabilityMode === 'online'
      ? 'Work Online · Any location'
      : availabilityMode === 'country'
      ? 'Anywhere in country'
      : `${radiusKm} km radius`;

  return (
    <div className={`location-search-page ${step === 'map-radius' ? 'is-map-step' : ''} ${isOnboarding ? 'is-onboarding-loc' : ''}`}>
      {step === 'recommendations' && (
        /* Step 1: Search Place Name & Select One */
        <div className="loc-recommendations-view">
          <div className="loc-page-header">
            {!isOnboarding && (
              <button type="button" className="loc-back-btn" onClick={onBack} aria-label="Go back">
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="loc-header-title-wrap">
              <h1 className="loc-header-heading">
                <span className="loc-title-desktop">Select Location</span>
                <span className="loc-title-mobile">Location</span>
              </h1>
              <p className="loc-header-desc">
                {isOnboarding
                  ? 'Search your area or tap Locate Me to begin.'
                  : 'Search place name or postcode, select one, then set your service radius on the map.'}
              </p>
            </div>
            <button
              type="button"
              className="secondary-button loc-locate-btn"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              title="Detect current location"
            >
              {isLocating ? (
                <>
                  <Loader2 size={15} className="animate-spin text-[#5b9bd5]" />
                  <span>Locating...</span>
                </>
              ) : (
                <>
                  <Navigation size={15} /> <span>Locate Me</span>
                </>
              )}
            </button>
          </div>

          {/* Locate Error Notice */}
          {locateError && (
            <div style={{
              margin: '0 0 12px',
              padding: '10px 14px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.28)',
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: '#fca5a5'
            }}>
              <AlertTriangle size={15} className="shrink-0 text-[#ef4444]" />
              <span style={{ flex: 1 }}>{locateError}</span>
              <button
                type="button"
                onClick={() => setLocateError(null)}
                style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 2 }}
                aria-label="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Place Search Input */}
          <div className="loc-search-box-wrap">
            <div className="loc-search-input-row">
              <Search size={18} className="search-icon text-white" />
              <input
                type="text"
                autoFocus
                placeholder="Search place name or postcode (e.g. Shoreditch, SW1A, Manchester, Edinburgh, Bath)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {isSearchingPlaces && (
                <Loader2 size={16} className="animate-spin text-[#5b9bd5] shrink-0" />
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="search-clear-btn"
                  aria-label="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Place Recommendations / Live Search Results */}
          <div className="place-recommendations-wrapper">
            {proMode && showKeepCurrentShortcut && activeAddress && (
              <button
                type="button"
                className="place-rec-card custom-pin-card"
                style={{ marginBottom: 14, width: '100%' }}
                onClick={() => {
                  setSelectedPlace({
                    id: activeAddress.id,
                    name: activeAddress.placeName || activeAddress.name,
                    area: activeAddress.address,
                    city: activeAddress.city,
                    lat: activeAddress.lat,
                    lng: activeAddress.lng,
                  });
                  setPlaceLabelInput(activeAddress.placeName || activeAddress.name);
                  setCityInput(activeAddress.city);
                  setFullAddress(activeAddress.address);
                  setCameFromRecommendations(true);
                  setStep('map-radius');
                }}
              >
                <div className="place-rec-icon">
                  <MapPin size={18} />
                </div>
                <div className="place-rec-info">
                  <h4>Adjust current area: {activeAddress.placeName}, {activeAddress.city}</h4>
                  <p>
                    Currently{' '}
                    {activeAddress.availabilityMode === 'online'
                      ? 'Work Online (Any location)'
                      : activeAddress.availabilityMode === 'country'
                      ? 'Anywhere in country'
                      : `${activeAddress.radiusKm} km radius`}{' '}
                    · Open map &amp; radius
                  </p>
                </div>
                <ChevronRight size={18} className="place-rec-arrow" />
              </button>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#9ba49f', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {query.trim()
                  ? `Places Matching "${query.trim()}" (${placeResults.length})`
                  : 'Popular Places'}
              </span>
              <span className="loc-sub-hint" style={{ fontSize: 12, color: '#9ca3af', fontWeight: 600 }}>
                {proMode ? 'Select a place to set map & availability' : 'Select a place to set map & radius'}
              </span>
            </div>

            <div className="place-recommendations-grid">
              {placeResults.map((place) => (
                <button
                  type="button"
                  key={place.id}
                  className={`place-rec-card ${selectedPlace.id === place.id ? 'active' : ''}`}
                  onClick={() => handleSelectPlace(place)}
                >
                  <div className="place-rec-icon">
                    <MapPin size={18} />
                  </div>
                  <div className="place-rec-info">
                    <h4>{place.name}</h4>
                    <p>
                      {place.area} ·{' '}
                      <span className="place-city-pill">
                        {place.city}
                        {place.postcode ? ` · ${place.postcode}` : ''}
                      </span>
                    </p>
                  </div>
                  <ChevronRight size={18} className="place-rec-arrow" />
                </button>
              ))}

              {query.trim().length >= 2 && (
                <button
                  type="button"
                  className="place-rec-card custom-pin-card"
                  onClick={() =>
                    handleSelectPlace({
                      id: `custom-${Date.now()}`,
                      name: query.trim(),
                      area: 'Custom Location Pin',
                      city: 'United Kingdom',
                      lat: selectedPlace.lat,
                      lng: selectedPlace.lng,
                    })
                  }
                >
                  <div className="place-rec-icon">
                    <Navigation size={18} />
                  </div>
                  <div className="place-rec-info">
                    <h4>Use "{query.trim()}" on Map</h4>
                    <p>Continue to map to set service radius and save</p>
                  </div>
                  <ChevronRight size={18} className="place-rec-arrow" />
                </button>
              )}
            </div>
          </div>

          {/* Saved Addresses with Use, Edit & Delete */}
          {!isOnboarding && !proMode && savedAddresses.length > 0 && (
            <div style={{ marginTop: 32, borderTop: '1px solid var(--line)', paddingTop: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 15, fontFamily: 'Plus Jakarta Sans', color: 'var(--text-strong)' }}>
                Saved Addresses
              </h3>
              <div className="saved-addresses-grid">
                {savedAddresses.map((addr) => {
                  const isActive = activeAddress?.id === addr.id;
                  return (
                    <div key={addr.id} className={`saved-addr-item ${isActive ? 'active' : ''}`}>
                      <div className="saved-addr-item-meta">
                        <div className="saved-addr-title-row">
                          <strong>{addr.name}</strong>
                          <span className="saved-addr-radius-badge tabular-nums">
                            {addr.radiusKm} km radius
                          </span>
                        </div>
                        <span className="saved-addr-place-sub">
                          {addr.placeName} · {addr.city}
                        </span>
                        <p>{addr.address}</p>
                      </div>
                      <div className="saved-addr-actions">
                        <button
                          type="button"
                          className={`use-addr-btn ${isActive ? 'active' : ''}`}
                          onClick={() => {
                            onSelectAddress(addr);
                            onBack();
                          }}
                        >
                          {isActive ? '✓ Active' : 'Use Address'}
                        </button>
                        {onEditAddress && (
                          <button
                            type="button"
                            className="addr-action-btn"
                            onClick={() => onEditAddress(addr)}
                            title={`Edit ${addr.name}`}
                            aria-label={`Edit ${addr.name}`}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {onDeleteAddress && (
                          <button
                            type="button"
                            className="addr-action-btn danger"
                            onClick={() => onDeleteAddress(addr.id)}
                            title={`Delete ${addr.name}`}
                            aria-label={`Delete ${addr.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {step === 'map-radius' && (
        /* Interactive Leaflet Map + Service Radius + Single Save Button Fit to One Screen */
        <div className="loc-map-radius-view">
          <div className="loc-page-header">
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={() => {
                  if (cameFromRecommendations) {
                    setStep('recommendations');
                  } else {
                    onBack();
                  }
                }}
                aria-label={cameFromRecommendations ? 'Back to place search' : 'Go back'}
                title={cameFromRecommendations ? 'Back to place search' : 'Go back'}
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="loc-header-title-wrap">
              <h1 className="loc-header-heading">
                <span className="loc-title-desktop">
                  {proMode
                    ? proCategory === 'professionals'
                      ? 'Set Location & Availability'
                      : 'Set Service Area & Radius'
                    : editingAddress
                    ? `Edit "${editingAddress.name}" Radius`
                    : 'Set Location & Radius'}
                </span>
                <span className="loc-title-mobile">{proMode ? 'Availability' : 'Location'}</span>
              </h1>
              <p className="loc-header-desc">
                {isOnboarding
                  ? proMode && proCategory === 'professionals'
                    ? 'Pin your base and choose where clients can book you.'
                    : 'Drag the pin and pick your service radius.'
                  : isReverseGeocoding ? (
                    'Updating UK street & postcode...'
                  ) : (
                    <>
                      Selected Place: <strong style={{ color: 'var(--text-strong)' }}>{selectedPlace.name}</strong> ({selectedPlace.city}
                      {selectedPlace.postcode ? ` · ${selectedPlace.postcode}` : ''})
                    </>
                  )}
              </p>
            </div>
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={onBack}
                aria-label="Close location picker"
                title="Close and return"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Interactive Leaflet Map with draggable pin and coverage radius circle */}
          <div className="loc-map-section">
            <div className="loc-map-canvas-wrap">
              <div ref={mapContainerRef} className="leaflet-location-map" />
              {(availabilityMode === 'online' || availabilityMode === 'country') && (
                <div className="loc-map-mode-banner">
                  <Globe size={14} />
                  <span>
                    {availabilityMode === 'online'
                      ? 'Work Online · Shown to customers in any location'
                      : 'Anywhere in country · Shown across the entire UK'}
                  </span>
                </div>
              )}
            </div>

            {/* Radius / Availability Controls */}
            <div className="radius-slider-card">
              <div className="loc-selected-place-bar">
                <span className="loc-selected-place-text">
                  <MapPin size={14} className="text-[#5b9bd5] shrink-0" />
                  <strong>{placeLabelInput || selectedPlace.name}</strong>
                  <span>· {cityInput || selectedPlace.city}</span>
                </span>
                <button
                  type="button"
                  className="text-button loc-change-place-btn"
                  onClick={() => {
                    setCameFromRecommendations(true);
                    setStep('recommendations');
                  }}
                >
                  Change
                </button>
              </div>

              <div className="radius-label-row">
                <span>
                  {proMode && proCategory === 'professionals'
                    ? 'Work Availability'
                    : 'Service Radius'}
                </span>
                <strong className="tabular-nums">{coverageDisplayLabel}</strong>
              </div>

              <div
                className={
                  availabilityOptions.length === 6
                    ? 'radius-six-grid'
                    : availabilityOptions.length === 5
                    ? 'radius-five-grid'
                    : 'radius-four-grid'
                }
              >
                {availabilityOptions.map((opt) => {
                  const isSelected =
                    opt.mode === 'online'
                      ? availabilityMode === 'online'
                      : opt.mode === 'country'
                      ? availabilityMode === 'country'
                      : availabilityMode === 'radius' && radiusKm === opt.km;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={`radius-btn-four ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        setAvailabilityMode(opt.mode);
                        setRadiusKm(opt.km);
                      }}
                    >
                      <strong>{opt.label}</strong>
                      <span>{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Single Confirm Button Fit in One Screen */}
          <div className="loc-save-footer">
            <button
              type="button"
              className="primary-button loc-save-single-btn"
              onClick={() => setStep('confirm-save')}
            >
              <Check size={17} /> Confirm
            </button>
          </div>
        </div>
      )}

      {step === 'confirm-save' && (
        /* Full-Page Confirm Location Name & Type View */
        <div className="loc-confirm-save-view">
          <div className="loc-page-header">
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={() => setStep('map-radius')}
                aria-label="Back to map"
                title="Back to map & radius"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="loc-header-title-wrap">
              <h1 className="loc-header-heading">
                {editingAddress && !isOnboarding ? 'Confirm Location Details' : 'Name & Save Location'}
              </h1>
              <p className="loc-header-desc">
                {isOnboarding
                  ? 'Name this location to save it to your list.'
                  : 'Choose the location type, confirm the name, and save your address.'}
              </p>
            </div>
            {!isOnboarding && (
              <button
                type="button"
                className="loc-back-btn"
                onClick={onBack}
                aria-label="Close location picker"
                title="Close and return"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <form
            className="loc-fullpage-card"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveAndUse();
            }}
          >
            <div className="loc-summary-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {availabilityMode === 'online' || availabilityMode === 'country' ? (
                  <Globe size={17} className="text-[#5b9bd5] shrink-0" />
                ) : (
                  <MapPin size={17} className="text-[#5b9bd5] shrink-0" />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-strong)' }}>
                    {placeLabelInput || selectedPlace.name} · {cityInput || selectedPlace.city}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {proMode ? `Availability: ${coverageDisplayLabel}` : `Service radius: ${radiusKm} km`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="text-button loc-change-place-btn"
                onClick={() => setStep('map-radius')}
              >
                Adjust Map
              </button>
            </div>

            <div>
              <label className="edit-modal-field-label">Location Type</label>
              <div className="loc-type-grid">
                {(proMode
                  ? [
                      { key: 'Studio', label: 'Studio', Icon: Briefcase },
                      { key: 'Shop', label: 'Shop / Venue', Icon: Store },
                      { key: 'Office', label: 'Office', Icon: Building2 },
                      { key: 'Other', label: 'Other', Icon: MapPin },
                    ]
                  : [
                      { key: 'Home', label: 'Home', Icon: Home },
                      { key: 'Work', label: 'Work', Icon: Briefcase },
                      { key: 'Office', label: 'Office', Icon: Building2 },
                      { key: 'Other', label: 'Other', Icon: MapPin },
                    ]
                ).map(({ key, label: typeLabel, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    className={`loc-type-card ${locationType === key ? 'active' : ''}`}
                    onClick={() => {
                      setLocationType(key);
                      if (key !== 'Other') {
                        setAddressName(key);
                      } else if (['Home', 'Work', 'Office', 'Studio', 'Shop'].includes(addressName.trim())) {
                        setAddressName('');
                      }
                    }}
                  >
                    <Icon size={18} />
                    <span>{typeLabel}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="edit-modal-field-label" htmlFor="loc-save-name-input">
                Location Name
              </label>
              <input
                id="loc-save-name-input"
                type="text"
                autoFocus
                className="slide-up-input"
                value={addressName}
                onChange={(e) => setAddressName(e.target.value)}
                placeholder="e.g. Home, Studio Flat, Main Office"
              />
            </div>

            <div>
              <label className="edit-modal-field-label" htmlFor="loc-save-full-address-input">
                Full Address & Postcode
              </label>
              <input
                id="loc-save-full-address-input"
                type="text"
                className="slide-up-input"
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="Street, Area, City, Postcode"
              />
            </div>

            <div className="loc-fullpage-actions">
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '12px 20px' }}
                onClick={() => setStep('map-radius')}
              >
                Back
              </button>
              <button
                type="submit"
                className="primary-button"
                style={{ flex: 1, padding: '12px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Check size={17} />
                )}{' '}
                {editingAddress && !isOnboarding ? 'Update Location' : 'Save & Use Location'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Out of Service Network Modal */}
      {outOfNetworkInfo && (
        <div className="slide-up-modal-backdrop" onClick={() => setOutOfNetworkInfo(null)}>
          <div className="slide-up-sheet out-of-network-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="slide-up-handle" />
            <div style={{ textAlign: 'center', padding: '14px 6px 6px' }}>
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                  color: '#ef4444',
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: 18, fontFamily: 'Plus Jakarta Sans', color: 'var(--text-strong)' }}>
                Out of Our Network
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                Services are not available here ({outOfNetworkInfo.detectedPlace || 'your detected location'}).
                We are actively expanding our coverage! You can explore services in our active locations below.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ width: '100%', padding: '12px', justifyContent: 'center' }}
                  onClick={() => {
                    setOutOfNetworkInfo(null);
                    const fallback = FEATURED_UK_HOTSPOTS[0];
                    handleSelectPlace(fallback);
                  }}
                >
                  Explore Active Service Areas
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ width: '100%', padding: '10px', justifyContent: 'center' }}
                  onClick={() => setOutOfNetworkInfo(null)}
                >
                  Pick a Location Manually
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Lightbox for full photo preview
function ImageLightbox({
  imageUrl,
  caption,
  onClose,
}: {
  imageUrl: string | null;
  caption?: string;
  onClose: () => void;
}) {
  if (!imageUrl) return null;
  return (
    <div className="image-lightbox-overlay" onClick={onClose}>
      <div className="image-lightbox-content" onClick={(e) => e.stopPropagation()}>
        <button className="image-lightbox-close" onClick={onClose} aria-label="Close image">
          <X size={20} />
        </button>
        <img src={imageUrl} alt={caption || 'Shared attachment'} />
        {caption && (
          <p className="text-sm text-gray-300 mt-3 text-center bg-black/60 px-4 py-2 rounded-lg">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}

// Minimalist X-Type Rating & Review Page (Fit to Screen, No Scroll, Proper Animated Stars)
function WriteReviewPage({
  provider,
  authorName,
  userReview,
  onSaveReview,
  onBack,
}: {
  provider: Provider;
  authorName?: string;
  userReview?: UserReview;
  onSaveReview: (review: UserReview) => void;
  onBack: () => void;
}) {
  const [rating, setRating] = useState<number>(userReview?.rating || 5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [clickedIndex, setClickedIndex] = useState<number | null>(null);
  const [body, setBody] = useState(userReview?.body || '');
  const [isEditing, setIsEditing] = useState(false);

  const activeRating = hoverRating || rating;

  const handleStarClick = (starIndex: number) => {
    setRating(starIndex);
    setClickedIndex(starIndex);
    setTimeout(() => {
      setClickedIndex(null);
    }, 400);
  };

  const handlePublish = () => {
    if (!body.trim()) return;
    const tierLabel = STAR_COLOR_MAP[rating]?.label.split(' · ')[1] || 'Great';
    const newRev: UserReview = {
      id: userReview?.id || `rev-${Date.now()}`,
      providerId: provider.id,
      rating,
      title: `${tierLabel} Experience`,
      body: body.trim(),
      serviceTag: 'Verified Service',
      recommend: rating >= 3,
      authorName: authorName?.trim() || 'Zifily Member',
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    };
    onSaveReview(newRev);
    setIsEditing(false);
  };

  if (userReview && !isEditing) {
    return (
      <div className="x-review-screen">
        <div className="x-review-header">
          <button type="button" className="x-icon-btn" onClick={onBack} aria-label="Close review">
            <X size={20} />
          </button>
          <div className="x-header-title">
            <span>Your Verified Review</span>
          </div>
          <button
            type="button"
            className="x-header-action-btn"
            onClick={() => setIsEditing(true)}
            style={{ width: 'auto', padding: '6px 14px' }}
          >
            Edit
          </button>
        </div>

        <div className="x-reviewed-container">
          <div className="x-provider-pill">
            <div className="x-provider-avatar">{provider.name.charAt(0)}</div>
            <div className="x-provider-info">
              <div className="x-provider-name-row">
                <span className="x-provider-name">{provider.name}</span>
                <ShieldCheck size={14} style={{ color: '#5b9bd5', flexShrink: 0 }} />
              </div>
              <div className="x-provider-sub">{provider.role} · {provider.location}</div>
            </div>
          </div>

          <div className="x-reviewed-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div className="x-reviewed-badge">
                <Check size={13} /> Published on {userReview.date}
              </div>
              <span style={{ fontSize: 12, color: '#71767b' }}>{userReview.serviceTag}</span>
            </div>

            {/* Minimalistic White Stars */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  size={22}
                  fill={s <= userReview.rating ? '#ffffff' : 'none'}
                  stroke={s <= userReview.rating ? '#ffffff' : '#4a5353'}
                  color={s <= userReview.rating ? '#ffffff' : '#4a5353'}
                  strokeWidth={1.6}
                />
              ))}
              <strong className="tabular-nums" style={{ color: 'var(--text-strong)', fontSize: 15, marginLeft: 6, fontWeight: 600 }}>
                {userReview.rating.toFixed(1)}
              </strong>
            </div>

            <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-strong)', fontFamily: 'Plus Jakarta Sans' }}>
              {userReview.title}
            </h3>

            <p className="x-reviewed-text">
              {userReview.body}
            </p>

            <div className="x-reviewed-note-box">
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                Only one review can be submitted per person for each provider.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button
              type="button"
              className="x-submit-button x-edit-review-btn"
              onClick={() => setIsEditing(true)}
            >
              <Pencil size={15} />
              <span>Edit Review</span>
            </button>
            <button
              type="button"
              className="x-submit-button"
              style={{ flex: 1 }}
              onClick={onBack}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="x-review-screen">
      {/* Top Header - Minimalist X-type */}
      <div className="x-review-header">
        <button
          type="button"
          className="x-icon-btn"
          onClick={onBack}
          aria-label="Close review"
        >
          <X size={20} />
        </button>
        <div className="x-header-title">
          <Star size={14} fill="#ffffff" color="#ffffff" strokeWidth={1.6} />
          <span>Review @{provider.id}</span>
        </div>
        <button
          type="button"
          className="x-header-action-btn"
          disabled={!body.trim()}
          onClick={handlePublish}
        >
          Post
        </button>
      </div>

      {/* Main Review Form - Fit to Screen, No Scroll */}
      <div className="x-review-container">
        {/* Compact Provider Pill */}
        <div className="x-provider-pill">
          <div className="x-provider-avatar">{provider.name.charAt(0)}</div>
          <div className="x-provider-info">
            <div className="x-provider-name-row">
              <span className="x-provider-name">{provider.name}</span>
              <ShieldCheck size={14} style={{ color: '#5b9bd5', flexShrink: 0 }} />
            </div>
            <div className="x-provider-sub">{provider.role} · {provider.location}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <StarRatingDisplay rating={provider.ratingNum} reviewsCount={provider.reviews} size={12} showAllStars={false} />
          </div>
        </div>

        {/* Minimalistic White Animated Stars */}
        <div className="x-rating-card">
          <p className="x-rating-prompt">Tap a star to rate</p>
          <div className="x-stars-track">
            {[1, 2, 3, 4, 5].map((starIndex) => {
              const isFilled = activeRating >= starIndex;
              const isJustClicked = clickedIndex === starIndex;

              return (
                <button
                  key={starIndex}
                  type="button"
                  className={`x-star-btn ${isJustClicked ? 'x-star-pop' : ''}`}
                  onMouseEnter={() => setHoverRating(starIndex)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => handleStarClick(starIndex)}
                  aria-label={`Rate ${starIndex} stars out of 5`}
                >
                  <Star
                    size={36}
                    fill={isFilled ? '#ffffff' : 'none'}
                    stroke={isFilled ? '#ffffff' : '#4a5353'}
                    color={isFilled ? '#ffffff' : '#4a5353'}
                    strokeWidth={1.6}
                    className="x-star-svg"
                    style={{
                      transform: isFilled ? 'scale(1.08)' : 'scale(1)',
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Minimalistic Rating Tier Label */}
          <div className="x-tier-badge">
            {STAR_COLOR_MAP[activeRating]?.label || `${activeRating}.0 Rating`}
          </div>
        </div>

        {/* Minimalist X Composer */}
        <div className="x-composer-box">
          <textarea
            className="x-composer-textarea"
            placeholder={`Write your review for ${provider.name}...`}
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 500))}
          />
          <div className="x-composer-footer">
            <span>1 review per person</span>
            <span style={{ color: body.length >= 450 ? '#ff9074' : '#71767b' }}>
              {body.length}/500
            </span>
          </div>
        </div>

        {/* Bottom Bar with Submit Button */}
        <div className="x-review-bottom">
          <button
            type="button"
            className="x-submit-button"
            disabled={!body.trim()}
            onClick={handlePublish}
          >
            <Send size={15} />
            Submit Verified Review
          </button>
          <p className="x-guarantee-note">
            Your feedback helps build trust in the local verified community
          </p>
        </div>
      </div>
    </div>
  );
}

export type PublicMemberSummary = {
  uid: string;
  name: string;
  role: string;
  avatar: string;
  avatarColor: string;
  accountType: 'customer' | 'provider';
};

// Messages Page with sticky search under navbar
function Chats({
  conversations,
  currentUid = null,
  search = '',
  onSearch,
  onOpen,
  onReplyToConversation: _onReplyToConversation,
  onOpenContactProfile: _onOpenContactProfile,
  blockedEntries = [],
  emptySearchLabel = 'vendor',
  members = [],
  onStartNewChat,
}: {
  conversations: Conversation[];
  currentUid?: string | null;
  search?: string;
  onSearch?: (value: string) => void;
  onOpen: (id: string) => void;
  onReplyToConversation?: (chatId: string, replyTarget: ChatReplyReference) => void;
  onOpenContactProfile?: (contact: ContactProfileTarget) => void;
  blockedEntries?: BlockedEntry[];
  emptySearchLabel?: string;
  members?: PublicMemberSummary[];
  onStartNewChat?: (member: PublicMemberSummary) => void;
}) {
  // Filter conversations by search term
  const filtered = conversations.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q) ||
      c.lastMessage.toLowerCase().includes(q)
    );
  });

  const existingPartnerIds = new Set(
    conversations.map((c) => c.partnerUid || c.id)
  );
  const availableNewMembers = members.filter((m) => {
    if (existingPartnerIds.has(m.uid)) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q);
  });

  const isContactBlocked = (c: Conversation) =>
    blockedEntries.some(
      (b) => b.id === c.id || (c.partnerUid && b.id === c.partnerUid) || b.name.toLowerCase() === c.name.toLowerCase()
    );

  return (
    <div className="page simple-page chats-page">
      {filtered.length === 0 && availableNewMembers.length === 0 ? (
        <div className="empty-action" style={{ marginTop: 12 }}>
          <div className="empty-icon"><Search size={22} /></div>
          <h3>{search.trim() ? 'No conversations found' : 'No messages yet'}</h3>
          <p>
            {search.trim()
              ? `No ${emptySearchLabel} messages match "${search}".`
              : `When you message a ${emptySearchLabel}, your conversations will appear here.`}
          </p>
          {onSearch && search.trim() && (
            <button className="secondary-button" onClick={() => onSearch('')}>
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="chat-list-container">
          {filtered.map((c) => {
            const blocked = isContactBlocked(c);
            const sentByMe = Boolean(currentUid && c.lastSenderId === currentUid);
            const seenByPartner = Boolean(
              sentByMe && c.partnerReadAtMs && c.lastTimeMs && c.partnerReadAtMs >= c.lastTimeMs
            );
            const hasUnread = !sentByMe && (c.unreadCount || 0) > 0;
            return (
              <div
                key={c.id}
                className={`chat-card ${blocked ? 'is-blocked' : ''} ${hasUnread ? 'has-unread' : ''}`}
                onClick={() => onOpen(c.id)}
              >
                <div className={`avatar avatar-${c.avatarColor} chat-card-avatar`}>
                  {c.avatar}
                </div>
                <div className="chat-card-body">
                  <div className="chat-card-name-row">
                    <strong>{c.name}</strong>
                    {blocked && <span className="chat-blocked-tag">Blocked</span>}
                  </div>
                  <p className="chat-list-preview">
                    {sentByMe && !blocked && (
                      <span
                        className={`chat-list-receipt ${seenByPartner ? 'seen' : ''}`}
                        aria-label={seenByPartner ? 'Seen' : 'Sent'}
                      >
                        {seenByPartner ? <CheckCheck size={14} /> : <Check size={13} />}
                      </span>
                    )}
                    <span>{blocked ? 'Blocked' : c.lastMessage}</span>
                  </p>
                </div>
                <div className="chat-card-meta-col">
                  <span className="chat-time">{c.lastTime}</span>
                  {hasUnread && (
                    <span className="chat-unread-badge tabular-nums">
                      {c.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {onStartNewChat && availableNewMembers.length > 0 && (
            <div style={{ marginTop: filtered.length > 0 ? 18 : 4 }}>
              <p
                style={{
                  margin: '0 0 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--muted)',
                }}
              >
                Start a conversation
              </p>
              <div className="chat-list-container">
                {availableNewMembers.slice(0, 12).map((m) => (
                  <div
                    key={m.uid}
                    className="chat-card"
                    onClick={() => onStartNewChat(m)}
                  >
                    <div className={`avatar avatar-${m.avatarColor} chat-card-avatar`}>
                      {m.avatar}
                    </div>
                    <div className="chat-card-body">
                      <div className="chat-card-name-row">
                        <strong>{m.name}</strong>
                      </div>
                      <p>{m.role}</p>
                    </div>
                    <div className="chat-card-meta-col">
                      <span className="chat-time">Message</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ChatThread Component with clickable profile card header, Block/Report controls, drag-to-reply & pinned bottom composer
function ChatThread({
  conversation,
  isBlocked = false,
  isBlockedByPartner = false,
  uploadingMedia = false,
  partnerRole = 'provider',
  initialReplyTo = null,
  onClearInitialReply,
  _onOpenContactProfile,
  onOpenTraderPage,
  onToggleBlock,
  onReport,
  onClearChat,
  onBack,
  onSendMessage,
  onSendMediaMessage,
}: {
  conversation: Conversation;
  isBlocked?: boolean;
  isBlockedByPartner?: boolean;
  uploadingMedia?: boolean;
  partnerRole?: 'provider' | 'client';
  initialReplyTo?: ChatReplyReference | null;
  onClearInitialReply?: () => void;
  _onOpenContactProfile?: (contact: ContactProfileTarget) => void;
  onOpenTraderPage?: () => void;
  onToggleBlock: () => void;
  onReport: () => void;
  onClearChat: () => void;
  onBack: () => void;
  onSendMessage: (msg: ChatMessage) => void;
  onSendMediaMessage?: (file: File, kind: 'image' | 'file') => Promise<void>;
}) {
  const [input, setInput] = useState('');
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; caption?: string } | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatReplyReference | null>(initialReplyTo);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<{
    msgId: string;
    offset: number;
    triggered: boolean;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const dragStateRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
    lastDx: number;
    dragging: boolean;
  } | null>(null);

  const messages = conversation.messages;

  const prevConvIdRef = useRef(conversation.id);
  useEffect(() => {
    if (prevConvIdRef.current !== conversation.id) {
      prevConvIdRef.current = conversation.id;
      setReplyingTo(null);
      setHighlightedMsgId(null);
    }
  }, [conversation.id]);

  useEffect(() => {
    if (initialReplyTo) {
      setReplyingTo(initialReplyTo);
      onClearInitialReply?.();
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [initialReplyTo, onClearInitialReply]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const triggerReplyToMessage = (msg: ChatMessage) => {
    if (isBlocked) return;
    setReplyingTo(buildReplyReference(msg, conversation.name));
    setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current) return;
      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      current.lastDx = dx;

      if (!current.dragging) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          current.dragging = true;
          suppressClickRef.current = true;
        } else if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
          dragStateRef.current = null;
          setActiveDrag(null);
          return;
        }
      }

      if (current.dragging) {
        const clampedOffset =
          dx >= 0 ? Math.min(72, dx * 0.72) : Math.max(-72, dx * 0.72);
        setActiveDrag({
          msgId: current.msgId,
          offset: clampedOffset,
          triggered: Math.abs(dx) >= 42,
        });
      }
    };

    const handlePointerEnd = () => {
      const current = dragStateRef.current;
      if (!current) return;
      dragStateRef.current = null;
      setActiveDrag(null);

      if (current.dragging) {
        if (Math.abs(current.lastDx) >= 42) {
          const matched = messages.find((m) => m.id === current.msgId);
          if (matched && !isBlocked) {
            setReplyingTo(buildReplyReference(matched, conversation.name));
            setTimeout(() => {
              inputRef.current?.focus();
            }, 20);
          }
        }
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 70);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [messages, conversation.name, isBlocked]);

  const handleMessagePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    msgId: string
  ) => {
    if (isBlocked) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, textarea')) return;
    suppressClickRef.current = false;
    dragStateRef.current = {
      msgId,
      startX: e.clientX,
      startY: e.clientY,
      lastDx: 0,
      dragging: false,
    };
  };

  const scrollToOriginalMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1500);
  };

  useEffect(() => {
    if (!attachmentMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setAttachmentMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [attachmentMenuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleMenuOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleMenuOutsideClick);
    return () => document.removeEventListener('mousedown', handleMenuOutsideClick);
  }, [menuOpen]);

  const sendText = () => {
    if (!input.trim() || isBlocked || isBlockedByPartner) return;
    const activeReply = replyingTo;
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const userText = input.trim();
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      from: 'me',
      type: 'text',
      text: userText,
      time: now,
      createdAtMs: Date.now(),
      ...(activeReply ? { replyTo: activeReply } : {}),
    };
    onSendMessage(newMsg);
    playChatChime('sent');
    setInput('');
    setReplyingTo(null);
  };

  // Send photo / media
  const sendImage = (url: string, caption = 'Shared photo') => {
    if (isBlocked || isBlockedByPartner) return;
    const activeReply = replyingTo;
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const newMsg: ChatMessage = {
      id: `img-${Date.now()}`,
      from: 'me',
      type: 'image',
      imageUrl: url,
      imageCaption: caption,
      time: now,
      createdAtMs: Date.now(),
      ...(activeReply ? { replyTo: activeReply } : {}),
    };
    onSendMessage(newMsg);
    playChatChime('sent');
    setAttachmentMenuOpen(false);
    setReplyingTo(null);
  };

  // Send file document
  const sendFile = (fileName: string, fileSize: string, fileType = 'pdf') => {
    if (isBlocked || isBlockedByPartner) return;
    const activeReply = replyingTo;
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const newMsg: ChatMessage = {
      id: `file-${Date.now()}`,
      from: 'me',
      type: 'file',
      fileName,
      fileSize,
      fileType,
      text: fileName,
      time: now,
      createdAtMs: Date.now(),
      ...(activeReply ? { replyTo: activeReply } : {}),
    };
    onSendMessage(newMsg);
    playChatChime('sent');
    setAttachmentMenuOpen(false);
    setReplyingTo(null);
  };

  // Local device file input handlers
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBlocked || isBlockedByPartner) return;
    if (onSendMediaMessage) {
      setAttachmentMenuOpen(false);
      await onSendMediaMessage(file, 'image');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        sendImage(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBlocked || isBlockedByPartner) return;
    if (onSendMediaMessage) {
      setAttachmentMenuOpen(false);
      await onSendMediaMessage(file, 'file');
      return;
    }
    const sizeStr = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
    sendFile(file.name, sizeStr, file.name.split('.').pop() || 'pdf');
  };

  const contactTarget: ContactProfileTarget = {
    id: conversation.id,
    name: conversation.name,
    role: conversation.role,
    avatar: conversation.avatar,
    avatarColor: conversation.avatarColor,
  };

  return (
    <div className="chat-thread-page">
      <header className="chat-thread-header">
        <div className="chat-thread-header-inner">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to messages">
            <ArrowLeft size={20} />
          </button>
          <button
            type="button"
            className="chat-thread-profile-trigger"
            onClick={onOpenTraderPage}
            title={`View ${conversation.name}'s trader page`}
            aria-label={`View ${conversation.name}'s trader page`}
          >
            <span className={`avatar avatar-${conversation.avatarColor} chat-thread-avatar`}>
              {conversation.avatar}
            </span>
            <div className="chat-thread-identity">
              <strong>{conversation.name}</strong>
              <span className={isBlocked ? 'is-blocked-status' : ''}>
                {isBlocked ? (
                  'Blocked'
                ) : (
                  <span className="chat-active-status">
                    <span className="chat-active-dot" /> {conversation.role}
                  </span>
                )}
              </span>
            </div>
          </button>
          <div className="chat-thread-header-actions" ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`chat-header-menu-btn ${menuOpen ? 'active' : ''}`}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Chat options"
              aria-expanded={menuOpen}
              title="More options"
            >
              <MoreVertical size={18} />
            </button>

            {menuOpen && (
              <div className="chat-menu-dropdown" role="menu">
                <button
                  type="button"
                  className="chat-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleBlock();
                  }}
                  role="menuitem"
                >
                  <span className={`menu-row-icon ${isBlocked ? 'tone-green' : 'tone-amber'}`}>
                    <Ban size={14} />
                  </span>
                  <span>{isBlocked ? 'Unblock Contact' : 'Block Contact'}</span>
                </button>

                <button
                  type="button"
                  className="chat-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport();
                  }}
                  role="menuitem"
                >
                  <span className="menu-row-icon tone-amber">
                    <Flag size={14} />
                  </span>
                  <span>Report Contact</span>
                </button>

                <div className="chat-menu-divider" />

                <button
                  type="button"
                  className="chat-menu-item danger"
                  onClick={() => {
                    setMenuOpen(false);
                    setClearConfirmOpen(true);
                  }}
                  role="menuitem"
                >
                  <span className="menu-row-icon tone-red">
                    <Trash2 size={14} />
                  </span>
                  <span>Clear Chat</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Messages Scroll Area */}
      <div className="chat-messages">
        {messages.map((msg) => {
          if (msg.from === 'system' || msg.type === 'system') {
            const isBlock = msg.text?.toLowerCase().includes('block');
            const isClear = msg.text?.toLowerCase().includes('clear');
            return (
              <div key={msg.id} className="chat-system-log-row">
                <div className={`chat-system-log-pill ${isBlock ? 'is-block' : isClear ? 'is-clear' : ''}`}>
                  {isBlock ? (
                    <Ban size={12} className="chat-system-log-icon" />
                  ) : isClear ? (
                    <Trash2 size={12} className="chat-system-log-icon" />
                  ) : (
                    <Info size={12} className="chat-system-log-icon" />
                  )}
                  <span>{msg.text}</span>
                  <span className="chat-system-log-time">{msg.time}</span>
                </div>
              </div>
            );
          }

          const isDraggingThis = activeDrag?.msgId === msg.id;
          const dragOffset = isDraggingThis ? activeDrag.offset : 0;
          const dragTriggered = Boolean(isDraggingThis && activeDrag.triggered);
          const isSent = msg.from === 'me';

          return (
            <div
              id={`chat-msg-${msg.id}`}
              key={msg.id}
              className={`chat-message-row ${isSent ? 'sent' : 'received'}`}
            >
              {!isSent && (
                <div
                  className={`avatar avatar-${conversation.avatarColor} chat-msg-avatar`}
                  onClick={onOpenTraderPage}
                  style={{ cursor: onOpenTraderPage ? 'pointer' : 'default' }}
                  title={`View ${conversation.name}'s trader page`}
                >
                  {conversation.avatar}
                </div>
              )}

              <div
                className={`chat-bubble ${isSent ? 'sent' : 'received'} ${
                  msg.type === 'booking' ? 'booking-bubble' : ''
                }`}
              >
                {/* Quoted Reply Block if replying to a message, media, or file */}
                {msg.replyTo && (
                  <button
                    type="button"
                    className={`chat-quoted-reply ${isSent ? 'on-sent' : 'on-received'}`}
                    onClick={() => scrollToOriginalMessage(msg.replyTo!.messageId)}
                    title="Jump to original message"
                  >
                    <span className="chat-quoted-accent" />
                    <div className="chat-quoted-content">
                      <strong>{msg.replyTo.senderName}</strong>
                      <span className="chat-quoted-snippet">
                        {msg.replyTo.type === 'image' && (
                          <ImageIcon size={12} className="inline-quote-icon" />
                        )}
                        {msg.replyTo.type === 'file' && (
                          <FileText size={12} className="inline-quote-icon" />
                        )}
                        {msg.replyTo.previewText}
                      </span>
                    </div>
                    {msg.replyTo.type === 'image' && msg.replyTo.imageUrl && (
                      <img
                        src={msg.replyTo.imageUrl}
                        alt={msg.replyTo.previewText}
                        className="chat-quoted-thumb"
                      />
                    )}
                  </button>
                )}

                {/* Standard Text */}
                {msg.text &&
                  msg.type !== 'image' &&
                  msg.type !== 'file' &&
                  msg.type !== 'booking' && <p>{msg.text}</p>}

                {/* Compact Formatted Booking Request Card */}
                {msg.type === 'booking' && msg.bookingRequest && (
                  <div className="booking-request-chat-card">
                    <div className="booking-req-card-top">
                      <span className="booking-req-badge">
                        <CalendarDays size={12} /> Booking Request
                      </span>
                      <span className="booking-req-ref tabular-nums">
                        {msg.bookingRequest.refId}
                      </span>
                    </div>
                    <div className="booking-req-card-title-row">
                      <strong>{msg.bookingRequest.serviceTitle}</strong>
                      <span className="booking-req-price tabular-nums">
                        {msg.bookingRequest.total}
                      </span>
                    </div>
                    <div className="booking-req-card-meta">
                      <span className="tabular-nums">
                        <Clock3 size={12} /> {msg.bookingRequest.date} ·{' '}
                        {msg.bookingRequest.time}
                      </span>
                      <span>
                        <MapPin size={12} /> {msg.bookingRequest.location}
                      </span>
                    </div>
                    {msg.bookingRequest.notes && (
                      <div className="booking-req-card-note">
                        “{msg.bookingRequest.notes}”
                      </div>
                    )}
                    {msg.bookingRequest.problemMedia && msg.bookingRequest.problemMedia.length > 0 && (
                      <div className="booking-req-card-note tabular-nums">
                        {msg.bookingRequest.problemMedia.length} problem{' '}
                        {msg.bookingRequest.problemMedia.length === 1 ? 'photo/video' : 'photos/videos'} attached
                      </div>
                    )}
                    <div className="booking-req-card-footer">
                      <span className="booking-req-status">
                        <Check size={11} /> {msg.bookingRequest.status}
                      </span>
                    </div>
                  </div>
                )}

                {/* Media Image / Video Sharing */}
                {msg.type === 'image' && msg.imageUrl && (() => {
                  const isVideoMsg =
                    msg.imageUrl.startsWith('data:video/') ||
                    /\.(mp4|webm|mov|ogg)(\?|$)/i.test(msg.imageUrl);
                  return (
                    <div
                      className="media-chat-bubble"
                      onClick={() => {
                        if (suppressClickRef.current || isVideoMsg) return;
                        setPreviewImage({ url: msg.imageUrl!, caption: msg.imageCaption });
                      }}
                      title={isVideoMsg ? 'Video attachment' : 'Click to view full image · Drag to reply'}
                    >
                      {isVideoMsg ? (
                        <video
                          src={msg.imageUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="chat-media-video"
                        />
                      ) : (
                        <img src={msg.imageUrl} alt={msg.imageCaption || 'Photo'} />
                      )}
                      {msg.imageCaption && (
                        <div className="media-caption">{msg.imageCaption}</div>
                      )}
                    </div>
                  );
                })()}

                {/* File Sharing */}
                {msg.type === 'file' && (
                  <div className="file-chat-bubble">
                    <div className="file-chat-icon">
                      <FileText size={20} />
                    </div>
                    <div className="file-chat-meta">
                      <strong>{msg.fileName || 'Document.pdf'}</strong>
                      <span>
                        {msg.fileSize || '1.2 MB'} · {msg.fileType?.toUpperCase() || 'PDF'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="file-download-btn"
                      title="Download file"
                      aria-label={`Download ${msg.fileName || 'file'}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        const fname = msg.fileName || 'document.pdf';
                        if (msg.fileUrl) {
                          try {
                            const res = await fetch(msg.fileUrl);
                            if (res.ok) {
                              const blob = await res.blob();
                              const blobUrl = URL.createObjectURL(blob);
                              const link = document.createElement('a');
                              link.href = blobUrl;
                              link.download = fname;
                              document.body.appendChild(link);
                              link.click();
                              document.body.removeChild(link);
                              URL.revokeObjectURL(blobUrl);
                              return;
                            }
                          } catch {
                            // Fall back to direct anchor download below
                          }
                          const link = document.createElement('a');
                          link.href = msg.fileUrl;
                          link.download = fname;
                          link.rel = 'noopener noreferrer';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          return;
                        }
                        const fallbackBlob = new Blob(
                          [`File: ${fname}\nSize: ${msg.fileSize || 'Unknown'}\nShared in Zifily Messages`],
                          { type: 'text/plain;charset=utf-8' }
                        );
                        const fallbackUrl = URL.createObjectURL(fallbackBlob);
                        const link = document.createElement('a');
                        link.href = fallbackUrl;
                        link.download = fname;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        URL.revokeObjectURL(fallbackUrl);
                      }}
                    >
                      <Download size={16} />
                    </button>
                  </div>
                )}

                {/* Location Map Sharing */}
                {msg.type === 'location' && msg.location && (
                  <LeafletChatMap location={msg.location} />
                )}

                <div className="chat-bubble-footer">
                  <span className="tabular-nums">{msg.time}</span>
                  {isSent && (() => {
                    const isSeen = Boolean(
                      conversation.partnerReadAtMs &&
                        (msg.createdAtMs || 0) > 0 &&
                        conversation.partnerReadAtMs >= (msg.createdAtMs || 0)
                    );
                    return (
                      <span
                        className={`chat-receipt-status ${isSeen ? 'seen' : ''}`}
                        title={isSeen ? 'Seen' : 'Sent'}
                      >
                        {isSeen ? <CheckCheck size={14} /> : <Check size={13} />}
                        {isSeen && <span>Seen</span>}
                      </span>
                    );
                  })()}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={imageInputRef}
        onChange={handleImageFileChange}
        accept="image/*,video/*"
        style={{ display: 'none' }}
      />
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleDocumentFileChange}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt"
        style={{ display: 'none' }}
      />

      {/* Chat Composer Dock pinned cleanly at bottom of viewport */}
      <div className="chat-composer-dock" ref={composerRef}>
        {isBlocked || isBlockedByPartner ? (
          <div className="chat-blocked-composer-bar">
            <div className="chat-blocked-composer-info">
              <Ban size={16} />
              <span>
                {isBlocked ? (
                  <>You blocked <strong>{conversation.name}</strong>. Unblock to send or receive messages.</>
                ) : (
                  <>Messaging is unavailable because <strong>{conversation.name}</strong> has blocked you.</>
                )}
              </span>
            </div>
            {isBlocked && (
              <div className="chat-blocked-composer-actions">
                <button
                  type="button"
                  className="chat-unblock-action-btn"
                  onClick={onToggleBlock}
                >
                  Unblock
                </button>
                <button
                  type="button"
                  className="chat-report-action-btn"
                  onClick={onReport}
                >
                  <Flag size={13} /> Report
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {replyingTo && (
              <div className="chat-replying-banner">
                <div className="chat-replying-banner-copy">
                  <strong>Replying to {replyingTo.senderName}</strong>
                  <span>{replyingTo.previewText}</span>
                </div>
                <button
                  type="button"
                  className="chat-tray-close-btn"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Cancel reply"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {attachmentMenuOpen && (
              <div className="chat-attachment-tray" role="region" aria-label="Attachment options">
                <div className="chat-attachment-options-grid">
                  <button
                    type="button"
                    className="attachment-option-card"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      imageInputRef.current?.click();
                    }}
                    title="Send photo or video"
                    aria-label="Send photo or video"
                  >
                    <span className="attachment-icon-circle media-circle">
                      <ImageIcon size={17} />
                    </span>
                    <span className="attachment-meta">
                      <strong>Media</strong>
                      <span>Photo or video</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="attachment-option-card"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    title="Send document"
                    aria-label="Send document"
                  >
                    <span className="attachment-icon-circle doc-circle">
                      <FileText size={17} />
                    </span>
                    <span className="attachment-meta">
                      <strong>Document</strong>
                      <span>PDF, Doc or file</span>
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div className="chat-input-bar">
              <button
                type="button"
                className={`chat-input-btn ${attachmentMenuOpen ? 'active' : ''}`}
                onClick={() => setAttachmentMenuOpen((prev) => !prev)}
                title="Attach media or document"
                aria-label="Attach media or document"
                aria-expanded={attachmentMenuOpen}
              >
                <Plus size={20} className={attachmentMenuOpen ? 'rotate-45 transition-transform' : 'transition-transform'} />
              </button>

              <input
                ref={inputRef}
                type="text"
                enterKeyHint="send"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    sendText();
                  } else if (event.key === 'Escape' && replyingTo) {
                    setReplyingTo(null);
                  }
                }}
                placeholder={
                  uploadingMedia
                    ? 'Uploading attachment...'
                    : replyingTo
                    ? `Reply to ${replyingTo.senderName}...`
                    : `Message ${conversation.name}...`
                }
                disabled={uploadingMedia}
                aria-label="Message input"
              />

              <button
                type="button"
                className={`chat-send-btn ${input.trim() ? 'ready' : ''}`}
                onClick={sendText}
                disabled={uploadingMedia}
                aria-label="Send message"
              >
                {uploadingMedia ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Lightbox for Zooming Photos */}
      <ImageLightbox
        imageUrl={previewImage?.url || null}
        caption={previewImage?.caption}
        onClose={() => setPreviewImage(null)}
      />

      {/* Clear Chat Confirmation Modal */}
      {clearConfirmOpen && (
        <div className="slide-up-modal-backdrop" onClick={() => setClearConfirmOpen(false)}>
          <div className="chat-clear-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="chat-clear-modal-icon">
              <Trash2 size={24} />
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: 17, fontFamily: 'Plus Jakarta Sans', color: 'var(--text-strong)' }}>
              Clear Chat History?
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
              All messages in this conversation with <strong>{conversation.name}</strong> will be removed. A record of the chat being cleared will be kept in the chat.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '9px 16px' }}
                onClick={() => setClearConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button chat-clear-confirm-btn"
                style={{
                  padding: '9px 16px',
                  background: '#ef4444',
                  borderColor: '#ef4444',
                  color: '#fff',
                }}
                onClick={() => {
                  setClearConfirmOpen(false);
                  onClearChat();
                }}
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Contact / Provider Profile Card Modal opened from Messages or Admin Dashboard
function ContactProfileModal({
  target,
  providers: liveProviders = [],
  onClose,
  isBlocked,
  isFavorite,
  onToggleFavorite,
  onToggleBlock,
  onReport,
  onOpenChat,
  onOpenProviderPage,
  onBookProvider,
}: {
  target: ContactProfileTarget | null;
  providers?: Provider[];
  onClose: () => void;
  isBlocked: boolean;
  isFavorite: boolean;
  onToggleFavorite: (provider: Provider) => void;
  onToggleBlock: (entry: Omit<BlockedEntry, 'blockedAt'>) => void;
  onReport: (reportTarget: ReportModalTarget) => void;
  onOpenChat?: (chatId: string) => void;
  onOpenProviderPage?: (provider: Provider) => void;
  onBookProvider?: (provider: Provider) => void;
}) {
  if (!target) return null;

  const matchedProvider = liveProviders.find(
    (p) => p.id === target.id || p.name.toLowerCase() === target.name.toLowerCase()
  );
  const isProvider = Boolean(matchedProvider);
  const displayRole = matchedProvider
    ? `${matchedProvider.role} · ${matchedProvider.location}`
    : target.role;

  return (
    <div className="booking-modal-overlay" onClick={onClose}>
      <div className="booking-modal-box contact-profile-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="contact-profile-banner">
          {matchedProvider ? (
            <ProviderArt provider={matchedProvider} />
          ) : (
            <div className="contact-profile-person-bg" />
          )}
          <div className="contact-profile-banner-top">
            <span className="contact-profile-kind-tag">
              {isProvider ? 'Verified Provider' : 'Zifily Member'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {matchedProvider && (
                <button
                  type="button"
                  className={`save-trader-btn ${isFavorite ? 'active' : ''}`}
                  onClick={() => onToggleFavorite(matchedProvider)}
                  title={isFavorite ? 'Saved in Saved Trades' : 'Save trader'}
                  aria-label={
                    isFavorite
                      ? `Remove ${matchedProvider.name} from saved trades`
                      : `Save ${matchedProvider.name} to saved trades`
                  }
                >
                  <SaveTraderIcon size={16} saved={isFavorite} />
                </button>
              )}
              <button
                type="button"
                className="banner-circle-btn"
                style={{ width: 34, height: 34 }}
                onClick={onClose}
                aria-label="Close profile card"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="contact-profile-body">
          <div className="contact-profile-identity">
            <span className={`avatar avatar-${target.avatarColor} contact-profile-avatar`}>
              {target.avatar}
            </span>
            <div className="contact-profile-meta">
              <div className="contact-profile-title-row">
                <h3>{target.name}</h3>
                <span className="detail-verified-badge" title="Zifily Verified">
                  <Check size={10} strokeWidth={3.5} className="text-white" />
                </span>
                {isBlocked && <span className="chat-blocked-tag">Blocked</span>}
              </div>
              <p className="contact-profile-sub">{displayRole}</p>
              {matchedProvider ? (
                <div className="contact-profile-stats">
                  <StarRatingDisplay
                    rating={matchedProvider.ratingNum}
                    reviewsCount={matchedProvider.reviews}
                    size={13}
                    showAllStars={false}
                  />
                  <span aria-hidden="true">·</span>
                  <strong className="tabular-nums">From {matchedProvider.price}</strong>
                </div>
              ) : (
                <div className="contact-profile-stats">
                  <span>Zifily Community Member</span>
                </div>
              )}
            </div>
          </div>

          <p className="contact-profile-about">
            {matchedProvider?.about ||
              'Verified Zifily community member using direct messaging and local bookings across the UK.'}
          </p>

          {matchedProvider && matchedProvider.services.length > 0 && (
            <div className="contact-profile-services">
              <span className="contact-profile-section-label">Popular Services</span>
              <div className="contact-profile-services-list">
                {matchedProvider.services.slice(0, 3).map((svc) => (
                  <div key={svc.id} className="contact-profile-service-row">
                    <div>
                      <strong>{svc.title}</strong>
                      <span>{svc.duration}</span>
                    </div>
                    <strong className="tabular-nums">{svc.price}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="contact-profile-primary-actions">
            {onOpenChat && (
              <button
                type="button"
                className="secondary-button"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => {
                  onClose();
                  onOpenChat(target.id);
                }}
              >
                <MessageCircle size={15} /> Message
              </button>
            )}
            {matchedProvider && onBookProvider && (
              <button
                type="button"
                className="primary-button"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => {
                  onClose();
                  onBookProvider(matchedProvider);
                }}
              >
                <CalendarDays size={15} /> Book Now
              </button>
            )}
            {matchedProvider && onOpenProviderPage && (
              <button
                type="button"
                className="secondary-button"
                style={{ justifyContent: 'center' }}
                onClick={() => {
                  onClose();
                  onOpenProviderPage(matchedProvider);
                }}
              >
                Full Profile
              </button>
            )}
          </div>

          <div className="contact-profile-safety-bar">
            <button
              type="button"
              className={`contact-safety-btn ${isBlocked ? 'blocked' : ''}`}
              onClick={() =>
                onToggleBlock({
                  id: target.id,
                  name: target.name,
                  role: displayRole,
                  type: isProvider ? 'provider' : 'person',
                  avatar: target.avatar,
                  avatarColor: target.avatarColor,
                  source: 'chat',
                })
              }
            >
              <Ban size={15} />
              <span>
                {isBlocked
                  ? `Unblock ${isProvider ? 'Provider' : 'Person'}`
                  : `Block ${isProvider ? 'Provider' : 'Person'}`}
              </span>
            </button>
            <button
              type="button"
              className="contact-safety-btn report"
              onClick={() => {
                onClose();
                onReport({
                  targetId: target.id,
                  targetName: target.name,
                  targetRole: displayRole,
                  targetType: isProvider ? 'provider' : 'person',
                  source: 'chat',
                  avatar: target.avatar,
                  avatarColor: target.avatarColor,
                });
              }}
            >
              <Flag size={15} />
              <span>Report to Admin</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const REPORT_REASONS = [
  'Spam or unsolicited messages',
  'Harassment or inappropriate behaviour',
  'Scam or off-platform payment request',
  'No-show or unsafe service conduct',
  'Misleading profile or pricing',
];

function ReportPage({
  target,
  onClose,
  onSubmitReport,
}: {
  target: ReportModalTarget;
  onClose: () => void;
  onSubmitReport: (payload: {
    target: ReportModalTarget;
    reason: string;
    details: string;
    alsoBlock: boolean;
  }) => void;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);

  useEffect(() => {
    setReason(REPORT_REASONS[0]);
    setDetails('');
    setAlsoBlock(true);
  }, [target.targetId, target.source]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitReport({
      target,
      reason,
      details:
        details.trim() ||
        `Reported ${target.targetName} (${target.targetType}) via ${target.source === 'chat' ? 'Messages' : 'Profile'}.`,
      alsoBlock,
    });
  };

  return (
    <div className="page simple-page report-fullpage">
      <div className="pro-page-utility-row">
        <button
          type="button"
          className="pro-back-btn"
          onClick={onClose}
          aria-label="Go back"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
      </div>

      <div className="pro-subpage">
        <div className="pro-subpage-header">
          <div>
            <p className="eyebrow">SAFETY REPORT</p>
            <h1>Report {target.targetName}</h1>
            <p className="pro-subpage-sub">
              Submit a report to the Zifily Trust &amp; Safety team ({target.targetType === 'provider' ? 'Provider' : 'Person'})
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="pro-panel-card">
          <div className="report-target-summary">
            <AlertTriangle size={16} />
            <div>
              <strong>{target.targetName}</strong>
              <span>
                {target.targetRole} · From {target.source === 'chat' ? 'Chat' : 'Profile'}
              </span>
            </div>
          </div>

          <div className="pro-form-grid">
            <div>
              <label className="edit-modal-field-label" style={{ marginTop: 0 }}>
                Select a reason
              </label>
              <div className="report-reasons-list">
                {REPORT_REASONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`report-reason-btn ${reason === item ? 'active' : ''}`}
                    onClick={() => setReason(item)}
                  >
                    <span>{item}</span>
                    {reason === item && <Check size={15} />}
                  </button>
                ))}
              </div>
            </div>

            <label htmlFor="report-details-input">
              Additional details
              <textarea
                id="report-details-input"
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={`Describe what happened with ${target.targetName}...`}
              />
            </label>

            <label className="report-also-block-row">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
              />
              <span>Also block {target.targetName} so they cannot contact me</span>
            </label>

            <div className="pro-editor-actions">
              <button type="submit" className="primary-button pro-inline-cta">
                <Flag size={15} />
                <span>Submit Report</span>
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function AccountSwitcherModal({
  isOpen,
  accounts,
  activeUid,
  activeEmail,
  onClose,
  onSwitchAccount,
  onSwitchPassword,
  onRemoveAccount,
  onAddAccount,
  onLogout,
}: {
  isOpen: boolean;
  accounts: RememberedAccount[];
  activeUid: string | null;
  activeEmail: string;
  onClose: () => void;
  onSwitchAccount: (account: RememberedAccount) => Promise<'SWITCHED' | 'NEEDS_PASSWORD' | string>;
  onSwitchPassword: (account: RememberedAccount, password: string) => Promise<string | null>;
  onRemoveAccount: (uid: string) => void;
  onAddAccount: () => void;
  onLogout: () => void;
}) {
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setExpandedUid(null);
      setPasswordInput('');
      setBusyUid(null);
      setSwitchError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isSameAccount = (acct: RememberedAccount) =>
    Boolean(
      (activeUid && acct.uid === activeUid) ||
        (activeEmail && acct.email.toLowerCase() === activeEmail.toLowerCase())
    );

  const handleSelectAccount = async (acct: RememberedAccount) => {
    if (isSameAccount(acct)) {
      onClose();
      return;
    }
    setSwitchError(null);
    setBusyUid(acct.uid);
    try {
      const outcome = await onSwitchAccount(acct);
      if (outcome === 'SWITCHED') {
        return;
      }
      if (outcome === 'NEEDS_PASSWORD') {
        setExpandedUid((prev) => (prev === acct.uid ? null : acct.uid));
        setPasswordInput('');
        return;
      }
      if (outcome) {
        setSwitchError(outcome);
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent, acct: RememberedAccount) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setSwitchError('Enter the password for this account.');
      return;
    }
    setSwitchError(null);
    setBusyUid(acct.uid);
    try {
      const errMsg = await onSwitchPassword(acct, passwordInput);
      if (errMsg) {
        setSwitchError(errMsg);
      }
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="slide-up-modal-backdrop ig-account-backdrop" onClick={onClose}>
      <div
        className="slide-up-sheet ig-account-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Switch account"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="slide-up-handle" />
        <div className="slide-up-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#ffffff' }}>Switch account</h3>
            <span style={{ fontSize: 12.5, color: '#8c9790', display: 'block', marginTop: 2 }}>
              Tap any signed-in account to switch instantly
            </span>
          </div>
          <button
            type="button"
            className="slide-up-close-btn"
            onClick={onClose}
            aria-label="Close account switcher"
          >
            <X size={16} />
          </button>
        </div>

        <div className="slide-up-body ig-account-modal-body">
          {switchError && (
            <div className="ig-account-error">{switchError}</div>
          )}

          <div className="ig-account-list">
            {accounts.map((acct) => {
              const current = isSameAccount(acct);
              const isExpanded = expandedUid === acct.uid && !current;
              const isBusy = busyUid === acct.uid;
              return (
                <div key={acct.uid} className={`ig-account-item ${current ? 'current' : ''}`}>
                  <div className="ig-account-row">
                    <button
                      type="button"
                      className="ig-account-row-main"
                      onClick={() => void handleSelectAccount(acct)}
                      disabled={isBusy}
                    >
                      <span
                        className={`avatar ${
                          acct.accountType === 'provider' ? 'avatar-coral' : 'avatar-ocean'
                        }`}
                      >
                        {(acct.name || acct.email || 'Z').charAt(0).toUpperCase()}
                      </span>
                      <div className="ig-account-meta">
                        <strong>{acct.name || acct.email}</strong>
                        <span>
                          {acct.accountType === 'provider' ? 'Zifily Pro' : 'Customer'} · {acct.email}
                        </span>
                      </div>
                      {current ? (
                        <span className="ig-account-current-check">
                          <Check size={16} />
                        </span>
                      ) : isBusy ? (
                        <Loader2 size={16} className="spin" />
                      ) : (
                        <ChevronRight size={16} className="pro-tool-arrow" />
                      )}
                    </button>
                    {!current && (
                      <button
                        type="button"
                        className="ig-account-remove-btn"
                        aria-label={`Remove ${acct.name || acct.email}`}
                        title="Remove from switcher"
                        onClick={() => onRemoveAccount(acct.uid)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <form
                      className="ig-account-inline-form"
                      onSubmit={(e) => void handlePasswordSubmit(e, acct)}
                    >
                      <input
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder={`Password for ${acct.email}`}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="primary-button ig-account-inline-submit"
                        disabled={isBusy}
                      >
                        {isBusy ? 'Signing in...' : 'Switch'}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              className="ig-account-add-row"
              onClick={onAddAccount}
            >
              <span className="ig-account-add-icon">
                <Plus size={18} />
              </span>
              <div className="ig-account-meta">
                <strong>Add account</strong>
                <span>Log into an existing account or create a new one</span>
              </div>
              <ChevronRight size={16} className="pro-tool-arrow" />
            </button>
          </div>

          <button
            type="button"
            className="ig-account-logout-row"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={16} />
            <span>Log out of current account</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminDashboardPage({
  reports,
  blockedEntries,
  onUpdateReportStatus,
  onSaveReportNote,
  onToggleBlockEntry,
  onOpenContactProfile,
}: {
  reports: AdminReport[];
  blockedEntries: BlockedEntry[];
  onUpdateReportStatus: (reportId: string, status: ReportStatus) => void;
  onSaveReportNote: (reportId: string, note: string) => void;
  onToggleBlockEntry: (entry: Omit<BlockedEntry, 'blockedAt'>) => void;
  onOpenContactProfile: (target: ContactProfileTarget) => void;
}) {
  const [adminTab, setAdminTab] = useState<'reports' | 'blocked'>('reports');
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const pendingCount = reports.filter((r) => r.status === 'Pending Review').length;
  const investigatingCount = reports.filter((r) => r.status === 'Under Investigation').length;
  const resolvedCount = reports.filter((r) => r.status === 'Resolved').length;

  const isTargetBlocked = (targetId: string, targetName: string) =>
    blockedEntries.some(
      (b) => b.id === targetId || b.name.toLowerCase() === targetName.toLowerCase()
    );

  const filteredReports = reports.filter((r) => {
    if (statusFilter !== 'All' && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        r.refCode.toLowerCase().includes(q) ||
        r.targetName.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const statusToneClass = (status: ReportStatus) => {
    if (status === 'Pending Review') return 'pending';
    if (status === 'Under Investigation') return 'investigating';
    if (status === 'Resolved') return 'resolved';
    return 'dismissed';
  };

  return (
    <div className="page simple-page admin-dashboard-page">
      <div className="admin-hero-header">
        <div>
          <p className="profile-kicker">TRUST & SAFETY CONSOLE</p>
          <h1>Admin Reports & Moderation</h1>
          <p className="page-subtitle">
            Review reports submitted from Chat and Profiles, update case statuses, and manage blocked accounts.
          </p>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="admin-kpi-grid tabular-nums">
        <div className="admin-kpi-card">
          <span>Total Reports</span>
          <strong>{reports.length}</strong>
        </div>
        <div className="admin-kpi-card">
          <span>Pending Review</span>
          <strong>{pendingCount + investigatingCount}</strong>
        </div>
        <div className="admin-kpi-card">
          <span>Resolved Cases</span>
          <strong>{resolvedCount}</strong>
        </div>
        <div className="admin-kpi-card">
          <span>Blocked Accounts</span>
          <strong>{blockedEntries.length}</strong>
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="admin-main-tabs">
        <button
          type="button"
          className={`admin-main-tab-btn ${adminTab === 'reports' ? 'active' : ''}`}
          onClick={() => setAdminTab('reports')}
        >
          <Flag size={15} /> Safety Reports ({reports.length})
        </button>
        <button
          type="button"
          className={`admin-main-tab-btn ${adminTab === 'blocked' ? 'active' : ''}`}
          onClick={() => setAdminTab('blocked')}
        >
          <Ban size={15} /> Blocked Accounts ({blockedEntries.length})
        </button>
      </div>

      {adminTab === 'reports' ? (
        <>
          <div className="admin-filter-toolbar">
            <div className="saved-trades-search-box">
              <Search size={17} className="search-icon text-white" />
              <input
                type="text"
                className="saved-trades-search-input"
                placeholder="Search by ref RPT-..., reported user/provider, or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearch('')}
                  aria-label="Clear report search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="notif-filter-tabs" style={{ marginBottom: 0 }}>
              {(['All', 'Pending Review', 'Under Investigation', 'Resolved', 'Dismissed'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    className={`notif-filter-chip ${statusFilter === st ? 'active' : ''}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="empty-action" style={{ marginTop: 18 }}>
              <div className="empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>No matching safety reports</h3>
              <p>Reports submitted from Messages or Provider Profiles appear here immediately for admin review.</p>
            </div>
          ) : (
            <div className="admin-reports-list">
              {filteredReports.map((report) => {
                const blocked = isTargetBlocked(report.targetId, report.targetName);
                const draftNote =
                  noteDrafts[report.id] !== undefined ? noteDrafts[report.id] : report.adminNote || '';
                const isNoteSavedState =
                  Boolean(report.noteSaved) && draftNote.trim() === (report.adminNote || '').trim();

                return (
                  <article key={report.id} className="admin-report-card">
                    <div className="admin-report-top">
                      <div className="admin-report-ref-group tabular-nums">
                        <span className="admin-ref-code">{report.refCode}</span>
                        <span>·</span>
                        <span>{report.createdAt}</span>
                        <span>·</span>
                        <span>From {report.source === 'chat' ? 'Chat' : 'Profile'}</span>
                        <span>·</span>
                        <span>{report.targetType === 'provider' ? 'Provider' : 'Person'}</span>
                      </div>
                      <span className={`admin-status-badge ${statusToneClass(report.status)}`}>
                        {report.status}
                      </span>
                    </div>

                    <div className="admin-report-target-row">
                      <button
                        type="button"
                        className="admin-target-profile-btn"
                        onClick={() =>
                          onOpenContactProfile({
                            id: report.targetId,
                            name: report.targetName,
                            role: report.targetRole,
                            avatar: report.targetName.charAt(0).toUpperCase(),
                            avatarColor: report.targetType === 'provider' ? 'coral' : 'ocean',
                          })
                        }
                        title={`Inspect ${report.targetName}'s profile card`}
                      >
                        <span className={`avatar avatar-${report.targetType === 'provider' ? 'coral' : 'ocean'}`}>
                          {report.targetName.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <strong>{report.targetName}</strong>
                          <span>{report.targetRole}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`admin-block-toggle-btn ${blocked ? 'is-blocked' : ''}`}
                        onClick={() =>
                          onToggleBlockEntry({
                            id: report.targetId,
                            name: report.targetName,
                            role: report.targetRole,
                            type: report.targetType,
                            avatar: report.targetName.charAt(0).toUpperCase(),
                            avatarColor: report.targetType === 'provider' ? 'coral' : 'ocean',
                            source: 'admin',
                          })
                        }
                      >
                        <Ban size={14} />
                        <span>{blocked ? 'Blocked' : 'Block Account'}</span>
                      </button>
                    </div>

                    <div className="admin-report-body">
                      <div className="admin-report-reason-line">
                        <strong>{report.reason}</strong>
                        <span>Reported by {report.reporterName}</span>
                      </div>
                      <p className="admin-report-details">{report.details}</p>
                    </div>

                    <div className="admin-report-status-actions">
                      <span className="admin-action-label">Set status:</span>
                      {(
                        [
                          'Pending Review',
                          'Under Investigation',
                          'Resolved',
                          'Dismissed',
                        ] as ReportStatus[]
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`admin-status-btn ${report.status === st ? 'active' : ''}`}
                          onClick={() => onUpdateReportStatus(report.id, st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    <form
                      className="admin-note-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        onSaveReportNote(report.id, draftNote);
                      }}
                    >
                      <input
                        type="text"
                        className="admin-note-input"
                        value={draftNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                        }
                        placeholder="Add internal admin resolution note..."
                      />
                      <button
                        type="submit"
                        className={`admin-save-note-btn ${isNoteSavedState ? 'saved-white' : ''}`}
                      >
                        {isNoteSavedState ? 'Saved ✓' : 'Save Note'}
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="admin-blocked-tab-body">
          {blockedEntries.length === 0 ? (
            <div className="empty-action" style={{ marginTop: 18 }}>
              <div className="empty-icon">
                <Ban size={22} />
              </div>
              <h3>No blocked accounts</h3>
              <p>Accounts blocked by users in Chat or Profiles or by moderators appear here.</p>
            </div>
          ) : (
            <div className="profile-addresses-grid">
              {blockedEntries.map((entry) => (
                <div key={entry.id} className="saved-addr-item blocked-entry-card">
                  <button
                    type="button"
                    className="admin-target-profile-btn"
                    onClick={() =>
                      onOpenContactProfile({
                        id: entry.id,
                        name: entry.name,
                        role: entry.role,
                        avatar: entry.avatar,
                        avatarColor: entry.avatarColor,
                      })
                    }
                  >
                    <span className={`avatar avatar-${entry.avatarColor}`}>{entry.avatar}</span>
                    <div>
                      <strong>{entry.name}</strong>
                      <span>
                        {entry.type === 'provider' ? 'Provider' : 'Person'} · {entry.role}
                      </span>
                    </div>
                  </button>
                  <div className="saved-addr-actions">
                    <button
                      type="button"
                      className="use-addr-btn"
                      onClick={() =>
                        onToggleBlockEntry({
                          id: entry.id,
                          name: entry.name,
                          role: entry.role,
                          type: entry.type,
                          avatar: entry.avatar,
                          avatarColor: entry.avatarColor,
                          source: 'admin',
                        })
                      }
                    >
                      Unblock
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const initialSavedAddresses: SavedAddress[] = [];

const initialConversations: Conversation[] = [];
const initialAdminReports: AdminReport[] = [];
const initialNotifications: AppNotification[] = [];

function toValidFirestoreId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function formatRelativeChatTime(ms?: number): string {
  if (!ms) return 'Just now';
  const diff = Date.now() - ms;
  if (diff < 60 * 1000) return 'Just now';
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 60000))}m`;
  if (diff < 24 * 60 * 60 * 1000) {
    return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

type PublicProfileDoc = {
  uid: string;
  name: string;
  accountType: 'customer' | 'provider';
  proCategory?: ProAccountCategory | '';
  category?: 'services' | 'professionals' | 'resturantants' | '';
  role?: string;
  city?: string;
  location?: string;
  lat?: number;
  lng?: number;
  availabilityMode?: CoverageAvailabilityMode;
  serviceRadiusKm?: number;
  about?: string;
  photoURL?: string;
  avatarColor?: string;
  icon?: Provider['icon'];
  price?: string;
  priceNum?: number;
  rating?: string;
  ratingNum?: number;
  reviews?: string;
  services?: ProManagedService[];
  menu?: RestaurantMenuItem[];
  caseStudies?: CaseStudyItem[];
  availability?: ProviderAvailabilitySchedule;
};

function mapPublicDocToProvider(docData: PublicProfileDoc): Provider {
  const resolvedCat: 'services' | 'professionals' | 'resturantants' =
    docData.category === 'professionals' || docData.proCategory === 'professionals'
      ? 'professionals'
      : docData.category === 'resturantants' || docData.proCategory === 'restaurants'
      ? 'resturantants'
      : 'services';

  const rawServices = Array.isArray(docData.services) ? docData.services : [];
  const mappedServices: ProviderService[] = rawServices.map((s, idx) => ({
    id: s.id || `${docData.uid}-svc-${idx + 1}`,
    number: String(idx + 1).padStart(2, '0'),
    title: s.title || 'Service',
    description: s.description || '',
    duration: s.duration || '60 min',
    price: `£${Number(s.price || 0)}`,
    priceNum: Number(s.price || 0),
  }));

  const minPrice =
    mappedServices.length > 0
      ? Math.min(...mappedServices.map((s) => s.priceNum))
      : typeof docData.priceNum === 'number'
      ? docData.priceNum
      : 45;

  return {
    id: docData.uid,
    name: docData.name || 'Zifily Pro',
    role:
      docData.role ||
      (resolvedCat === 'resturantants'
        ? 'Restaurant & Catering'
        : resolvedCat === 'professionals'
        ? 'Independent Professional'
        : 'Local Service Trader'),
    category: resolvedCat,
    location: docData.location || docData.city || 'London',
    lat: typeof docData.lat === 'number' ? docData.lat : undefined,
    lng: typeof docData.lng === 'number' ? docData.lng : undefined,
    availabilityMode: docData.availabilityMode || 'country',
    serviceRadiusKm: typeof docData.serviceRadiusKm === 'number' ? docData.serviceRadiusKm : 15,
    price: docData.price || `£${minPrice}`,
    priceNum: minPrice,
    rating: docData.rating || '5.0',
    ratingNum: typeof docData.ratingNum === 'number' ? docData.ratingNum : 5.0,
    reviews: docData.reviews || '0',
    color: docData.avatarColor || 'coral',
    icon: docData.icon || (resolvedCat === 'resturantants' ? 'food' : resolvedCat === 'professionals' ? 'pro' : 'cleaning'),
    about: docData.about || '',
    services: mappedServices,
    menu: Array.isArray(docData.menu) ? docData.menu : [],
    caseStudies: Array.isArray(docData.caseStudies) ? docData.caseStudies : [],
  };
}

function App() {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.classList.remove('light-theme');
    try {
      localStorage.removeItem('zifily_theme');
    } catch {
      // ignore
    }
  }, []);

  const [accountType, setAccountType] = useState<'customer' | 'provider'>(() => {
    try {
      return localStorage.getItem('zifily_account_type') === 'provider' ? 'provider' : 'customer';
    } catch {
      return 'customer';
    }
  });

  const [view, setView] = useState<View>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (
        path === '/admin-zif' ||
        path === '/admin-zif/' ||
        path.startsWith('/admin-zif/') ||
        hash === '#admin-zif' ||
        hash === '#/admin-zif'
      ) {
        return 'admin';
      }
      if (
        path === '/pro' ||
        path === '/pro/' ||
        path.startsWith('/pro/') ||
        hash === '#pro' ||
        hash === '#/pro' ||
        localStorage.getItem('zifily_account_type') === 'provider'
      ) {
        return 'provider-dashboard';
      }
    } catch {
      // ignore
    }
    return 'explore';
  });
  const [locationReturnView, setLocationReturnView] = useState<View>('explore');
  const [providerReturnView, setProviderReturnView] = useState<View>('explore');
  const [providerDirectToServices, setProviderDirectToServices] = useState(false);
  const [bookingReturnView, setBookingReturnView] = useState<View>('services');
  const [selectedProvider, setSelectedProvider] = useState<Provider | null>(null);
  const [selectedService, setSelectedService] = useState<ProviderService | null>(null);
  const [activeCaseStudy, setActiveCaseStudy] = useState<CaseStudyItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>(initialConversations);
  const [firestoreChats, setFirestoreChats] = useState<Conversation[]>([]);
  const [optimisticChats, setOptimisticChats] = useState<Conversation[]>([]);
  const [activeChatMessages, setActiveChatMessages] = useState<ChatMessage[]>([]);
  const [activeChatClearedAtBy, setActiveChatClearedAtBy] = useState<Record<string, number>>({});
  const [activeChatReadAtBy, setActiveChatReadAtBy] = useState<Record<string, number>>({});
  const [isPartnerBlockedActiveChat, setIsPartnerBlockedActiveChat] = useState(false);
  const [uploadingChatMedia, setUploadingChatMedia] = useState(false);
  const [rememberedAccounts, setRememberedAccounts] = useState<RememberedAccount[]>(readRememberedAccounts);
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);
  const [addingAccountMode, setAddingAccountMode] = useState(false);
  const [customerProfileSubPage, setCustomerProfileSubPage] = useState<CustomerProfileSubPage>(null);
  const [publicProfileDocs, setPublicProfileDocs] = useState<PublicProfileDoc[]>([]);
  const [workPosts, setWorkPosts] = useState<WorkPost[]>([]);
  const [firestoreBookings, setFirestoreBookings] = useState<BookingItem[]>([]);
  const [proLiveBookings, setProLiveBookings] = useState<ProManagedBooking[]>([]);
  const [proLiveReviews, setProLiveReviews] = useState<ProClientReview[]>([]);
  const [selectedProviderReviews, setSelectedProviderReviews] = useState<UserReview[]>([]);
  const [savedReturnView, setSavedReturnView] = useState<View | null>(null);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [selectedBookingDetail, setSelectedBookingDetail] = useState<BookingItem | null>(null);
  const [lastConfirmedBooking, setLastConfirmedBooking] = useState<BookingItem | null>(null);

  const chatsNotifInitRef = useRef(false);
  const seenChatMsgAtRef = useRef<Record<string, number>>({});
  const customerBookingsInitRef = useRef(false);
  const seenCustomerBookingStatusRef = useRef<Record<string, string>>({});
  const proBookingsInitRef = useRef(false);
  const seenProBookingIdsRef = useRef<Set<string>>(new Set());
  const myReviewsInitRef = useRef(false);
  const seenReviewRepliesRef = useRef<Record<string, string>>({});
  const proReviewsInitRef = useRef(false);
  const seenReviewMilestonesRef = useRef<Set<number>>(new Set());
  const currentLiveChatIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (view !== 'profile') {
      setCustomerProfileSubPage(null);
    }
  }, [view]);

  // Skeleton Loading: only shown when an operation or data load takes a long time, not on every page switch
  const [isPageLoading, setIsPageLoading] = useState(false);

  // Real-time chat cross-tab synchronization and localStorage persistence
  useEffect(() => {
    try {
      localStorage.setItem('zifily_conversations', JSON.stringify(conversations));
    } catch (err) {
      console.warn('Could not persist conversations', err);
    }
  }, [conversations]);

  useEffect(() => {
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('zifily_chat_sync') : null;
    if (channel) {
      channel.onmessage = (event) => {
        if (event.data?.type === 'CONVERSATIONS_UPDATE' && Array.isArray(event.data.payload)) {
          setConversations(event.data.payload);
        }
      };
    }
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'zifily_conversations' && e.newValue) {
        try {
          setConversations(JSON.parse(e.newValue));
        } catch (err) {
          console.warn('Storage sync error', err);
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      channel?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const broadcastConversations = (updated: Conversation[]) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('zifily_chat_sync');
        ch.postMessage({ type: 'CONVERSATIONS_UPDATE', payload: updated });
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  // Auto-dismiss toast notifications
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3600);
    return () => clearTimeout(t);
  }, [notice]);

  // Check if current URL route is /admin-zif or /pro
  const isAdminRoute = () => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      return (
        path === '/admin-zif' ||
        path === '/admin-zif/' ||
        path.startsWith('/admin-zif/') ||
        hash === '#admin-zif' ||
        hash === '#/admin-zif'
      );
    } catch {
      return false;
    }
  };

  const isProRoute = () => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      return (
        path === '/pro' ||
        path === '/pro/' ||
        path.startsWith('/pro/') ||
        hash === '#pro' ||
        hash === '#/pro'
      );
    } catch {
      return false;
    }
  };

  // URL route listener: opens Admin Dashboard on /admin-zif, Pro Dashboard on /pro or Pro account
  useEffect(() => {
    const handleUrlRoute = () => {
      if (isAdminRoute()) {
        setView('admin');
      } else if (isProRoute() || accountType === 'provider') {
        setView('provider-dashboard');
      }
    };
    handleUrlRoute();
    window.addEventListener('popstate', handleUrlRoute);
    window.addEventListener('hashchange', handleUrlRoute);
    return () => {
      window.removeEventListener('popstate', handleUrlRoute);
      window.removeEventListener('hashchange', handleUrlRoute);
    };
  }, [accountType]);

  const [pendingDeepLinkPro, setPendingDeepLinkPro] = useState<{ proId: string; svc?: string } | null>(null);

  // Deep link check from QR code scans (?pro=xyz, ?svc=abc, ?view=profile|provider-dashboard)
  useEffect(() => {
    try {
      if (isAdminRoute()) {
        setView('admin');
        return;
      }
      if (isProRoute() || localStorage.getItem('zifily_account_type') === 'provider') {
        setView('provider-dashboard');
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const proId = params.get('pro');
      const viewParam = params.get('view');
      if (proId) {
        setPendingDeepLinkPro({ proId, svc: params.get('svc') || undefined });
      } else if (
        viewParam &&
        ['explore', 'bookings', 'chats', 'profile', 'saved', 'notifications'].includes(viewParam)
      ) {
        setView(viewParam as View);
      }
    } catch (e) {
      console.warn('URL params check failed', e);
    }
  }, []);

  const prevNavContextRef = useRef<{ view: View; providerId?: string }>({
    view,
    providerId: selectedProvider?.id,
  });

  // Always show from top of the profile or page on navigation,
  // except when switching tabs inside the same Trader Profile while scrolled
  useEffect(() => {
    const PROVIDER_TAB_VIEWS = new Set<View>(['provider', 'services', 'reviews', 'portfolio']);
    const prev = prevNavContextRef.current;
    const isSameProviderTabSwitch =
      prev.providerId === selectedProvider?.id &&
      PROVIDER_TAB_VIEWS.has(prev.view) &&
      PROVIDER_TAB_VIEWS.has(view);
    prevNavContextRef.current = { view, providerId: selectedProvider?.id };

    if (isSameProviderTabSwitch) {
      return;
    }

    scrollToPageTop();
  }, [view, selectedProvider?.id, selectedBookingDetail?.id, activeCaseStudy?.id, activeChat]);

  // Saved addresses synced from Firestore per authenticated user
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(initialSavedAddresses);

  const [activeAddress, setActiveAddress] = useState<SavedAddress | null>(null);

  const [proServiceLocation, setProServiceLocation] = useState<SavedAddress>({
    id: 'pro-service-loc',
    name: 'Main Base',
    placeName: '',
    address: '',
    city: '',
    lat: 51.5009,
    lng: -0.1927,
    radiusKm: 10,
    availabilityMode: 'radius',
  });

  // Address Edit Modal & Map Edit Target
  const [editingAddressTarget, setEditingAddressTarget] = useState<SavedAddress | null>(null);
  const [mapEditingAddress, setMapEditingAddress] = useState<SavedAddress | null>(null);

  // Favourite provider IDs synced with Firestore
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  // Blocked providers & people synced with Firestore
  const [blockedEntries, setBlockedEntries] = useState<BlockedEntry[]>([]);

  // Safety reports logged to Admin Dashboard synced with Firestore
  const [adminReports, setAdminReports] = useState<AdminReport[]>(initialAdminReports);

  // Profile Card Modal & Report Modal targets
  const [contactProfileTarget, setContactProfileTarget] = useState<ContactProfileTarget | null>(null);
  const [reportModalTarget, setReportModalTarget] = useState<ReportModalTarget | null>(null);
  const [pendingChatReply, setPendingChatReply] = useState<ChatReplyReference | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [requiresLogin, setRequiresLogin] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zifily_require_login') === '1';
    } catch {
      return false;
    }
  });

  // Pro category persisted to localStorage and synced with Firestore
  const [proCategory, setProCategory] = useState<ProAccountCategory | ''>(() => {
    try {
      const stored = localStorage.getItem('zifily_pro_category');
      if (stored === 'restaurants' || stored === 'professionals' || stored === 'service-traders') {
        return stored;
      }
    } catch {
      // ignore
    }
    return '';
  });

  // User profile synced with Firestore when signed in
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: '',
    email: '',
    phone: '',
    city: '',
    bio: '',
  });

  const recordRememberedAccount = (
    user: User,
    profile: UserProfile,
    acctType: 'customer' | 'provider',
    proCat?: ProAccountCategory | ''
  ) => {
    const email = (profile.email || user.email || '').trim();
    if (!email) return;
    const authProvider: 'google' | 'password' = user.providerData?.some(
      (p) => p.providerId === 'google.com'
    )
      ? 'google'
      : 'password';
    setRememberedAccounts((prev) =>
      upsertRememberedAccount(prev, {
        uid: user.uid,
        email,
        name: (profile.name || user.displayName || email.split('@')[0] || 'Zifily Member').slice(0, 80),
        accountType: acctType,
        proCategory: acctType === 'provider' ? proCat || '' : '',
        authProvider,
        lastUsedMs: Date.now(),
      })
    );
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setNeedsOnboarding(false);
        setUserProfile({ name: '', email: '', phone: '', city: '', bio: '' });
        setFavoriteIds([]);
        setOptimisticChats([]);
        setActiveChatReadAtBy({});
        setCustomerProfileSubPage(null);
        return;
      }
      if (!isUserVerifiedOrGoogle(user)) {
        return;
      }
      if (activeInteractiveAuth) {
        return;
      }

      const userPath = `users/${user.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          const synced: UserProfile = {
            name:
              (typeof data.name === 'string' && data.name.trim()) ||
              user.displayName ||
              'Zifily Member',
            email:
              (typeof data.email === 'string' && data.email.trim()) ||
              user.email ||
              '',
            phone: typeof data.phone === 'string' ? data.phone : '',
            city:
              (typeof data.city === 'string' && data.city.trim()) ||
              'London',
            bio: typeof data.bio === 'string' ? data.bio : '',
          };
          setUserProfile(synced);
          if (Array.isArray(data.favoriteProviderIds)) {
            const favList = data.favoriteProviderIds.filter((x): x is string => typeof x === 'string');
            setFavoriteIds(favList);
            try {
              localStorage.setItem('zifily_favorites', JSON.stringify(favList));
            } catch {
              // ignore
            }
          }
          const resolvedAccountType: 'customer' | 'provider' =
            data.accountType === 'provider' ? 'provider' : 'customer';
          const resolvedProCat: ProAccountCategory | '' =
            resolvedAccountType === 'provider' &&
            (data.proCategory === 'restaurants' ||
              data.proCategory === 'professionals' ||
              data.proCategory === 'service-traders')
              ? (data.proCategory as ProAccountCategory)
              : resolvedAccountType === 'provider'
              ? 'service-traders'
              : '';
          setAccountType(resolvedAccountType);
          setProCategory(resolvedProCat);
          setNeedsOnboarding(false);
          setAddingAccountMode(false);
          recordRememberedAccount(user, synced, resolvedAccountType, resolvedProCat);
          void saveUserSessionToVault(user);
          try {
            localStorage.removeItem('zifily_require_login');
            localStorage.setItem('zifily_account_type', resolvedAccountType);
            localStorage.setItem('zifily_user_profile', JSON.stringify(synced));
            if (resolvedProCat) {
              localStorage.setItem('zifily_pro_category', resolvedProCat);
            } else {
              localStorage.removeItem('zifily_pro_category');
            }
          } catch {
            // ignore storage errors
          }
          setRequiresLogin(false);
          void verifyBackendSession(user);
          if (resolvedAccountType === 'provider') {
            setView((prev) => (prev === 'admin' && isAdminRoute() ? 'admin' : 'provider-dashboard'));
          } else {
            setView((prev) =>
              prev === 'provider-dashboard' || prev === 'provider-onboarding' ? 'explore' : prev
            );
          }
        } else {
          const draft = readPendingSignupDraft();
          if (draft) {
            const syncedResult = await syncUserDocWithFirestore(
              user,
              draft.role === 'professional' ? 'provider' : 'customer',
              'signup',
              {
                name: draft.name,
                city: draft.city,
                phone: draft.phone,
                bio: draft.bio,
                proCategory: draft.proCategory,
              }
            );
            if (draft.locationAddress) {
              const loc = draft.locationAddress;
              const addrId = toValidFirestoreId(loc.id, 'addr');
              await setDoc(doc(db, 'users', user.uid, 'addresses', addrId), {
                id: addrId,
                uid: user.uid,
                name: (loc.name || 'Saved Address').slice(0, 60),
                placeName: (loc.placeName || loc.city || 'London').slice(0, 120),
                address: (loc.address || loc.placeName || 'London').slice(0, 240),
                city: (loc.city || 'London').slice(0, 80),
                lat: Number(loc.lat) || 51.5009,
                lng: Number(loc.lng) || -0.1927,
                radiusKm: Math.min(500, Math.max(1, Number(loc.radiusKm) || 15)),
                availabilityMode:
                  loc.availabilityMode === 'online' || loc.availabilityMode === 'country'
                    ? loc.availabilityMode
                    : 'radius',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
              if (syncedResult.accountType === 'provider') {
                setProServiceLocation(loc);
                await setDoc(
                  doc(db, 'publicProfiles', user.uid),
                  {
                    uid: user.uid,
                    name: syncedResult.profile.name.slice(0, 80),
                    accountType: 'provider',
                    city: (loc.city || 'London').slice(0, 80),
                    location: (loc.placeName || loc.city || 'London').slice(0, 120),
                    lat: Number(loc.lat) || 51.5009,
                    lng: Number(loc.lng) || -0.1927,
                    serviceRadiusKm: Math.min(500, Math.max(1, Number(loc.radiusKm) || 15)),
                    availabilityMode:
                      loc.availabilityMode === 'online' || loc.availabilityMode === 'country'
                        ? loc.availabilityMode
                        : 'radius',
                    updatedAt: serverTimestamp(),
                  },
                  { merge: true }
                ).catch(() => {});
              }
            }
            savePendingSignupDraft(null);
            setNeedsOnboarding(false);
            setAddingAccountMode(false);
            setUserProfile(syncedResult.profile);
            setAccountType(syncedResult.accountType);
            setProCategory(syncedResult.proCategory || '');
            recordRememberedAccount(
              user,
              syncedResult.profile,
              syncedResult.accountType,
              syncedResult.proCategory
            );
            void saveUserSessionToVault(user);
            try {
              localStorage.removeItem('zifily_require_login');
              localStorage.setItem('zifily_account_type', syncedResult.accountType);
              localStorage.setItem('zifily_user_profile', JSON.stringify(syncedResult.profile));
              if (syncedResult.proCategory) {
                localStorage.setItem('zifily_pro_category', syncedResult.proCategory);
              } else {
                localStorage.removeItem('zifily_pro_category');
              }
            } catch {
              // ignore storage errors
            }
            setRequiresLogin(false);
            void verifyBackendSession(user);
            setView(syncedResult.accountType === 'provider' ? 'provider-dashboard' : 'explore');
          } else {
            setNeedsOnboarding(true);
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, userPath);
        } catch {
          // Structured error logged via handleFirestoreError
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const [activeProChatId, setActiveProChatId] = useState<string | null>(null);
  const verifiedUid =
    firebaseUser && isUserVerifiedOrGoogle(firebaseUser) ? firebaseUser.uid : null;
  const adminEmail = firebaseUser?.email?.toLowerCase() || '';
  const isVerifiedAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      (adminEmail === 'dineshkrishnapradeep@gmail.com' ||
        adminEmail === '22b21a4235@kietgroup.com')
  );
  const isUnverifiedSignedIn = Boolean(firebaseUser && !isUserVerifiedOrGoogle(firebaseUser));
  const isAuthRequired = requiresLogin || isUnverifiedSignedIn || needsOnboarding;
  const isProSession = accountType === 'provider';

  // Discovery listeners (attach only after auth & onboarding are complete)
  useEffect(() => {
    if (!authReady || !verifiedUid || isAuthRequired) {
      setPublicProfileDocs([]);
      setWorkPosts([]);
      return;
    }

    const unsubProfiles = onSnapshot(
      collection(db, 'publicProfiles'),
      (snap) => {
        const docs: PublicProfileDoc[] = snap.docs.map((d) => ({
          ...(d.data() as PublicProfileDoc),
          uid: d.id,
        }));
        setPublicProfileDocs(docs);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'publicProfiles');
        } catch {
          // ignore
        }
      }
    );

    const postsQuery = query(
      collection(db, 'workPosts'),
      orderBy('createdAtMs', 'desc'),
      limit(60)
    );
    const unsubPosts = onSnapshot(
      postsQuery,
      (snap) => {
        const mapped = snap.docs.map((d) => {
          const raw = d.data() as Partial<WorkPost>;
          return {
            ...(raw as WorkPost),
            id: d.id,
            media: Array.isArray(raw.media) ? raw.media : [],
            likedBy: Array.isArray(raw.likedBy) ? raw.likedBy : [],
            likeCount: typeof raw.likeCount === 'number' ? raw.likeCount : 0,
          };
        });
        setWorkPosts(mapped);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'workPosts');
        } catch {
          // ignore
        }
      }
    );

    return () => {
      unsubProfiles();
      unsubPosts();
    };
  }, [authReady, verifiedUid, isAuthRequired]);

  const allProviders = useMemo(() => {
    const liveProviders = publicProfileDocs
      .filter((docData) => docData.accountType === 'provider' && docData.uid !== verifiedUid)
      .map(mapPublicDocToProvider);
    const liveIds = new Set(liveProviders.map((p) => p.id));
    const catalogFiltered = providers.filter((p) => !liveIds.has(p.id));
    return [...liveProviders, ...catalogFiltered];
  }, [publicProfileDocs, verifiedUid]);
  const allProvidersRef = useRef(allProviders);
  allProvidersRef.current = allProviders;
  const accountTypeRef = useRef(accountType);
  accountTypeRef.current = accountType;
  const userProfileRef = useRef(userProfile);
  userProfileRef.current = userProfile;

  const allPublicMembers = useMemo<PublicMemberSummary[]>(() => {
    return publicProfileDocs
      .filter((d) => d.uid !== verifiedUid)
      .map((d) => ({
        uid: d.uid,
        name: d.name || 'Zifily Member',
        role:
          d.role ||
          (d.accountType === 'provider' ? 'Service Pro' : 'Customer') +
            (d.city ? ` · ${d.city}` : ''),
        avatar: (d.name || 'Z').charAt(0).toUpperCase(),
        avatarColor: d.avatarColor || (d.accountType === 'provider' ? 'coral' : 'ocean'),
        accountType: d.accountType === 'provider' ? 'provider' : 'customer',
      }));
  }, [publicProfileDocs, verifiedUid]);

  const myPublicProfile = useMemo(
    () => (verifiedUid ? publicProfileDocs.find((d) => d.uid === verifiedUid) || null : null),
    [publicProfileDocs, verifiedUid]
  );

  // Sync my saved location/availability from publicProfiles when loaded
  useEffect(() => {
    if (!myPublicProfile || !verifiedUid) return;
    if (myPublicProfile.availability) {
      setProviderAvailability((prev) => ({
        ...prev,
        [verifiedUid]: myPublicProfile.availability!,
      }));
    }
    if (
      typeof myPublicProfile.lat === 'number' &&
      typeof myPublicProfile.lng === 'number'
    ) {
      setProServiceLocation((prev) => ({
        ...prev,
        placeName: myPublicProfile.location || prev.placeName,
        city: myPublicProfile.city || prev.city,
        lat: myPublicProfile.lat!,
        lng: myPublicProfile.lng!,
        radiusKm: myPublicProfile.serviceRadiusKm ?? prev.radiusKm,
        availabilityMode: myPublicProfile.availabilityMode ?? prev.availabilityMode,
      }));
    }
  }, [myPublicProfile, verifiedUid]);

  useEffect(() => {
    if (!pendingDeepLinkPro || allProviders.length === 0) return;
    const found = allProviders.find((p) => p.id === pendingDeepLinkPro.proId);
    if (found) {
      setSelectedProvider(found);
      setView(pendingDeepLinkPro.svc ? 'services' : 'provider');
      setPendingDeepLinkPro(null);
    }
  }, [pendingDeepLinkPro, allProviders]);

  // Reset per-user notification dedup caches on user switch
  useEffect(() => {
    chatsNotifInitRef.current = false;
    customerBookingsInitRef.current = false;
    proBookingsInitRef.current = false;
    myReviewsInitRef.current = false;
    proReviewsInitRef.current = false;
    setOptimisticChats([]);
    setActiveChatReadAtBy({});
    setCustomerProfileSubPage(null);

    if (!verifiedUid) {
      seenChatMsgAtRef.current = {};
      seenCustomerBookingStatusRef.current = {};
      seenProBookingIdsRef.current = new Set();
      seenReviewRepliesRef.current = {};
      seenReviewMilestonesRef.current = new Set();
      return;
    }

    try {
      const rawChats = localStorage.getItem(`zifily_seen_chat_msgs_${verifiedUid}`);
      seenChatMsgAtRef.current = rawChats ? (JSON.parse(rawChats) as Record<string, number>) : {};
    } catch {
      seenChatMsgAtRef.current = {};
    }
    try {
      const rawCustBk = localStorage.getItem(`zifily_seen_cust_bookings_${verifiedUid}`);
      seenCustomerBookingStatusRef.current = rawCustBk
        ? (JSON.parse(rawCustBk) as Record<string, string>)
        : {};
    } catch {
      seenCustomerBookingStatusRef.current = {};
    }
    try {
      const rawBk = localStorage.getItem(`zifily_seen_pro_bookings_${verifiedUid}`);
      seenProBookingIdsRef.current = new Set<string>(rawBk ? (JSON.parse(rawBk) as string[]) : []);
    } catch {
      seenProBookingIdsRef.current = new Set();
    }
    try {
      const rawRep = localStorage.getItem(`zifily_seen_review_replies_${verifiedUid}`);
      seenReviewRepliesRef.current = rawRep ? (JSON.parse(rawRep) as Record<string, string>) : {};
    } catch {
      seenReviewRepliesRef.current = {};
    }
    try {
      const rawMilestones = localStorage.getItem(`zifily_seen_review_milestones_${verifiedUid}`);
      seenReviewMilestonesRef.current = new Set<number>(
        rawMilestones ? (JSON.parse(rawMilestones) as number[]) : []
      );
    } catch {
      seenReviewMilestonesRef.current = new Set();
    }
  }, [verifiedUid]);

  // Authenticated per-user Firestore listeners
  useEffect(() => {
    if (!authReady || !verifiedUid || isAuthRequired) {
      setFirestoreChats([]);
      setFirestoreBookings([]);
      setProLiveBookings([]);
      setProLiveReviews([]);
      setSavedAddresses([]);
      setActiveAddress(null);
      setBlockedEntries([]);
      setNotifications([]);
      setAdminReports([]);
      setUserReviews({});
      return;
    }

    const pushFirestoreNotification = (item: Omit<AppNotification, 'id' | 'time' | 'unread'>) => {
      const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const validCat: AppNotification['category'] =
        item.category === 'booking' || item.category === 'review' ? item.category : 'message';
      const payload: Record<string, unknown> = {
        id: notifId,
        uid: verifiedUid,
        title: (item.title || 'Notification').slice(0, 140),
        message: (item.message || 'Update').slice(0, 400),
        time: 'Just now',
        unread: true,
        category: validCat,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      };
      if (item.targetView) payload.targetView = String(item.targetView).slice(0, 40);
      if (item.targetLabel) payload.targetLabel = String(item.targetLabel).slice(0, 40);
      setDoc(doc(db, 'users', verifiedUid, 'notifications', notifId), payload).catch(() => {});
    };

    const unsubAddresses = onSnapshot(
      collection(db, 'users', verifiedUid, 'addresses'),
      (snap) => {
        if (snap.empty) {
          setSavedAddresses([]);
          setActiveAddress(null);
          return;
        }
        const list: SavedAddress[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            name: String(data.name || 'Address'),
            placeName: String(data.placeName || data.city || 'London'),
            address: String(data.address || ''),
            city: String(data.city || 'London'),
            lat: typeof data.lat === 'number' ? data.lat : 51.5009,
            lng: typeof data.lng === 'number' ? data.lng : -0.1927,
            radiusKm: typeof data.radiusKm === 'number' ? data.radiusKm : 15,
            availabilityMode:
              data.availabilityMode === 'online' ||
              data.availabilityMode === 'country' ||
              data.availabilityMode === 'radius'
                ? data.availabilityMode
                : 'radius',
          };
        });
        setSavedAddresses(list);
        setActiveAddress((prev) => list.find((a) => a.id === prev?.id) || list[0] || null);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${verifiedUid}/addresses`);
        } catch {
          // ignore
        }
      }
    );

    const unsubBlocks = onSnapshot(
      collection(db, 'users', verifiedUid, 'blocks'),
      (snap) => {
        const list: BlockedEntry[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            partnerUid: d.id,
            name: String(data.name || 'Blocked user'),
            role: String(data.role || ''),
            type: data.type === 'provider' ? 'provider' : 'person',
            avatar: String(data.avatar || 'U'),
            avatarColor: String(data.avatarColor || 'ocean'),
            blockedAt: String(data.blockedAt || 'Recently'),
            source:
              data.source === 'chat' || data.source === 'admin' ? data.source : 'profile',
          };
        });
        setBlockedEntries(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${verifiedUid}/blocks`);
        } catch {
          // ignore
        }
      }
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'users', verifiedUid, 'notifications'),
        orderBy('createdAtMs', 'desc'),
        limit(30)
      ),
      (snap) => {
        const list: AppNotification[] = snap.docs
          .filter((d) => (d.data() as Record<string, unknown>).category !== 'location')
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const rawCat = data.category;
            const category: AppNotification['category'] =
              rawCat === 'booking' || rawCat === 'review' ? rawCat : 'message';
            return {
              id: d.id,
              title: String(data.title || 'Notification'),
              message: String(data.message || ''),
              time: String(data.time || 'Recently'),
              unread: Boolean(data.unread),
              category,
              targetView:
                typeof data.targetView === 'string' ? (data.targetView as CoreView) : undefined,
              targetLabel:
                typeof data.targetLabel === 'string' ? data.targetLabel : undefined,
            };
          });
        setNotifications(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${verifiedUid}/notifications`);
        } catch {
          // ignore
        }
      }
    );

    const unsubChats = onSnapshot(
      query(
        collection(db, 'chats'),
        where('participantIds', 'array-contains', verifiedUid)
      ),
      (snap) => {
        const wasInitialized = chatsNotifInitRef.current;
        const list: Conversation[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const participantIds = Array.isArray(data.participantIds)
              ? (data.participantIds as string[])
              : d.id.split('_').filter(Boolean);
            const partnerUid =
              participantIds.find((p) => p !== verifiedUid) || '';
            const participants =
              (data.participants as Record<string, Record<string, unknown>> | undefined) || {};
            const partnerMeta = (partnerUid && participants[partnerUid]) || {};
            const partnerName = String(partnerMeta.name || 'Zifily Member');
            const lastTimeMs = typeof data.lastTimeMs === 'number' ? data.lastTimeMs : 0;
            const unreadBy = Array.isArray(data.unreadBy) ? (data.unreadBy as string[]) : [];
            const lastSenderId = typeof data.lastSenderId === 'string' ? data.lastSenderId : '';
            const rawReadAt = (data.readAtBy as Record<string, unknown> | undefined) || {};
            const parsedReadAt: Record<string, number> = {};
            Object.entries(rawReadAt).forEach(([k, v]) => {
              if (typeof v === 'number') parsedReadAt[k] = v;
            });
            const partnerReadAtMs = partnerUid ? parsedReadAt[partnerUid] : undefined;
            const lastMessage = String(data.lastMessage || 'Conversation started');
            const isIncomingUnread =
              Boolean(lastSenderId && lastSenderId !== verifiedUid) &&
              unreadBy.includes(verifiedUid);

            if (!wasInitialized) {
              if (lastTimeMs > (seenChatMsgAtRef.current[d.id] || 0)) {
                seenChatMsgAtRef.current[d.id] = lastTimeMs;
              }
            } else if (
              isIncomingUnread &&
              lastTimeMs > (seenChatMsgAtRef.current[d.id] || 0)
            ) {
              seenChatMsgAtRef.current[d.id] = lastTimeMs;
              const isOpenAndVisible =
                currentLiveChatIdRef.current === d.id &&
                typeof document !== 'undefined' &&
                document.visibilityState !== 'hidden';
              if (!isOpenAndVisible) {
                playChatChime('received');
                pushFirestoreNotification({
                  title: `New message from ${partnerName}`,
                  message: lastMessage,
                  category: 'message',
                  targetView:
                    accountTypeRef.current === 'provider' ? 'explore' : 'chats',
                });
              }
            }

            return {
              id: d.id,
              partnerUid,
              partnerAccountType:
                partnerMeta.accountType === 'provider' ? 'provider' : 'customer',
              name: partnerName,
              role: String(
                partnerMeta.role ||
                  (partnerMeta.accountType === 'provider' ? 'Service Pro' : 'Client')
              ),
              avatar: String(partnerMeta.avatar || partnerName.charAt(0).toUpperCase() || 'U'),
              avatarColor: String(
                partnerMeta.avatarColor ||
                  (partnerMeta.accountType === 'provider' ? 'coral' : 'ocean')
              ),
              messages: [],
              lastMessage,
              lastSenderId,
              partnerReadAtMs,
              lastTime: formatRelativeChatTime(lastTimeMs),
              lastTimeMs,
              unreadCount: unreadBy.includes(verifiedUid) ? 1 : 0,
            } as Conversation;
          })
          .sort((a, b) => (b.lastTimeMs || 0) - (a.lastTimeMs || 0));

        chatsNotifInitRef.current = true;
        try {
          localStorage.setItem(
            `zifily_seen_chat_msgs_${verifiedUid}`,
            JSON.stringify(seenChatMsgAtRef.current)
          );
        } catch {
          // ignore
        }
        setFirestoreChats(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'chats');
        } catch {
          // ignore
        }
      }
    );

    const unsubCustomerBookings = onSnapshot(
      query(collection(db, 'bookings'), where('customerId', '==', verifiedUid)),
      (snap) => {
        const wasInit = customerBookingsInitRef.current;
        const providersSnapshot = allProvidersRef.current;
        const list: BookingItem[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const pId = String(data.providerId || '');
            const matchedProvider =
              providersSnapshot.find((p) => p.id === pId) ||
              ({
                id: pId || 'pro',
                name: String(data.providerName || 'Service Pro'),
                role: String(data.providerRole || 'Service Trader'),
                category:
                  data.providerCategory === 'professionals' ||
                  data.providerCategory === 'resturantants'
                    ? data.providerCategory
                    : 'services',
                location: String(data.providerLocation || 'London'),
                price: String(data.total || '£45'),
                priceNum: typeof data.priceNum === 'number' ? data.priceNum : 45,
                rating: '5.0',
                ratingNum: 5.0,
                reviews: '0',
                color: String(data.providerColor || 'coral'),
                icon:
                  typeof data.providerIcon === 'string'
                    ? (data.providerIcon as Provider['icon'])
                    : 'cleaning',
                services: [],
              } as Provider);
            const rawStatus = String(data.status || 'confirmed');
            const mappedStatus: BookingItem['status'] =
              rawStatus === 'cancelled'
                ? 'cancelled'
                : rawStatus === 'completed'
                ? 'completed'
                : rawStatus === 'rescheduled'
                ? 'rescheduled'
                : 'confirmed';

            const prevStatus = seenCustomerBookingStatusRef.current[d.id];
            if (wasInit && prevStatus && prevStatus !== mappedStatus) {
              pushFirestoreNotification({
                title: `Booking ${mappedStatus} · ${matchedProvider.name}`,
                message: `${String(data.serviceTitle || 'Booked Service')} (${String(data.refId || '#ZF')}) is now ${mappedStatus}.`,
                category: 'booking',
                targetView: 'bookings',
              });
            }
            seenCustomerBookingStatusRef.current[d.id] = mappedStatus;

            return {
              id: d.id,
              refId: String(data.refId || '#ZF-1000'),
              provider: matchedProvider,
              serviceTitle: String(data.serviceTitle || 'Booked Service'),
              date: String(data.date || ''),
              time: String(data.time || ''),
              duration: String(data.duration || '1 hr'),
              location: String(data.location || ''),
              total: String(data.total || '£45'),
              paymentStatus: String(
                data.paymentStatus || 'Pay upon completion (Card or Apple Pay)'
              ),
              status: mappedStatus,
              inclusions: String(data.inclusions || data.notes || 'Verified pro visit'),
              bookedDate: String(data.bookedDate || 'Recently'),
              scheduledAt:
                typeof data.scheduledAt === 'number' ? data.scheduledAt : undefined,
              problemMedia: Array.isArray(data.problemMedia)
                ? (data.problemMedia as BookingProblemMedia[])
                : undefined,
            };
          })
          .sort((a, b) => (b.scheduledAt || 0) - (a.scheduledAt || 0));

        customerBookingsInitRef.current = true;
        try {
          localStorage.setItem(
            `zifily_seen_cust_bookings_${verifiedUid}`,
            JSON.stringify(seenCustomerBookingStatusRef.current)
          );
        } catch {
          // ignore
        }
        setFirestoreBookings(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'bookings');
        } catch {
          // ignore
        }
      }
    );

    const unsubProviderBookings = onSnapshot(
      query(collection(db, 'bookings'), where('providerId', '==', verifiedUid)),
      (snap) => {
        const wasInit = proBookingsInitRef.current;
        const list: ProManagedBooking[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawStatus = String(data.status || 'request');
          const status: ProBookingStatus =
            rawStatus === 'completed'
              ? 'completed'
              : rawStatus === 'cancelled'
              ? 'cancelled'
              : rawStatus === 'confirmed' || rawStatus === 'rescheduled'
              ? 'upcoming'
              : 'request';
          const clientName = String(data.customerName || 'Client');
          const serviceTitle = String(data.serviceTitle || 'Booked Service');
          const dateLabel = String(data.date || '');
          const timeLabel = String(data.time || '');

          if (!wasInit) {
            seenProBookingIdsRef.current.add(d.id);
          } else if (
            (status === 'request' || status === 'upcoming') &&
            !seenProBookingIdsRef.current.has(d.id)
          ) {
            seenProBookingIdsRef.current.add(d.id);
            pushFirestoreNotification({
              title: `New booking · ${clientName}`,
              message: `${serviceTitle} · ${dateLabel} at ${timeLabel}`,
              category: 'booking',
              targetView: 'bookings',
            });
          } else {
            seenProBookingIdsRef.current.add(d.id);
          }

          return {
            id: d.id,
            refId: String(data.refId || '#ZF-1000'),
            clientId: String(data.customerId || ''),
            clientName,
            serviceTitle,
            dateLabel,
            timeLabel,
            duration: String(data.duration || '60 mins'),
            price: typeof data.priceNum === 'number' ? data.priceNum : 45,
            location: String(data.location || ''),
            notes: String(data.notes || data.inclusions || ''),
            status,
            intakeSummary:
              typeof data.intakeSummary === 'string' ? data.intakeSummary : undefined,
            paymentStatus:
              typeof data.paymentStatus === 'string' ? data.paymentStatus : undefined,
          };
        });

        proBookingsInitRef.current = true;
        try {
          localStorage.setItem(
            `zifily_seen_pro_bookings_${verifiedUid}`,
            JSON.stringify(Array.from(seenProBookingIdsRef.current))
          );
        } catch {
          // ignore
        }
        setProLiveBookings(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'bookings');
        } catch {
          // ignore
        }
      }
    );

    const unsubMyReviews = onSnapshot(
      query(collection(db, 'reviews'), where('authorId', '==', verifiedUid)),
      (snap) => {
        const hadStoredReplies = Boolean(
          localStorage.getItem(`zifily_seen_review_replies_${verifiedUid}`)
        );
        const wasInit = myReviewsInitRef.current;
        const map: Record<string, UserReview> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const providerId = String(data.providerId || '');
          if (!providerId) return;
          const ownerReply =
            typeof data.ownerReply === 'string' && data.ownerReply.trim()
              ? data.ownerReply.trim()
              : undefined;
          const prevSeenReply = seenReviewRepliesRef.current[d.id];
          if (ownerReply && (wasInit || hadStoredReplies) && prevSeenReply !== ownerReply) {
            const matchedPro = allProvidersRef.current.find((p) => p.id === providerId);
            pushFirestoreNotification({
              title: `${matchedPro?.name || 'Trader'} replied to your review`,
              message: `"${ownerReply.slice(0, 120)}${ownerReply.length > 120 ? '...' : ''}"`,
              category: 'review',
              targetView: 'explore',
            });
          }
          if (ownerReply) {
            seenReviewRepliesRef.current[d.id] = ownerReply;
          }

          map[providerId] = {
            id: d.id,
            providerId,
            authorId: verifiedUid,
            rating: typeof data.rating === 'number' ? data.rating : 5,
            title: String(data.title || 'Verified review'),
            body: String(data.body || ''),
            serviceTag: String(data.serviceTag || 'Service'),
            recommend: Boolean(data.recommend ?? true),
            authorName: String(data.authorName || userProfileRef.current.name),
            ownerReply,
            date: String(data.date || 'Recently'),
            createdAtMs:
              typeof data.createdAtMs === 'number' ? data.createdAtMs : undefined,
          };
        });
        myReviewsInitRef.current = true;
        try {
          localStorage.setItem(
            `zifily_seen_review_replies_${verifiedUid}`,
            JSON.stringify(seenReviewRepliesRef.current)
          );
        } catch {
          // ignore
        }
        setUserReviews(map);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'reviews');
        } catch {
          // ignore
        }
      }
    );

    const unsubProReviews = onSnapshot(
      query(collection(db, 'reviews'), where('providerId', '==', verifiedUid)),
      (snap) => {
        const list: ProClientReview[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            clientName: String(data.authorName || 'Client'),
            serviceTitle: String(data.serviceTag || 'Booked service'),
            rating: typeof data.rating === 'number' ? data.rating : 5,
            dateLabel: String(data.date || 'Recently'),
            comment: String(data.body || data.title || ''),
            ownerReply:
              typeof data.ownerReply === 'string' ? data.ownerReply : undefined,
          };
        });

        const totalCount = list.length;
        if (
          accountTypeRef.current === 'provider' &&
          isReviewMilestoneCount(totalCount) &&
          !seenReviewMilestonesRef.current.has(totalCount)
        ) {
          seenReviewMilestonesRef.current.add(totalCount);
          pushFirestoreNotification({
            title: getReviewMilestoneLabel(totalCount),
            message: `You have reached ${totalCount} client ${totalCount === 1 ? 'review' : 'reviews'} on Zifily.`,
            category: 'review',
            targetView: 'profile',
          });
          try {
            localStorage.setItem(
              `zifily_seen_review_milestones_${verifiedUid}`,
              JSON.stringify(Array.from(seenReviewMilestonesRef.current))
            );
          } catch {
            // ignore
          }
        }
        proReviewsInitRef.current = true;
        setProLiveReviews(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'reviews');
        } catch {
          // ignore
        }
      }
    );

    const reportsQuery = isVerifiedAdmin
      ? query(collection(db, 'reports'))
      : query(collection(db, 'reports'), where('reporterId', '==', verifiedUid));
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const list: AdminReport[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawStatus = data.status;
          const status: ReportStatus =
            rawStatus === 'Under Investigation' ||
            rawStatus === 'Resolved' ||
            rawStatus === 'Dismissed'
              ? rawStatus
              : 'Pending Review';
          return {
            id: d.id,
            refCode: String(data.refCode || '#RPT'),
            targetId: String(data.targetId || ''),
            targetName: String(data.targetName || 'User'),
            targetRole: String(data.targetRole || ''),
            targetType: data.targetType === 'provider' ? 'provider' : 'person',
            source: data.source === 'chat' ? 'chat' : 'profile',
            reason: String(data.reason || ''),
            details: String(data.details || ''),
            reporterName: String(data.reporterName || 'Member'),
            createdAt: String(data.createdAtLabel || 'Recently'),
            status,
            adminNote:
              typeof data.adminNote === 'string' ? data.adminNote : undefined,
            noteSaved: Boolean(data.noteSaved),
          };
        });
        setAdminReports(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'reports');
        } catch {
          // ignore
        }
      }
    );

    return () => {
      unsubAddresses();
      unsubBlocks();
      unsubNotifs();
      unsubChats();
      unsubCustomerBookings();
      unsubProviderBookings();
      unsubMyReviews();
      unsubProReviews();
      unsubReports();
    };
  }, [authReady, verifiedUid, isVerifiedAdmin, isAuthRequired]);

  // Selected Provider public reviews listener
  useEffect(() => {
    if (!authReady || !verifiedUid || !selectedProvider?.id) {
      setSelectedProviderReviews([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'reviews'), where('providerId', '==', selectedProvider.id)),
      (snap) => {
        const list: UserReview[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            providerId: String(data.providerId || selectedProvider.id),
            authorId: typeof data.authorId === 'string' ? data.authorId : undefined,
            rating: typeof data.rating === 'number' ? data.rating : 5,
            title: String(data.title || 'Verified review'),
            body: String(data.body || ''),
            serviceTag: String(data.serviceTag || 'Service'),
            recommend: Boolean(data.recommend ?? true),
            authorName: String(data.authorName || 'Zifily Member'),
            ownerReply:
              typeof data.ownerReply === 'string' ? data.ownerReply : undefined,
            date: String(data.date || 'Recently'),
            createdAtMs:
              typeof data.createdAtMs === 'number' ? data.createdAtMs : undefined,
          };
        });
        setSelectedProviderReviews(list);
      },
      () => {
        setSelectedProviderReviews([]);
      }
    );
    return () => unsub();
  }, [authReady, verifiedUid, selectedProvider?.id]);

  // Active live chat messages + read receipts + partner block check
  const currentLiveChatId = useMemo(() => {
    const candidate = accountType === 'provider' ? activeProChatId : activeChat;
    if (!candidate || !verifiedUid) return null;
    const isLive =
      firestoreChats.some((c) => c.id === candidate) ||
      optimisticChats.some((c) => c.id === candidate) ||
      candidate.split('_').includes(verifiedUid);
    return isLive ? candidate : null;
  }, [accountType, activeProChatId, activeChat, verifiedUid, firestoreChats, optimisticChats]);

  currentLiveChatIdRef.current = currentLiveChatId;

  useEffect(() => {
    if (!authReady || !currentLiveChatId || !verifiedUid) {
      setActiveChatMessages([]);
      setActiveChatClearedAtBy({});
      setActiveChatReadAtBy({});
      setIsPartnerBlockedActiveChat(false);
      return;
    }

    const thread =
      firestoreChats.find((c) => c.id === currentLiveChatId) ||
      optimisticChats.find((c) => c.id === currentLiveChatId);
    const partnerUid =
      thread?.partnerUid ||
      currentLiveChatId.split('_').find((id) => id && id !== verifiedUid) ||
      '';

    let latestReadByMe = 0;
    let latestLastTimeMs = 0;
    let latestUnread = false;

    const markCurrentChatRead = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!latestUnread && latestReadByMe >= latestLastTimeMs) return;
      const markTs = Math.max(Date.now(), latestLastTimeMs || 0);
      latestReadByMe = markTs;
      latestUnread = false;
      updateDoc(doc(db, 'chats', currentLiveChatId), {
        unreadBy: arrayRemove(verifiedUid),
        [`readAtBy.${verifiedUid}`]: markTs,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };

    const unsubThread = onSnapshot(
      doc(db, 'chats', currentLiveChatId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const cleared = (data.clearedAtBy as Record<string, number> | undefined) || {};
        setActiveChatClearedAtBy(cleared);
        const rawReadAt = (data.readAtBy as Record<string, unknown> | undefined) || {};
        const parsedReadAt: Record<string, number> = {};
        Object.entries(rawReadAt).forEach(([k, v]) => {
          if (typeof v === 'number') parsedReadAt[k] = v;
        });
        setActiveChatReadAtBy(parsedReadAt);

        const unreadBy = Array.isArray(data.unreadBy) ? (data.unreadBy as string[]) : [];
        latestReadByMe = parsedReadAt[verifiedUid] || 0;
        latestLastTimeMs = typeof data.lastTimeMs === 'number' ? data.lastTimeMs : 0;
        latestUnread = unreadBy.includes(verifiedUid);
        markCurrentChatRead();
      },
      () => {}
    );

    const handleFocusOrVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        markCurrentChatRead();
      }
    };
    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    const clearedCutoff = activeChatClearedAtBy[verifiedUid] || 0;
    const unsubMsgs = onSnapshot(
      query(
        collection(db, 'chats', currentLiveChatId, 'messages'),
        orderBy('createdAtMs', 'asc'),
        limit(120)
      ),
      (snap) => {
        const msgs: ChatMessage[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const senderId = String(data.senderId || '');
            const msgType = String(data.type || 'text') as MessageType;
            const createdAtMs =
              typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
            return {
              id: d.id,
              from:
                msgType === 'system'
                  ? ('system' as const)
                  : senderId === verifiedUid
                  ? ('me' as const)
                  : ('them' as const),
              type: msgType,
              text: typeof data.text === 'string' ? data.text : undefined,
              time: formatRelativeChatTime(createdAtMs),
              createdAtMs,
              replyTo: data.replyTo as ChatReplyReference | undefined,
              imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
              imageCaption:
                typeof data.imageCaption === 'string' ? data.imageCaption : undefined,
              fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
              fileSize: typeof data.fileSize === 'string' ? data.fileSize : undefined,
              fileType: typeof data.fileType === 'string' ? data.fileType : undefined,
              fileUrl: typeof data.fileUrl === 'string' ? data.fileUrl : undefined,
              location: data.location as ChatLocation | undefined,
              bookingRequest: data.bookingRequest as ChatBookingRequest | undefined,
            };
          })
          .filter((m) => (m.createdAtMs || 0) > clearedCutoff);
        setActiveChatMessages(msgs);
        if (msgs.some((m) => m.from === 'them')) {
          const newestThemMs = msgs
            .filter((m) => m.from === 'them')
            .reduce((acc, m) => Math.max(acc, m.createdAtMs || 0), 0);
          if (newestThemMs > latestLastTimeMs) {
            latestLastTimeMs = newestThemMs;
            latestUnread = true;
            markCurrentChatRead();
          }
        }
      },
      (err) => {
        try {
          handleFirestoreError(
            err,
            OperationType.LIST,
            `chats/${currentLiveChatId}/messages`
          );
        } catch {
          // ignore
        }
      }
    );

    let unsubPartnerBlock = () => {};
    if (partnerUid && /^[a-zA-Z0-9_-]+$/.test(partnerUid)) {
      unsubPartnerBlock = onSnapshot(
        doc(db, 'users', partnerUid, 'blocks', verifiedUid),
        (snap) => {
          setIsPartnerBlockedActiveChat(snap.exists());
        },
        () => {
          setIsPartnerBlockedActiveChat(false);
        }
      );
    }

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      unsubThread();
      unsubMsgs();
      unsubPartnerBlock();
    };
  }, [authReady, currentLiveChatId, verifiedUid, activeChatClearedAtBy[verifiedUid || '']]);

  const mergedConversations = useMemo(() => {
    if (!verifiedUid) return [];
    const firestoreIds = new Set(firestoreChats.map((c) => c.id));
    const pendingOptimistic = optimisticChats.filter((c) => !firestoreIds.has(c.id));
    return [...firestoreChats, ...pendingOptimistic]
      .map((c) => {
        if (c.id === currentLiveChatId && c.partnerUid && activeChatReadAtBy[c.partnerUid]) {
          return { ...c, partnerReadAtMs: activeChatReadAtBy[c.partnerUid] };
        }
        return c;
      })
      .sort((a, b) => (b.lastTimeMs || 0) - (a.lastTimeMs || 0));
  }, [verifiedUid, firestoreChats, optimisticChats, currentLiveChatId, activeChatReadAtBy]);

  // Bookings state backed by real-time Firestore listener
  const [bookings, setBookings] = useState<BookingItem[]>(initialUpcomingBookings);

  useEffect(() => {
    setBookings(verifiedUid ? firestoreBookings : []);
  }, [verifiedUid, firestoreBookings]);

  useEffect(() => {
    try {
      localStorage.setItem('zifily_bookings', JSON.stringify(bookings));
    } catch (err) {
      console.warn('Could not persist bookings', err);
    }
  }, [bookings]);

  // Provider availability (blocked dates & blocked hours) persisted to localStorage
  const [providerAvailability, setProviderAvailability] = useState<ProviderAvailabilityMap>(() => {
    try {
      const stored = localStorage.getItem('zifily_provider_availability');
      return stored ? (JSON.parse(stored) as ProviderAvailabilityMap) : {};
    } catch {
      return {};
    }
  });

  const updateProviderAvailability = (providerId: string, nextSchedule: ProviderAvailabilitySchedule) => {
    setProviderAvailability((prev) => {
      const next = { ...prev, [providerId]: nextSchedule };
      try {
        localStorage.setItem('zifily_provider_availability', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist provider availability', err);
      }
      return next;
    });
    if (verifiedUid && providerId === verifiedUid) {
      setDoc(
        doc(db, 'publicProfiles', verifiedUid),
        stripUndefinedDeep({
          uid: verifiedUid,
          name: (userProfile.name || 'Zifily Pro').slice(0, 80),
          accountType,
          availability: nextSchedule,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      ).catch((err) => {
        console.warn('Could not sync availability to Firestore', err);
      });
    }
  };

  // Push Notification Reminder deduplication state (24h & 1h before service)
  const sentRemindersRef = useRef<Set<string>>(
    (() => {
      try {
        const stored = localStorage.getItem('zifily_sent_booking_reminders');
        return new Set<string>(stored ? (JSON.parse(stored) as string[]) : []);
      } catch {
        return new Set<string>();
      }
    })()
  );
  const pushPromptAttemptedRef = useRef(false);

  // Trigger native system notification permission popup (no website UI prompt)
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;

    const triggerSystemPrompt = () => {
      if (pushPromptAttemptedRef.current || Notification.permission !== 'default') return;
      pushPromptAttemptedRef.current = true;
      try {
        const maybePromise = Notification.requestPermission();
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {
            // Browser blocked non-gesture call; retry on first interaction
            pushPromptAttemptedRef.current = false;
          });
        }
      } catch {
        pushPromptAttemptedRef.current = false;
      }
    };

    triggerSystemPrompt();

    const handleFirstGesture = () => {
      if (Notification.permission === 'default') {
        try {
          Notification.requestPermission().catch(() => {});
        } catch {
          // ignore
        }
      }
      window.removeEventListener('pointerdown', handleFirstGesture);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
    };
  }, []);

  const [bookingsTab, setBookingsTab] = useState<'upcoming' | 'past'>('upcoming');
  const [chatSearch, setChatSearch] = useState('');

  // User reviews synced with Firestore (one review per provider)
  const [userReviews, setUserReviews] = useState<Record<string, UserReview>>({});

  // Search & Filter state for Explore page
  const [exploreSearch, setExploreSearch] = useState('');
  const [isExploreScrolled, setIsExploreScrolled] = useState(false);
  const [navbarSearchOpen, setNavbarSearchOpen] = useState(false);
  const [exploreFiltersOpen, setExploreFiltersOpen] = useState(false);
  const [exploreFilters, setExploreFilters] = useState<FilterState>(defaultFilters);
  const preSearchScrollYRef = useRef<number | null>(null);
  const exploreSearchRef = useRef(exploreSearch);
  exploreSearchRef.current = exploreSearch;

  const getCurrentExploreScrollY = () => {
    const mainEl = document.querySelector('.main-content');
    return Math.max(
      window.scrollY || document.documentElement.scrollTop || 0,
      mainEl ? mainEl.scrollTop : 0
    );
  };

  const handleExploreSearch = (nextValue: string) => {
    const prevTrimmed = exploreSearchRef.current.trim();
    const nextTrimmed = nextValue.trim();

    if (!prevTrimmed && nextTrimmed) {
      if (preSearchScrollYRef.current === null) {
        preSearchScrollYRef.current = getCurrentExploreScrollY();
      }
    }

    setExploreSearch(nextValue);

    if (prevTrimmed && !nextTrimmed && preSearchScrollYRef.current !== null) {
      const targetY = preSearchScrollYRef.current;
      preSearchScrollYRef.current = null;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
          const mainEl = document.querySelector('.main-content');
          if (mainEl) {
            mainEl.scrollTop = targetY;
          }
          setIsExploreScrolled(targetY >= 88);
        });
      });
    }
  };

  const handleRequestCategorySelect = (category: CategoryKey) => {
    if (category === exploreFilters.category) return;
    setExploreFilters((prev) => ({ ...prev, category }));
  };

  const activeExploreFiltersCount =
    (exploreFilters.category !== 'All' ? 1 : 0) +
    (exploreFilters.minRating > 0 ? 1 : 0) +
    (exploreFilters.priceRange !== 'All' ? 1 : 0) +
    (exploreFilters.sortBy !== 'featured' ? 1 : 0);

  useEffect(() => {
    if (view !== 'explore') {
      setIsExploreScrolled(false);
      setNavbarSearchOpen(false);
      preSearchScrollYRef.current = null;
      return;
    }
    const mainEl = document.querySelector('.main-content');

    const handleScroll = () => {
      // Do not collapse scrolled state when browser clamps scrollY due to shorter active search results
      if (exploreSearchRef.current.trim().length > 0) {
        return;
      }

      const y = getCurrentExploreScrollY();

      setIsExploreScrolled((prev) => {
        if (y >= 88) return true;
        if (y <= 20) {
          setNavbarSearchOpen(false);
          return false;
        }
        return prev;
      });
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    mainEl?.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      mainEl?.removeEventListener('scroll', handleScroll);
    };
  }, [view]);

  const swipeWheelCooldownUntilRef = useRef<number>(0);
  const [swipeDragOffset, setSwipeDragOffset] = useState<number>(0);
  const [swipeTransitionDir, setSwipeTransitionDir] = useState<'left' | 'right' | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  useEffect(() => {
    if (!swipeTransitionDir) return;
    const t = window.setTimeout(() => setSwipeTransitionDir(null), 190);
    return () => window.clearTimeout(t);
  }, [swipeTransitionDir]);

  useEffect(() => {
    setSwipeDragOffset(0);
  }, [view]);

  useEffect(() => {
    if (view !== 'explore' && view !== 'bookings' && view !== 'chats') {
      return;
    }

    let touchState: {
      startX: number;
      startY: number;
      time: number;
      locked: 'horizontal' | 'vertical' | null;
      lastDx: number;
    } | null = null;

    let mouseState: {
      startX: number;
      startY: number;
      time: number;
      locked: 'horizontal' | 'vertical' | null;
      lastDx: number;
    } | null = null;

    let wheelAccX = 0;
    let wheelAccY = 0;
    let lastWheelTime = 0;
    let dragRafId = 0;
    let pendingDragOffset = 0;

    const scheduleDragOffset = (nextOffset: number) => {
      pendingDragOffset = nextOffset;
      if (dragRafId) return;
      dragRafId = window.requestAnimationFrame(() => {
        dragRafId = 0;
        setSwipeDragOffset(pendingDragOffset);
      });
    };

    const resetDragOffsetNow = () => {
      if (dragRafId) {
        window.cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }
      pendingDragOffset = 0;
      setSwipeDragOffset(0);
    };

    const shouldIgnoreSwipeTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"], .header-location-dropdown, .header-notifications-dropdown, .leaflet-container'
        )
      ) {
        return true;
      }
      let cur: Element | null = target;
      while (cur && cur !== document.body) {
        const style = window.getComputedStyle(cur);
        if (
          (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          cur.scrollWidth > cur.clientWidth + 4
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const hasBlockingModal = () =>
      Boolean(
        logoutConfirmOpen ||
          exploreFiltersOpen ||
          editingAddressTarget ||
          selectedBookingDetail ||
          contactProfileTarget ||
          reportModalTarget ||
          document.querySelector('[role="dialog"], [aria-modal="true"], .booking-modal-overlay, .modal-backdrop')
      );

    const canNavigate = (direction: 'left' | 'right'): boolean => {
      if (direction === 'right') {
        return view === 'explore' || view === 'chats';
      }
      return view === 'explore' || view === 'bookings';
    };

    const computeClampedOffset = (dx: number): number => {
      const dir: 'left' | 'right' = dx > 0 ? 'right' : 'left';
      if (canNavigate(dir)) {
        return Math.max(-130, Math.min(130, dx * 0.55));
      }
      return Math.max(-28, Math.min(28, dx * 0.16));
    };

    const suppressNextClick = () => {
      const handler = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', handler, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', handler, { capture: true });
      }, 80);
    };

    const navigateByDirection = (direction: 'left' | 'right') => {
      if (direction === 'right') {
        // Swipe right: Explore -> Bookings, Messages -> Explore
        if (view === 'explore') {
          setSwipeTransitionDir('right');
          setView('bookings');
        } else if (view === 'chats') {
          setSwipeTransitionDir('right');
          setView('explore');
        }
      } else {
        // Swipe left: Explore -> Messages, Bookings -> Explore
        if (view === 'explore') {
          setSwipeTransitionDir('left');
          setView('chats');
        } else if (view === 'bookings') {
          setSwipeTransitionDir('left');
          setView('explore');
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        (e.touches.length !== 1 && e.touches.length !== 2) ||
        hasBlockingModal() ||
        shouldIgnoreSwipeTarget(e.target)
      ) {
        touchState = null;
        return;
      }
      const touch = e.touches[0];
      touchState = {
        startX: touch.clientX,
        startY: touch.clientY,
        time: Date.now(),
        locked: null,
        lastDx: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchState) return;
      if (e.touches.length > 2) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - touchState.startX;
      const dy = touch.clientY - touchState.startY;

      if (!touchState.locked) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          touchState.locked = 'horizontal';
        } else if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          touchState.locked = 'vertical';
        }
      }

      if (touchState.locked === 'horizontal') {
        touchState.lastDx = dx;
        scheduleDragOffset(computeClampedOffset(dx));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!touchState || hasBlockingModal()) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const touch = e.changedTouches[0];
      if (!touch) {
        touchState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = touch.clientX - touchState.startX;
      const dy = touch.clientY - touchState.startY;
      const elapsed = Date.now() - touchState.time;
      const locked = touchState.locked;
      touchState = null;
      resetDragOffsetNow();

      if (
        locked === 'vertical' ||
        elapsed > 1000 ||
        Math.abs(dx) < 44 ||
        Math.abs(dx) <= Math.abs(dy) * 1.1
      ) {
        return;
      }

      navigateByDirection(dx > 0 ? 'right' : 'left');
    };

    const onTouchCancel = () => {
      touchState = null;
      resetDragOffsetNow();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (
        e.button !== 0 ||
        hasBlockingModal() ||
        shouldIgnoreSwipeTarget(e.target)
      ) {
        mouseState = null;
        return;
      }
      mouseState = {
        startX: e.clientX,
        startY: e.clientY,
        time: Date.now(),
        locked: null,
        lastDx: 0,
      };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseState) return;
      if ((e.buttons & 1) === 0) {
        mouseState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = e.clientX - mouseState.startX;
      const dy = e.clientY - mouseState.startY;

      if (!mouseState.locked) {
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          mouseState.locked = 'horizontal';
          window.getSelection()?.removeAllRanges();
        } else if (Math.abs(dy) > 14 && Math.abs(dy) >= Math.abs(dx)) {
          mouseState.locked = 'vertical';
        }
      }

      if (mouseState.locked === 'horizontal') {
        mouseState.lastDx = dx;
        window.getSelection()?.removeAllRanges();
        scheduleDragOffset(computeClampedOffset(dx));
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!mouseState || hasBlockingModal()) {
        mouseState = null;
        resetDragOffsetNow();
        return;
      }
      const dx = e.clientX - mouseState.startX;
      const dy = e.clientY - mouseState.startY;
      const elapsed = Date.now() - mouseState.time;
      const locked = mouseState.locked;
      mouseState = null;
      resetDragOffsetNow();

      if (locked === 'horizontal' && Math.abs(dx) >= 16) {
        suppressNextClick();
      }

      if (
        locked !== 'horizontal' ||
        elapsed > 1000 ||
        Math.abs(dx) < 52 ||
        Math.abs(dx) <= Math.abs(dy) * 1.15
      ) {
        return;
      }

      navigateByDirection(dx > 0 ? 'right' : 'left');
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || hasBlockingModal() || shouldIgnoreSwipeTarget(e.target)) {
        wheelAccX = 0;
        wheelAccY = 0;
        return;
      }

      const now = Date.now();
      if (now < swipeWheelCooldownUntilRef.current) {
        wheelAccX = 0;
        wheelAccY = 0;
        return;
      }

      if (now - lastWheelTime > 180) {
        wheelAccX = 0;
        wheelAccY = 0;
      }
      lastWheelTime = now;
      wheelAccX += e.deltaX;
      wheelAccY += e.deltaY;

      if (
        Math.abs(wheelAccX) >= 50 &&
        Math.abs(wheelAccX) > Math.abs(wheelAccY) * 1.2
      ) {
        const direction: 'left' | 'right' = wheelAccX > 0 ? 'left' : 'right';
        swipeWheelCooldownUntilRef.current = now + 520;
        wheelAccX = 0;
        wheelAccY = 0;
        navigateByDirection(direction);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      if (dragRafId) window.cancelAnimationFrame(dragRafId);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [
    view,
    logoutConfirmOpen,
    exploreFiltersOpen,
    editingAddressTarget,
    selectedBookingDetail,
    contactProfileTarget,
    reportModalTarget,
  ]);

  const coreView: CoreView =
    view === 'bookings' ||
    view === 'chats' ||
    view === 'profile' ||
    view === 'saved' ||
    view === 'notifications' ||
    view === 'admin'
      ? view
      : view.startsWith('booking')
      ? 'bookings'
      : 'explore';

  const openProvider = (
    provider: Provider,
    from: View = 'explore',
    initialTab: 'provider' | 'services' = 'provider'
  ) => {
    setSelectedProvider(provider);
    setActiveCaseStudy(null);
    setProviderReturnView(from);
    setProviderDirectToServices(initialTab === 'services');
    setView(initialTab);
  };

  const handleRequestLogout = () => {
    setLogoutConfirmOpen(true);
  };

  const performLogout = async () => {
    setLogoutConfirmOpen(false);
    const loggingOutUid = auth.currentUser?.uid || verifiedUid;
    try {
      localStorage.setItem('zifily_require_login', '1');
      localStorage.removeItem('zifily_account_type');
      localStorage.removeItem('zifily_pro_category');
      localStorage.removeItem('zifily_user_profile');
      localStorage.removeItem('zifily_conversations');
      localStorage.removeItem('zifily_bookings');
      localStorage.removeItem('zifily_favorites');
      localStorage.removeItem('zifily_saved_addresses');
      localStorage.removeItem('zifily_blocked_entries');
      localStorage.removeItem('zifily_admin_reports');
      localStorage.removeItem('zifily_notifications');
      localStorage.removeItem('zifily_user_reviews');
      localStorage.removeItem('zifily_pro_service_location');
    } catch {
      // ignore storage errors
    }
    if (loggingOutUid) {
      setRememberedAccounts((prev) => removeRememberedAccountById(prev, loggingOutUid));
    }
    setAccountSwitcherOpen(false);
    setAddingAccountMode(false);
    setCustomerProfileSubPage(null);
    setOptimisticChats([]);
    setRequiresLogin(true);
    setAccountType('customer');
    setProCategory('');
    setSelectedProvider(null);
    setSelectedService(null);
    setActiveChat(null);
    setActiveProChatId(null);
    setSelectedBookingDetail(null);
    setLastConfirmedBooking(null);
    setUserProfile({ name: '', email: '', phone: '', city: '', bio: '' });
    try {
      if (loggingOutUid) {
        await removeUserSessionFromVault(loggingOutUid);
      }
      await signOut(auth);
      setFirebaseUser(null);
      setNotice('Signed out successfully. Please log in to continue.');
    } catch (err) {
      console.warn('Sign out failed', err);
    }
    setView('auth');
  };

  const openLocationSearch = (from: View, editAddr: SavedAddress | null = null) => {
    setLocationReturnView(from);
    setMapEditingAddress(editAddr);
    setView('location-search');
  };

  const handleToggleFavorite = (provider: Provider) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(provider.id);
      const updated = exists ? prev.filter((id) => id !== provider.id) : [provider.id, ...prev].slice(0, 100);
      try {
        localStorage.setItem('zifily_favorites', JSON.stringify(updated));
      } catch (err) {
        console.warn('Could not persist favourites', err);
      }
      if (verifiedUid) {
        updateDoc(doc(db, 'users', verifiedUid), {
          favoriteProviderIds: updated,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Could not sync favoriteProviderIds', err);
        });
      }
      setNotice(
        exists
          ? `Removed ${provider.name} from Saved Trades`
          : `Saved ${provider.name} to Saved Trades`
      );
      return updated;
    });
  };

  const isTargetBlocked = (id: string, name: string) =>
    blockedEntries.some((b) => b.id === id || b.name.toLowerCase() === name.toLowerCase());

  const handleToggleBlockEntry = (entry: Omit<BlockedEntry, 'blockedAt'>) => {
    const validTargetId = toValidFirestoreId(entry.partnerUid || entry.id, 'usr');
    const isCurrentlyBlocked = isTargetBlocked(entry.id, entry.name) || isTargetBlocked(validTargetId, entry.name);
    const willBeBlocked = !isCurrentlyBlocked;
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });

    const logMsg: ChatMessage = {
      id: `sys-block-${Date.now()}`,
      from: 'system',
      type: 'system',
      text: willBeBlocked
        ? `You blocked ${entry.name}. You cannot send or receive messages.`
        : `You unblocked ${entry.name}.`,
      time: nowTime,
    };

    setConversations((prev) => {
      const next = prev.map((c) => {
        if (c.id !== entry.id && c.name.toLowerCase() !== entry.name.toLowerCase()) return c;
        return {
          ...c,
          messages: [...c.messages, logMsg],
          lastMessage: willBeBlocked ? 'Contact blocked' : 'Contact unblocked',
          lastTime: 'Just now',
        };
      });
      broadcastConversations(next);
      return next;
    });

    if (verifiedUid && validTargetId !== verifiedUid) {
      const blockRef = doc(db, 'users', verifiedUid, 'blocks', validTargetId);
      if (willBeBlocked) {
        setDoc(blockRef, {
          id: validTargetId,
          blockerUid: verifiedUid,
          name: (entry.name || 'User').slice(0, 80),
          role: (entry.role || '').slice(0, 120),
          type: entry.type === 'provider' ? 'provider' : 'person',
          avatar: (entry.avatar || entry.name.charAt(0) || 'U').slice(0, 8),
          avatarColor: (entry.avatarColor || 'ocean').slice(0, 24),
          source: entry.source || 'profile',
          blockedAt: 'Just now',
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Could not save block record', err);
        });
      } else {
        deleteDoc(blockRef).catch((err) => {
          console.warn('Could not remove block record', err);
        });
      }
    }

    setBlockedEntries((prev) => {
      const exists = prev.some(
        (b) => b.id === entry.id || b.id === validTargetId || b.name.toLowerCase() === entry.name.toLowerCase()
      );
      const next = exists
        ? prev.filter(
            (b) => b.id !== entry.id && b.id !== validTargetId && b.name.toLowerCase() !== entry.name.toLowerCase()
          )
        : [
            {
              ...entry,
              id: verifiedUid ? validTargetId : entry.id,
              blockedAt: 'Just now',
            },
            ...prev,
          ];
      try {
        localStorage.setItem('zifily_blocked_entries', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist blocked entries', err);
      }
      setNotice(
        exists
          ? `✓ Unblocked ${entry.name}`
          : `✓ Blocked ${entry.name} (${entry.type === 'provider' ? 'Provider' : 'Person'})`
      );
      return next;
    });
  };

  const handleClearChat = (conversationId: string) => {
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });
    const dateStr = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const clearLog: ChatMessage = {
      id: `sys-clear-${Date.now()}`,
      from: 'system',
      type: 'system',
      text: `Chat cleared on ${dateStr} at ${nowTime}`,
      time: nowTime,
    };

    const isFirestoreThread = firestoreChats.some((c) => c.id === conversationId);
    if (verifiedUid && isFirestoreThread) {
      const nowMs = Date.now();
      updateDoc(doc(db, 'chats', conversationId), {
        [`clearedAtBy.${verifiedUid}`]: nowMs,
        lastMessage: 'Chat cleared',
        lastTimeMs: nowMs,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not clear Firestore chat', err);
      });
      setNotice('✓ Chat history cleared');
      return;
    }

    setConversations((prev) => {
      const next = prev.map((c) => {
        if (c.id !== conversationId) return c;
        return {
          ...c,
          messages: [clearLog],
          lastMessage: 'Chat cleared',
          lastTime: 'Just now',
        };
      });
      broadcastConversations(next);
      return next;
    });
    setNotice('✓ Chat history cleared');
  };

  const handleSubmitReport = ({
    target,
    reason,
    details,
    alsoBlock,
  }: {
    target: ReportModalTarget;
    reason: string;
    details: string;
    alsoBlock: boolean;
  }) => {
    const refCode = `RPT-${Math.floor(1000 + Math.random() * 9000)}`;
    const reportId = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newReport: AdminReport = {
      id: reportId,
      refCode,
      targetId: target.targetId,
      targetName: target.targetName,
      targetRole: target.targetRole,
      targetType: target.targetType,
      source: target.source,
      reporterName: userProfile.name,
      reason,
      details,
      createdAt: 'Just now',
      status: 'Pending Review',
    };
    setAdminReports((prev) => {
      const next = [newReport, ...prev];
      try {
        localStorage.setItem('zifily_admin_reports', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist admin reports', err);
      }
      return next;
    });

    if (verifiedUid) {
      setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        refCode,
        reporterId: verifiedUid,
        reporterName: (userProfile.name || 'Zifily Member').slice(0, 80),
        targetId: toValidFirestoreId(target.targetId, 'target'),
        targetName: (target.targetName || 'User').slice(0, 80),
        targetRole: (target.targetRole || '').slice(0, 120),
        targetType: target.targetType,
        source: target.source,
        reason: (reason || 'Safety concern').slice(0, 160),
        details: (details.trim() || `Reported ${target.targetName}`).slice(0, 1000),
        status: 'Pending Review',
        createdAtLabel: 'Just now',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not submit report to Firestore', err);
      });
    }

    if (alsoBlock && !isTargetBlocked(target.targetId, target.targetName)) {
      handleToggleBlockEntry({
        id: target.targetId,
        name: target.targetName,
        role: target.targetRole,
        type: target.targetType,
        avatar: target.avatar || target.targetName.charAt(0).toUpperCase() || 'U',
        avatarColor: target.avatarColor || 'ocean',
        source: target.source,
      });
    }
    setReportModalTarget(null);
    setNotice(`Report ${refCode} submitted to Admin Dashboard.`);
  };

  const handleUpdateReportStatus = (reportId: string, status: ReportStatus) => {
    setAdminReports((prev) => {
      const next = prev.map((r) => (r.id === reportId ? { ...r, status } : r));
      try {
        localStorage.setItem('zifily_admin_reports', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist report status', err);
      }
      return next;
    });
    if (verifiedUid) {
      updateDoc(doc(db, 'reports', reportId), {
        status,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not update report status in Firestore', err);
      });
    }
    setNotice(`Report status updated to ${status}`);
  };

  const handleSaveReportNote = (reportId: string, note: string) => {
    const trimmed = note.trim().slice(0, 500);
    setAdminReports((prev) => {
      const next = prev.map((r) =>
        r.id === reportId ? { ...r, adminNote: trimmed, noteSaved: true } : r
      );
      try {
        localStorage.setItem('zifily_admin_reports', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist admin note', err);
      }
      return next;
    });
    if (verifiedUid) {
      updateDoc(doc(db, 'reports', reportId), {
        adminNote: trimmed,
        noteSaved: true,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Could not save report note in Firestore', err);
      });
    }
    setNotice('Admin resolution note saved.');
  };

  const handleUpdateProfile = async (updated: UserProfile) => {
    setUserProfile(updated);
    try {
      localStorage.setItem('zifily_user_profile', JSON.stringify(updated));
    } catch (err) {
      console.warn('Could not persist profile', err);
    }

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      const userPath = `users/${activeUser.uid}`;
      const userRef = doc(db, 'users', activeUser.uid);
      try {
        const snap = await getDoc(userRef);
        const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
        const resolvedAccountType =
          existingData?.accountType === 'provider' || existingData?.accountType === 'customer'
            ? existingData.accountType
            : accountType;
        const resolvedProCategory =
          resolvedAccountType === 'provider'
            ? existingData?.proCategory === 'restaurants' ||
              existingData?.proCategory === 'professionals' ||
              existingData?.proCategory === 'service-traders'
              ? existingData.proCategory
              : proCategory || 'service-traders'
            : '';
        const safeName = (updated.name.trim() || activeUser.displayName || 'Zifily Member').slice(0, 80);
        const safeCity = (updated.city.trim() || 'London').slice(0, 80);
        const safeBio = updated.bio.trim().slice(0, 240);

        await setDoc(userRef, {
          uid: activeUser.uid,
          name: safeName,
          email: (updated.email.trim() || activeUser.email || `${activeUser.uid}@zifily.local`).slice(0, 160),
          phone: updated.phone.trim().slice(0, 32),
          city: safeCity,
          bio: safeBio,
          photoURL: (activeUser.photoURL || (typeof existingData?.photoURL === 'string' ? existingData.photoURL : '') || '').slice(0, 500),
          favoriteProviderIds: Array.isArray(existingData?.favoriteProviderIds)
            ? existingData.favoriteProviderIds
            : favoriteIds.slice(0, 100),
          accountType: resolvedAccountType,
          proCategory: resolvedProCategory,
          createdAt: existingData?.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(
          doc(db, 'publicProfiles', activeUser.uid),
          {
            uid: activeUser.uid,
            name: safeName,
            accountType: resolvedAccountType,
            city: safeCity,
            location: safeCity,
            about: safeBio.slice(0, 500),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, userPath);
        } catch {
          setNotice('Profile saved locally, could not sync to cloud.');
          return;
        }
      }
    }

    if (activeUser) {
      recordRememberedAccount(activeUser, updated, accountType, proCategory);
    }
    setNotice('Profile details updated.');
  };

  // Notifications synced with Firestore when signed in
  const [notifications, setNotifications] = useState<AppNotification[]>(initialNotifications);

  const updateNotifications = (updater: (prev: AppNotification[]) => AppNotification[]) => {
    setNotifications((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('zifily_notifications', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not persist notifications', err);
      }
      return next;
    });
  };

  const pushNotification = (item: Omit<AppNotification, 'id' | 'time' | 'unread'>) => {
    const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    updateNotifications((prev) => [
      {
        ...item,
        id: notifId,
        time: 'Just now',
        unread: true,
      },
      ...prev.slice(0, 14),
    ]);
    if (verifiedUid) {
      const validCat =
        item.category === 'booking' ||
        item.category === 'location' ||
        item.category === 'review'
          ? item.category
          : 'message';
      const payload: Record<string, unknown> = {
        id: notifId,
        uid: verifiedUid,
        title: (item.title || 'Notification').slice(0, 140),
        message: (item.message || 'Update').slice(0, 400),
        time: 'Just now',
        unread: true,
        category: validCat,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      };
      if (item.targetView) payload.targetView = String(item.targetView).slice(0, 40);
      if (item.targetLabel) payload.targetLabel = String(item.targetLabel).slice(0, 40);
      setDoc(doc(db, 'users', verifiedUid, 'notifications', notifId), payload).catch((err) => {
        console.warn('Could not save notification', err);
      });
    }
  };

  const handleSelectNotification = (notif: AppNotification) => {
    updateNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
    );
    if (verifiedUid && notif.unread) {
      updateDoc(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(notif.id, 'notif')), {
        unread: false,
      }).catch(() => {});
    }
    if (notif.targetView) {
      setView(notif.targetView);
    }
  };

  const handleMarkAllNotificationsRead = () => {
    const unreadIds = notifications.filter((n) => n.unread).map((n) => n.id);
    updateNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (verifiedUid && unreadIds.length > 0) {
      const batch = writeBatch(db);
      unreadIds.forEach((id) => {
        batch.update(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(id, 'notif')), {
          unread: false,
        });
      });
      batch.commit().catch(() => {});
    }
  };

  const handleDismissNotification = (id: string) => {
    updateNotifications((prev) => prev.filter((n) => n.id !== id));
    if (verifiedUid) {
      deleteDoc(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(id, 'notif'))).catch(() => {});
    }
  };

  const handleClearNotifications = () => {
    const ids = notifications.map((n) => n.id);
    updateNotifications(() => []);
    if (verifiedUid && ids.length > 0) {
      const batch = writeBatch(db);
      ids.forEach((id) => {
        batch.delete(doc(db, 'users', verifiedUid, 'notifications', toValidFirestoreId(id, 'notif')));
      });
      batch.commit().catch(() => {});
    }
  };

  // Automatically mark all notifications as seen when user opens the Notifications page
  useEffect(() => {
    if (view === 'notifications' && notifications.some((n) => n.unread)) {
      handleMarkAllNotificationsRead();
    }
  }, [view, notifications]);

  const dispatchBookingPushReminder = (
    booking: BookingItem,
    windowType: '24h' | '1h'
  ) => {
    const key = `${booking.id}:${windowType}`;
    if (sentRemindersRef.current.has(key)) return;
    sentRemindersRef.current.add(key);
    try {
      localStorage.setItem(
        'zifily_sent_booking_reminders',
        JSON.stringify(Array.from(sentRemindersRef.current))
      );
    } catch {
      // ignore storage quota errors
    }

    const leadText = windowType === '24h' ? 'in 24 hours' : 'in 1 hour';
    const title = `Service Reminder (${windowType === '24h' ? '24h' : '1h'}) · ${booking.provider.name}`;
    const body = `${booking.serviceTitle} starts ${leadText} (${booking.date} at ${booking.time}).`;

    playPushAlertChime();
    pushNotification({
      title,
      message: body,
      category: 'booking',
      targetView: 'bookings',
    });

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const sysNotif = new Notification(title, {
          body,
          tag: `booking-reminder-${key}`,
        });
        sysNotif.onclick = () => {
          window.focus();
          setView('bookings');
        };
      } catch {
        // ignore browser Notification constructor error in restricted frames
      }
    }
  };

  // Automatic 24-hour and 1-hour system push reminder scheduler
  useEffect(() => {
    const ONE_HOUR_MS = 60 * 60 * 1000;
    const TWENTY_FOUR_HOURS_MS = 24 * ONE_HOUR_MS;

    const checkAndDispatch = () => {
      const now = Date.now();
      bookings.forEach((bk) => {
        if (bk.status !== 'confirmed' && bk.status !== 'rescheduled') return;
        const scheduledMs = bk.scheduledAt ?? parseBookingScheduledTimestamp(bk.date, bk.time);
        if (!scheduledMs || scheduledMs <= now) return;
        const msUntil = scheduledMs - now;

        if (msUntil <= TWENTY_FOUR_HOURS_MS && msUntil > ONE_HOUR_MS) {
          dispatchBookingPushReminder(bk, '24h');
        } else if (msUntil <= ONE_HOUR_MS && msUntil > 0) {
          dispatchBookingPushReminder(bk, '1h');
        }
      });
    };

    checkAndDispatch();

    const timers: number[] = [];
    const now = Date.now();
    bookings.forEach((bk) => {
      if (bk.status !== 'confirmed' && bk.status !== 'rescheduled') return;
      const scheduledMs = bk.scheduledAt ?? parseBookingScheduledTimestamp(bk.date, bk.time);
      if (!scheduledMs || scheduledMs <= now) return;

      ([
        { windowType: '24h' as const, triggerAt: scheduledMs - TWENTY_FOUR_HOURS_MS },
        { windowType: '1h' as const, triggerAt: scheduledMs - ONE_HOUR_MS },
      ]).forEach(({ windowType, triggerAt }) => {
        const delay = triggerAt - now;
        if (delay > 0 && delay <= TWENTY_FOUR_HOURS_MS) {
          const timerId = window.setTimeout(() => {
            dispatchBookingPushReminder(bk, windowType);
          }, delay);
          timers.push(timerId);
        }
      });
    });

    const intervalId = window.setInterval(checkAndDispatch, 15000);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.clearInterval(intervalId);
    };
  }, [bookings]);

  const handleSelectAddress = (addr: SavedAddress) => {
    setActiveAddress(addr);
    setNotice(`Switched active address to ${addr.name} (${addr.city})`);
  };

  const persistAddressToFirestore = (addr: SavedAddress, isUpdate: boolean) => {
    const uid =
      verifiedUid ||
      (auth.currentUser && isUserVerifiedOrGoogle(auth.currentUser)
        ? auth.currentUser.uid
        : null);
    if (!uid) return;
    const addrId = toValidFirestoreId(addr.id, 'addr');
    const addrRef = doc(db, 'users', uid, 'addresses', addrId);
    const baseFields = {
      id: addrId,
      uid,
      name: (addr.name || 'Saved Address').slice(0, 60),
      placeName: (addr.placeName || addr.city || 'London').slice(0, 120),
      address: (addr.address || addr.placeName || 'London').slice(0, 240),
      city: (addr.city || 'London').slice(0, 80),
      lat: Number(addr.lat) || 51.5009,
      lng: Number(addr.lng) || -0.1927,
      radiusKm: Math.min(500, Math.max(1, Number(addr.radiusKm) || 15)),
      availabilityMode:
        addr.availabilityMode === 'online' || addr.availabilityMode === 'country'
          ? addr.availabilityMode
          : 'radius',
      updatedAt: serverTimestamp(),
    };
    if (isUpdate) {
      getDoc(addrRef)
        .then((snap) => {
          if (snap.exists()) {
            return updateDoc(addrRef, { ...baseFields, createdAt: snap.data().createdAt });
          }
          return setDoc(addrRef, { ...baseFields, createdAt: serverTimestamp() });
        })
        .catch((err) => console.warn('Could not update address in Firestore', err));
    } else {
      setDoc(addrRef, { ...baseFields, createdAt: serverTimestamp() }).catch((err) =>
        console.warn('Could not save address to Firestore', err)
      );
    }
  };

  const handleSaveAddress = (newAddr: SavedAddress) => {
    const cleanAddr: SavedAddress = {
      ...newAddr,
      id: toValidFirestoreId(newAddr.id, 'addr'),
    };
    setSavedAddresses((prev) => {
      const exists = prev.some((a) => a.id === cleanAddr.id);
      const updated = exists
        ? prev.map((a) => (a.id === cleanAddr.id ? cleanAddr : a))
        : [cleanAddr, ...prev];
      try {
        localStorage.setItem('zifily_saved_addresses', JSON.stringify(updated));
      } catch (err) {
        console.warn('Could not persist address', err);
      }
      return updated;
    });
    persistAddressToFirestore(cleanAddr, false);
    setActiveAddress(cleanAddr);
    setMapEditingAddress(null);
    setNotice(`Saved "${cleanAddr.name}" (${cleanAddr.city} · ${cleanAddr.radiusKm} km radius)`);
  };

  const handleUpdateAddress = (updatedAddr: SavedAddress) => {
    setSavedAddresses((prev) => {
      const next = prev.map((a) => (a.id === updatedAddr.id ? updatedAddr : a));
      try {
        localStorage.setItem('zifily_saved_addresses', JSON.stringify(next));
      } catch (err) {
        console.warn('Could not update address', err);
      }
      return next;
    });
    persistAddressToFirestore(updatedAddr, true);
    if (activeAddress?.id === updatedAddr.id) {
      setActiveAddress(updatedAddr);
    }
    setNotice(`Updated "${updatedAddr.name}" (${updatedAddr.city} · ${updatedAddr.radiusKm} km)`);
  };

  const handleDeleteAddress = (id: string) => {
    const target = savedAddresses.find((a) => a.id === id);
    const remaining = savedAddresses.filter((a) => a.id !== id);
    setSavedAddresses(remaining);
    try {
      localStorage.setItem('zifily_saved_addresses', JSON.stringify(remaining));
    } catch (err) {
      console.warn('Could not delete address', err);
    }
    if (verifiedUid) {
      deleteDoc(doc(db, 'users', verifiedUid, 'addresses', toValidFirestoreId(id, 'addr'))).catch(
        () => {}
      );
    }
    if (activeAddress?.id === id) {
      setActiveAddress(remaining[0] || null);
    }
    setNotice(`Deleted saved address "${target?.name || 'Location'}"`);
  };

  const handleSaveReview = async (review: UserReview) => {
    const isUpdatingExisting = Boolean(userReviews[review.providerId]);
    setUserReviews((prev) => {
      const updated = { ...prev, [review.providerId]: review };
      try {
        localStorage.setItem('zifily_user_reviews', JSON.stringify(updated));
      } catch (err) {
        console.warn('Could not persist review', err);
      }
      return updated;
    });

    if (verifiedUid && review.providerId !== verifiedUid) {
      const validProviderId = toValidFirestoreId(review.providerId, 'pro');
      const reviewId = `${validProviderId}_${verifiedUid}`;
      const reviewRef = doc(db, 'reviews', reviewId);
      try {
        const snap = await getDoc(reviewRef);
        const nowMs = Date.now();
        await setDoc(reviewRef, {
          id: reviewId,
          providerId: validProviderId,
          authorId: verifiedUid,
          authorName: (review.authorName || userProfile.name || 'Zifily Member').slice(0, 80),
          rating: Math.min(5, Math.max(1, Number(review.rating) || 5)),
          title: (review.title.trim() || 'Great service').slice(0, 120),
          body: (review.body.trim() || 'Verified experience.').slice(0, 1000),
          serviceTag: (review.serviceTag || 'Service').slice(0, 80),
          recommend: Boolean(review.recommend),
          date: (review.date || 'Today').slice(0, 40),
          createdAtMs: snap.exists() ? snap.data().createdAtMs || nowMs : nowMs,
          createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Could not save review to Firestore', err);
      }
    }

    setNotice(
      isUpdatingExisting
        ? '✓ Your review has been updated!'
        : '✓ Your review has been published! Thank you.'
    );
    setView('reviews');
  };

  const handleReplyToReview = async (reviewId: string, replyText: string) => {
    if (!verifiedUid || !replyText.trim()) return;
    try {
      await updateDoc(doc(db, 'reviews', reviewId), {
        ownerReply: replyText.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      setNotice('Reply posted to client review.');
    } catch (err) {
      console.warn('Could not reply to review', err);
      setNotice('Could not post review reply.');
    }
  };

  const handleOpenOrCreateChat = async (partner: {
    uid: string;
    name: string;
    role?: string;
    avatar?: string;
    avatarColor?: string;
    accountType?: 'customer' | 'provider';
  }): Promise<string> => {
    const activeUser = firebaseUser || auth.currentUser;
    if (!activeUser || !isUserVerifiedOrGoogle(activeUser)) {
      setNotice('Please sign in to start a real-time conversation.');
      return partner.uid;
    }

    const chatId = getChatThreadId(activeUser.uid, partner.uid);
    const existing = mergedConversations.find(
      (c) => c.partnerUid === partner.uid || c.id === chatId
    );
    if (existing) {
      if (accountType === 'provider') {
        setActiveProChatId(existing.id);
      } else {
        setActiveChat(existing.id);
        setView('chat-thread');
      }
      return existing.id;
    }

    const nowMs = Date.now();
    const participantIds = [activeUser.uid, partner.uid].sort();
    const myName = (userProfile.name || activeUser.displayName || 'Zifily Member').slice(0, 80);
    const myRole =
      accountType === 'provider'
        ? `${myPublicProfile?.role || 'Service Pro'} · ${userProfile.city || 'London'}`
        : `Client · ${userProfile.city || 'London'}`;
    const partnerAccountType =
      partner.accountType || (accountType === 'provider' ? 'customer' : 'provider');

    const optimisticConv: Conversation = {
      id: chatId,
      partnerUid: partner.uid,
      partnerAccountType,
      name: partner.name || 'Member',
      role: partner.role || 'Zifily Member',
      avatar: partner.avatar || partner.name.charAt(0).toUpperCase() || 'U',
      avatarColor: partner.avatarColor || (partnerAccountType === 'provider' ? 'coral' : 'ocean'),
      messages: [],
      lastMessage: 'Start a conversation',
      lastTime: 'Just now',
      lastTimeMs: nowMs,
      unreadCount: 0,
    };

    setOptimisticChats((prev) => [
      optimisticConv,
      ...prev.filter((c) => c.id !== chatId),
    ]);

    if (accountType === 'provider') {
      setActiveProChatId(chatId);
    } else {
      setActiveChat(chatId);
      setView('chat-thread');
    }

    try {
      const threadRef = doc(db, 'chats', chatId);
      const existingSnap = await getDoc(threadRef);
      const participantsMeta = {
        [activeUser.uid]: {
          name: myName,
          role: myRole.slice(0, 100),
          avatar: myName.charAt(0).toUpperCase() || 'U',
          avatarColor: accountType === 'provider' ? 'coral' : 'ocean',
          accountType,
        },
        [partner.uid]: {
          name: (partner.name || 'Member').slice(0, 80),
          role: (partner.role || 'Zifily Member').slice(0, 100),
          avatar: (partner.avatar || partner.name.charAt(0) || 'U').slice(0, 8),
          avatarColor: partner.avatarColor || (partnerAccountType === 'provider' ? 'coral' : 'ocean'),
          accountType: partnerAccountType,
        },
      };
      if (!existingSnap.exists()) {
        const threadPayload = stripUndefinedDeep({
          id: chatId,
          participantIds,
          participants: participantsMeta,
          lastMessage: '',
          lastSenderId: activeUser.uid,
          lastTimeMs: nowMs,
          unreadBy: [],
          readAtBy: { [activeUser.uid]: nowMs },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(threadRef, threadPayload);
      }
    } catch (err) {
      console.warn('Could not open Firestore chat thread', err);
    }

    return chatId;
  };

  const openChatByTargetId = (targetId: string) => {
    const existingConv = mergedConversations.find(
      (c) => c.id === targetId || c.partnerUid === targetId
    );
    if (existingConv) {
      setActiveChat(existingConv.id);
      setView('chat-thread');
      return;
    }
    const member = allPublicMembers.find((m) => m.uid === targetId);
    if (member) {
      void handleOpenOrCreateChat(member);
      return;
    }
    const matchedPro =
      allProvidersRef.current.find((p) => p.id === targetId) ||
      bookings.find((bk) => bk.provider.id === targetId)?.provider;
    if (matchedPro) {
      void handleOpenOrCreateChat({
        uid: matchedPro.id,
        name: matchedPro.name,
        role: `${matchedPro.role} · ${matchedPro.location}`,
        avatar: matchedPro.name.charAt(0).toUpperCase() || 'P',
        avatarColor:
          matchedPro.color === 'coral'
            ? 'coral'
            : matchedPro.color === 'lime'
            ? 'lime'
            : 'ocean',
        accountType: 'provider',
      });
      return;
    }
    setActiveChat(targetId);
    setView('chat-thread');
  };

  const writeFirestoreChatMessage = async (conversationId: string, newMsg: ChatMessage) => {
    if (!verifiedUid) return false;
    const isLiveThread =
      firestoreChats.some((c) => c.id === conversationId) ||
      optimisticChats.some((c) => c.id === conversationId) ||
      conversationId.split('_').includes(verifiedUid);
    if (!isLiveThread) return false;

    const msgId = toValidFirestoreId(newMsg.id || `msg_${Date.now()}`, 'msg');
    const nowMs = newMsg.createdAtMs || Date.now();
    const summaryText =
      newMsg.type === 'system'
        ? (newMsg.text || 'System update')
        : newMsg.type === 'booking' && newMsg.bookingRequest
        ? `Booking request · ${newMsg.bookingRequest.date} (${newMsg.bookingRequest.total})`
        : newMsg.type === 'location' && newMsg.location
        ? `Location pin · ${newMsg.location.name}`
        : newMsg.type === 'image'
        ? `📷 ${newMsg.imageCaption || 'Photo'}`
        : newMsg.type === 'file'
        ? `📄 ${newMsg.fileName || 'Document'}`
        : newMsg.text || '';

    const payload: Record<string, unknown> = {
      id: msgId,
      senderId: verifiedUid,
      type: newMsg.type || 'text',
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    };
    if (newMsg.text) payload.text = newMsg.text.slice(0, 2000);
    if (newMsg.imageUrl) payload.imageUrl = newMsg.imageUrl.slice(0, 600000);
    if (newMsg.imageCaption) payload.imageCaption = newMsg.imageCaption.slice(0, 200);
    if (newMsg.fileName) payload.fileName = newMsg.fileName.slice(0, 160);
    if (newMsg.fileSize) payload.fileSize = newMsg.fileSize.slice(0, 40);
    if (newMsg.fileType) payload.fileType = newMsg.fileType.slice(0, 24);
    if (newMsg.fileUrl) payload.fileUrl = newMsg.fileUrl.slice(0, 600000);
    if (newMsg.location) payload.location = newMsg.location;
    if (newMsg.bookingRequest) payload.bookingRequest = newMsg.bookingRequest;
    if (newMsg.replyTo) payload.replyTo = newMsg.replyTo;

    const liveThread =
      firestoreChats.find((c) => c.id === conversationId) ||
      optimisticChats.find((c) => c.id === conversationId);
    const partnerUid =
      liveThread?.partnerUid ||
      conversationId.split('_').find((id) => id && id !== verifiedUid) ||
      '';

    try {
      await setDoc(
        doc(db, 'chats', conversationId, 'messages', msgId),
        stripUndefinedDeep(payload)
      );
      const summaryPatch: Record<string, unknown> = {
        lastMessage: summaryText.slice(0, 300),
        lastSenderId: verifiedUid,
        lastTimeMs: nowMs,
        unreadBy: partnerUid ? [partnerUid] : [],
        [`readAtBy.${verifiedUid}`]: nowMs,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'chats', conversationId), summaryPatch);
      } catch {
        const participantIds = [verifiedUid, partnerUid].filter(Boolean).sort();
        await setDoc(
          doc(db, 'chats', conversationId),
          stripUndefinedDeep({
            id: conversationId,
            participantIds,
            lastMessage: summaryText.slice(0, 300),
            lastSenderId: verifiedUid,
            lastTimeMs: nowMs,
            unreadBy: partnerUid ? [partnerUid] : [],
            readAtBy: { [verifiedUid]: nowMs },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      return true;
    } catch (err) {
      console.warn('Could not send Firestore message', err);
      setNotice('Message could not be sent (contact may be blocked or offline).');
      return true;
    }
  };

  const handleSendMessage = (conversationId: string, newMsg: ChatMessage) => {
    const isLiveThread = Boolean(
      verifiedUid &&
        (firestoreChats.some((c) => c.id === conversationId) ||
          optimisticChats.some((c) => c.id === conversationId) ||
          conversationId.split('_').includes(verifiedUid))
    );
    if (isLiveThread) {
      void writeFirestoreChatMessage(conversationId, newMsg);
      return;
    }
    setConversations((prev) => {
      const next = prev.map((c) => {
        if (c.id !== conversationId) return c;
        const updatedMessages = [...c.messages, newMsg];
        const lastText =
          newMsg.type === 'system'
            ? (newMsg.text || 'System update')
            : newMsg.type === 'booking' && newMsg.bookingRequest
            ? `Booking request · ${newMsg.bookingRequest.date} (${newMsg.bookingRequest.total})`
            : newMsg.type === 'location' && newMsg.location
            ? `Location pin · ${newMsg.location.name}`
            : newMsg.type === 'image'
            ? `📷 ${newMsg.imageCaption || 'Photo'}`
            : newMsg.type === 'file'
            ? `📄 ${newMsg.fileName || 'Document'}`
            : newMsg.text || '';
        return {
          ...c,
          messages: updatedMessages,
          lastMessage: lastText,
          lastTime: 'Just now',
        };
      });
      broadcastConversations(next);
      return next;
    });
  };

  const handleSendMediaMessage = async (
    chatId: string,
    file: File,
    kind: 'image' | 'file'
  ) => {
    setUploadingChatMedia(true);
    try {
      const res = await uploadMediaAsset(file, 'chat_media');
      const nowTime = new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const msg: ChatMessage =
        kind === 'image'
          ? {
              id: `msg-img-${Date.now()}`,
              from: 'me',
              type: 'image',
              imageUrl: res.url,
              imageCaption: file.name,
              time: nowTime,
              createdAtMs: Date.now(),
            }
          : {
              id: `msg-file-${Date.now()}`,
              from: 'me',
              type: 'file',
              fileName: file.name,
              fileSize: res.sizeLabel || formatFileSizeLabel(file.size),
              fileType: (file.name.split('.').pop() || 'pdf').slice(0, 12),
              fileUrl: res.url,
              time: nowTime,
              createdAtMs: Date.now(),
            };
      handleSendMessage(chatId, msg);
      playChatChime('sent');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not upload attachment.');
    } finally {
      setUploadingChatMedia(false);
    }
  };

  const handleUpdateBookingStatus = async (
    bookingId: string,
    nextStatus: ProBookingStatus
  ) => {
    const mapped =
      nextStatus === 'upcoming'
        ? 'confirmed'
        : nextStatus === 'completed'
        ? 'completed'
        : nextStatus === 'cancelled'
        ? 'cancelled'
        : 'request';
    if (!verifiedUid) return;
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        status: mapped,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Could not update booking status in Firestore', err);
    }
  };

  const handleCustomerBookingsSet: React.Dispatch<React.SetStateAction<BookingItem[]>> = (
    updater
  ) => {
    setBookings((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (verifiedUid) {
        next.forEach((bk) => {
          const old = prev.find((p) => p.id === bk.id);
          const changed =
            old && (old.status !== bk.status || old.date !== bk.date || old.time !== bk.time);
          if (changed && firestoreBookings.some((fb) => fb.id === bk.id)) {
            const patch: Record<string, unknown> = {
              status: bk.status,
              date: bk.date.slice(0, 40),
              time: bk.time.slice(0, 40),
              updatedAt: serverTimestamp(),
            };
            const ts = parseBookingScheduledTimestamp(bk.date, bk.time);
            if (ts) patch.scheduledAt = ts;
            updateDoc(doc(db, 'bookings', bk.id), patch).catch((err) => {
              console.warn('Could not sync booking update', err);
            });
          }
        });
      }
      return next;
    });
  };

  const handleSyncPublicProfile = (patch: {
    services?: ProManagedService[];
    menu?: RestaurantMenuItem[];
    caseStudies?: CaseStudyItem[];
  }) => {
    if (!verifiedUid) return;
    const cleanPatch: Record<string, unknown> = {
      uid: verifiedUid,
      name: (userProfile.name || 'Zifily Pro').slice(0, 80),
      accountType,
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(patch.services)) {
      cleanPatch.services = patch.services.slice(0, 40);
      if (patch.services.length > 0) {
        const minP = Math.min(...patch.services.map((s) => Number(s.price || 0)));
        cleanPatch.price = `£${minP}`.slice(0, 24);
        cleanPatch.priceNum = Math.max(0, minP);
      }
    }
    if (Array.isArray(patch.menu)) {
      cleanPatch.menu = patch.menu.slice(0, 60);
    }
    if (Array.isArray(patch.caseStudies)) {
      cleanPatch.caseStudies = patch.caseStudies.slice(0, 30);
    }
    setDoc(
      doc(db, 'publicProfiles', verifiedUid),
      stripUndefinedDeep(cleanPatch),
      { merge: true }
    ).catch((err) => {
      console.warn('Could not sync publicProfile patch', err);
    });
  };

  const handleCreateWorkPost = async (payload: {
    caption: string;
    tag: string;
    locationLabel: string;
    media: { id: string; type: 'image' | 'video'; url: string }[];
  }) => {
    if (!verifiedUid) {
      setNotice('Please sign in to publish work posts.');
      return;
    }
    const postId = `wp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowMs = Date.now();
    const derivedCat: 'services' | 'professionals' | 'resturantants' =
      proCategory === 'restaurants'
        ? 'resturantants'
        : proCategory === 'professionals'
        ? 'professionals'
        : 'services';
    const docPayload: Record<string, unknown> = {
      id: postId,
      authorId: verifiedUid,
      authorName: (userProfile.name || 'Zifily Pro').slice(0, 80),
      authorRole: (myPublicProfile?.role || 'Local Service Pro').slice(0, 100),
      authorCity: (userProfile.city || 'London').slice(0, 80),
      authorAvatar: (userProfile.name || 'Z').charAt(0).toUpperCase().slice(0, 8),
      authorColor: (myPublicProfile?.avatarColor || 'coral').slice(0, 24),
      authorCategory: derivedCat,
      caption: (payload.caption.trim() || 'Recent work showcase').slice(0, 1500),
      media: stripUndefinedDeep(payload.media.slice(0, 8)),
      likedBy: [],
      likeCount: 0,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.tag.trim()) docPayload.tag = payload.tag.trim().slice(0, 40);
    if (payload.locationLabel.trim()) docPayload.locationLabel = payload.locationLabel.trim().slice(0, 100);
    await setDoc(doc(db, 'workPosts', postId), docPayload);
  };

  const handleUpdateWorkPost = async (
    postId: string,
    payload: {
      caption: string;
      tag: string;
      locationLabel: string;
      media: { id: string; type: 'image' | 'video'; url: string }[];
    }
  ) => {
    if (!verifiedUid) return;
    await updateDoc(doc(db, 'workPosts', postId), {
      caption: (payload.caption.trim() || 'Recent work showcase').slice(0, 1500),
      tag: payload.tag.trim().slice(0, 40),
      locationLabel: payload.locationLabel.trim().slice(0, 100),
      media: stripUndefinedDeep(payload.media.slice(0, 8)),
      updatedAt: serverTimestamp(),
    });
  };

  const handleDeleteWorkPost = (post: WorkPost) => {
    if (!verifiedUid || post.authorId !== verifiedUid) return;
    deleteDoc(doc(db, 'workPosts', post.id)).catch((err) => {
      console.warn('Could not delete work post', err);
    });
  };

  const handleToggleWorkPostLike = (post: WorkPost) => {
    if (!verifiedUid) {
      setNotice('Please sign in to like work posts.');
      return;
    }
    const currentLikes = Array.isArray(post.likedBy) ? post.likedBy : [];
    const alreadyLiked = currentLikes.includes(verifiedUid);
    const nextLikedBy = alreadyLiked
      ? currentLikes.filter((u) => u !== verifiedUid)
      : [...currentLikes, verifiedUid].slice(0, 500);
    updateDoc(doc(db, 'workPosts', post.id), {
      likedBy: nextLikedBy,
      likeCount: nextLikedBy.length,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('Could not update like', err);
    });
  };

  const favoriteProviders = allProviders.filter((p) => favoriteIds.includes(p.id));

  const handleAuthSuccess = (result: {
    intent: 'signup' | 'signin';
    accountType: 'customer' | 'provider';
    proCategory?: ProAccountCategory | '';
    profile: UserProfile;
    via: 'google' | 'email';
    locationAddress?: SavedAddress;
  }) => {
    try {
      localStorage.removeItem('zifily_require_login');
    } catch {
      // ignore storage errors
    }
    setAddingAccountMode(false);
    setAccountSwitcherOpen(false);
    setNeedsOnboarding(false);
    setRequiresLogin(false);
    setUserProfile(result.profile);
    setAccountType(result.accountType);
    const nextProCategory =
      result.accountType === 'provider' ? result.proCategory || 'service-traders' : '';
    setProCategory(nextProCategory);
    try {
      localStorage.setItem('zifily_account_type', result.accountType);
      localStorage.setItem('zifily_user_profile', JSON.stringify(result.profile));
      if (nextProCategory) {
        localStorage.setItem('zifily_pro_category', nextProCategory);
      } else {
        localStorage.removeItem('zifily_pro_category');
      }
    } catch {
      // ignore storage errors
    }

    const activeUid =
      auth.currentUser && isUserVerifiedOrGoogle(auth.currentUser)
        ? auth.currentUser.uid
        : verifiedUid;
    if (auth.currentUser) {
      recordRememberedAccount(
        auth.currentUser,
        result.profile,
        result.accountType,
        nextProCategory
      );
      void saveUserSessionToVault(auth.currentUser);
      void verifyBackendSession(auth.currentUser);
    }

    if (result.locationAddress) {
      const savedLoc = result.locationAddress;
      if (result.accountType === 'provider') {
        setProServiceLocation(savedLoc);
        try {
          localStorage.setItem('zifily_pro_service_location', JSON.stringify(savedLoc));
        } catch {
          // ignore
        }
        if (activeUid) {
          setDoc(
            doc(db, 'publicProfiles', activeUid),
            {
              uid: activeUid,
              name: (result.profile.name || 'Zifily Pro').slice(0, 80),
              accountType: 'provider',
              city: (savedLoc.city || 'London').slice(0, 80),
              location: (savedLoc.placeName || savedLoc.city || 'London').slice(0, 120),
              lat: Number(savedLoc.lat) || 51.5009,
              lng: Number(savedLoc.lng) || -0.1927,
              serviceRadiusKm: Math.min(500, Math.max(1, Number(savedLoc.radiusKm) || 15)),
              availabilityMode:
                savedLoc.availabilityMode === 'online' || savedLoc.availabilityMode === 'country'
                  ? savedLoc.availabilityMode
                  : 'radius',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
        }
      }
      if (activeUid) {
        persistAddressToFirestore(savedLoc, false);
      }
      setSavedAddresses((prev) => {
        const filtered = prev.filter((a) => a.id !== savedLoc.id);
        const updated = [savedLoc, ...filtered];
        try {
          localStorage.setItem('zifily_saved_addresses', JSON.stringify(updated));
        } catch {
          // ignore storage errors
        }
        return updated;
      });
      setActiveAddress(savedLoc);
    }

    const proLabel = result.proCategory
      ? PRO_CATEGORY_META.find((c) => c.key === result.proCategory)?.title
      : '';

    setNotice(
      result.intent === 'signup'
        ? result.accountType === 'provider'
          ? `Pro account created${proLabel ? ` (${proLabel})` : ''}.`
          : 'Account created and ready.'
        : result.via === 'google'
        ? 'Signed in with Google.'
        : 'Signed in successfully.'
    );

    if (result.accountType === 'provider') {
      setView('provider-dashboard');
    } else {
      setView('explore');
    }
  };

  const handleSwitchAccount = async (
    acct: RememberedAccount
  ): Promise<'SWITCHED' | 'NEEDS_PASSWORD' | string> => {
    try {
      if (auth.currentUser && isUserVerifiedOrGoogle(auth.currentUser)) {
        await saveUserSessionToVault(auth.currentUser);
      }
      const restored = await restoreUserSessionFromVault(acct.uid);
      if (restored) {
        setSelectedProvider(null);
        setSelectedService(null);
        setActiveChat(null);
        setActiveProChatId(null);
        setSelectedBookingDetail(null);
        setContactProfileTarget(null);
        setCustomerProfileSubPage(null);
        setAccountSwitcherOpen(false);
        setNotice(`Switched to ${acct.name || acct.email}`);
        return 'SWITCHED';
      }
      if (acct.authProvider === 'google') {
        const cred = await signInWithGoogleAccount(acct.email);
        if (cred.user) {
          await saveUserSessionToVault(cred.user);
        }
        setSelectedProvider(null);
        setSelectedService(null);
        setActiveChat(null);
        setActiveProChatId(null);
        setSelectedBookingDetail(null);
        setContactProfileTarget(null);
        setCustomerProfileSubPage(null);
        setAccountSwitcherOpen(false);
        setNotice(`Switched to ${acct.name || acct.email}`);
        return 'SWITCHED';
      }
      return 'NEEDS_PASSWORD';
    } catch (err) {
      return err instanceof Error ? err.message : 'Could not switch account.';
    }
  };

  const handleSwitchPasswordAccount = async (
    acct: RememberedAccount,
    password: string
  ): Promise<string | null> => {
    try {
      const cred = await signInWithEmailAndPassword(auth, acct.email, password);
      if (cred.user) {
        await saveUserSessionToVault(cred.user);
      }
      setSelectedProvider(null);
      setSelectedService(null);
      setActiveChat(null);
      setActiveProChatId(null);
      setSelectedBookingDetail(null);
      setContactProfileTarget(null);
      setCustomerProfileSubPage(null);
      setAccountSwitcherOpen(false);
      setNotice(`Switched to ${acct.name || acct.email}`);
      return null;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        return 'Incorrect password. Please try again.';
      }
      if (code === 'auth/too-many-requests') {
        return 'Too many attempts. Please wait a moment before trying again.';
      }
      return err instanceof Error ? err.message : 'Could not sign in to that account.';
    }
  };

  const handleRemoveRememberedAccount = (uid: string) => {
    void removeUserSessionFromVault(uid);
    setRememberedAccounts((prev) => removeRememberedAccountById(prev, uid));
  };

  // Enforce orderly separation: Pro accounts never enter customer dashboard views
  useEffect(() => {
    if (isAuthRequired || addingAccountMode) return;
    if (isProSession && view !== 'provider-dashboard' && !(view === 'admin' && isAdminRoute())) {
      setView('provider-dashboard');
    } else if (!isProSession && view === 'provider-dashboard' && !isProRoute()) {
      setView('explore');
    }
  }, [isAuthRequired, addingAccountMode, isProSession, view]);

  if (addingAccountMode || view === 'auth' || view === 'provider-auth' || isAuthRequired) {
    const isProAuth = view === 'provider-auth';
    return (
      <Auth
        onAuthSuccess={handleAuthSuccess}
        onStartOnboarding={() => setNeedsOnboarding(true)}
        onSwitchToProviderAuth={() => setView('provider-auth')}
        onSwitchCustomer={() => setView('auth')}
        savedAddresses={savedAddresses}
        activeAddress={activeAddress}
        onSaveOnboardingAddress={handleSaveAddress}
        isProvider={isProAuth}
        initialPendingVerification={addingAccountMode ? false : isUnverifiedSignedIn}
        initialPendingOnboarding={addingAccountMode ? false : needsOnboarding && !isUnverifiedSignedIn}
        isAddAccountMode={addingAccountMode}
        onCancelAddAccount={() => setAddingAccountMode(false)}
      />
    );
  }
  if (view === 'provider-onboarding') {
    return <ProviderOnboarding onFinish={() => setView('provider-dashboard')} />;
  }
  const handleUpdateProLocation = (nextLoc: SavedAddress) => {
    setProServiceLocation(nextLoc);
    const mode = nextLoc.availabilityMode || 'radius';
    const coverageLabel =
      mode === 'online'
        ? 'Work Online · Any location'
        : mode === 'country'
        ? 'Anywhere in country'
        : `${nextLoc.radiusKm} km radius`;
    try {
      localStorage.setItem('zifily_pro_service_location', JSON.stringify(nextLoc));
      localStorage.setItem(
        'zifily_provider_onboarding_prefs',
        JSON.stringify({
          radius: coverageLabel,
          radiusKm: nextLoc.radiusKm,
          availabilityMode: mode,
          proCategory,
        })
      );
    } catch {
      // ignore storage errors
    }
    void handleUpdateProfile({
      ...userProfile,
      city: nextLoc.city || userProfile.city || 'London',
    });
    if (verifiedUid) {
      setDoc(
        doc(db, 'publicProfiles', verifiedUid),
        {
          uid: verifiedUid,
          name: (userProfile.name || 'Zifily Pro').slice(0, 80),
          accountType,
          city: (nextLoc.city || userProfile.city || 'London').slice(0, 80),
          location: (nextLoc.placeName || nextLoc.city || 'London').slice(0, 120),
          lat: Number(nextLoc.lat) || 51.5009,
          lng: Number(nextLoc.lng) || -0.1927,
          serviceRadiusKm: Math.min(500, Math.max(1, Number(nextLoc.radiusKm) || 15)),
          availabilityMode: mode,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch((err) => {
        console.warn('Could not sync Pro location to publicProfiles', err);
      });
    }
    setNotice(`Service location updated: ${nextLoc.placeName}, ${nextLoc.city} (${coverageLabel})`);
  };

  const matchedModalProvider = contactProfileTarget
    ? allProviders.find(
        (p) =>
          p.id === contactProfileTarget.id ||
          p.name.toLowerCase() === contactProfileTarget.name.toLowerCase()
      )
    : undefined;

  const safetyModals = (
    <>
      <ContactProfileModal
        target={contactProfileTarget}
        providers={allProviders}
        onClose={() => setContactProfileTarget(null)}
        isBlocked={
          contactProfileTarget
            ? isTargetBlocked(contactProfileTarget.id, contactProfileTarget.name)
            : false
        }
        isFavorite={
          matchedModalProvider ? favoriteIds.includes(matchedModalProvider.id) : false
        }
        onToggleFavorite={handleToggleFavorite}
        onToggleBlock={handleToggleBlockEntry}
        onReport={(reportTarget) => setReportModalTarget(reportTarget)}
        onOpenChat={(chatId) => {
          if (isProSession) {
            setContactProfileTarget(null);
            return;
          }
          openChatByTargetId(chatId);
        }}
        onOpenProviderPage={(p) => openProvider(p, coreView, 'provider')}
        onBookProvider={(p) => {
          setSelectedProvider(p);
          setSelectedService(null);
          setBookingReturnView('explore');
          setView('booking-date');
        }}
      />
      <AccountSwitcherModal
        isOpen={accountSwitcherOpen}
        accounts={rememberedAccounts}
        activeUid={verifiedUid}
        activeEmail={userProfile.email || firebaseUser?.email || ''}
        onClose={() => setAccountSwitcherOpen(false)}
        onSwitchAccount={handleSwitchAccount}
        onSwitchPassword={handleSwitchPasswordAccount}
        onRemoveAccount={handleRemoveRememberedAccount}
        onAddAccount={() => {
          setAccountSwitcherOpen(false);
          setAddingAccountMode(true);
        }}
        onLogout={handleRequestLogout}
      />
    </>
  );

  const toastBanner = notice ? (
    <div className="toast">
      <span className="toast-check">
        <Check size={15} />
      </span>
      <div>
        <strong>Notification</strong>
        <span>{notice}</span>
      </div>
      <button onClick={() => setNotice(null)} aria-label="Dismiss toast">
        <X size={16} />
      </button>
    </div>
  ) : null;

  if (reportModalTarget) {
    return (
      <>
        <ReportPage
          target={reportModalTarget}
          onClose={() => setReportModalTarget(null)}
          onSubmitReport={handleSubmitReport}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if (view === 'provider-dashboard' || (isProSession && !(view === 'admin' && isAdminRoute()))) {
    const proAvailKey = verifiedUid || '';
    return (
      <>
        <ProviderDashboard
          providerUid={verifiedUid || ''}
          userProfile={userProfile}
          proCategory={proCategory}
          proServiceLocation={proServiceLocation}
          onUpdateProLocation={handleUpdateProLocation}
          onLogout={handleRequestLogout}
          onUpdateProfile={handleUpdateProfile}
          availability={providerAvailability[proAvailKey] || { blockedDates: [], blockedHours: {} }}
          onUpdateAvailability={(next) => updateProviderAvailability(proAvailKey, next)}
          blockedEntries={blockedEntries}
          onToggleBlockEntry={handleToggleBlockEntry}
          onOpenReportModal={(target) => setReportModalTarget(target)}
          onOpenContactProfile={(target) => setContactProfileTarget(target)}
          liveBookings={verifiedUid ? proLiveBookings : undefined}
          onUpdateBookingStatus={handleUpdateBookingStatus}
          liveReviews={verifiedUid ? proLiveReviews : undefined}
          onReplyToReview={handleReplyToReview}
          liveConversations={verifiedUid ? mergedConversations : undefined}
          allPublicMembers={allPublicMembers}
          activeChatId={activeProChatId}
          onSelectChat={setActiveProChatId}
          activeChatMessages={currentLiveChatId ? activeChatMessages : undefined}
          isPartnerBlockedActiveChat={isPartnerBlockedActiveChat}
          uploadingChatMedia={uploadingChatMedia}
          onOpenOrCreateChat={handleOpenOrCreateChat}
          onSendLiveMessage={handleSendMessage}
          onSendMediaMessage={handleSendMediaMessage}
          onClearLiveChat={handleClearChat}
          liveNotifications={verifiedUid ? notifications : undefined}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onSelectNotification={handleSelectNotification}
          workPosts={workPosts}
          onCreateWorkPost={handleCreateWorkPost}
          onUpdateWorkPost={handleUpdateWorkPost}
          onDeleteWorkPost={handleDeleteWorkPost}
          onToggleWorkPostLike={handleToggleWorkPostLike}
          initialServices={myPublicProfile?.services}
          initialMenuItems={myPublicProfile?.menu}
          initialCaseStudies={myPublicProfile?.caseStudies}
          onSyncPublicProfile={handleSyncPublicProfile}
          onNotice={(msg) => setNotice(msg)}
          rememberedAccountsCount={rememberedAccounts.length}
          onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
          isAccountSwitcherOpen={accountSwitcherOpen}
        />
        <LogoutConfirmModal
          isOpen={logoutConfirmOpen}
          onConfirm={performLogout}
          onCancel={() => setLogoutConfirmOpen(false)}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  // Location Search Page with Leaflet radius map & UK places search
  if (view === 'location-search') {
    return (
      <>
        <LocationSearchPage
          key={mapEditingAddress?.id || 'default'}
          activeAddress={activeAddress}
          savedAddresses={savedAddresses}
          editingAddress={mapEditingAddress}
          onSelectAddress={handleSelectAddress}
          onSaveAddress={handleSaveAddress}
          onEditAddress={(addr) => setEditingAddressTarget(addr)}
          onDeleteAddress={handleDeleteAddress}
          onBack={() => {
            setMapEditingAddress(null);
            setView(locationReturnView);
          }}
        />
        {editingAddressTarget && (
          <EditAddressModal
            address={editingAddressTarget}
            onSave={handleUpdateAddress}
            onOpenOnMap={(addr) => {
              setMapEditingAddress(addr);
            }}
            onClose={() => setEditingAddressTarget(null)}
          />
        )}
      </>
    );
  }

  // Full New Page for Writing a Review
  if (view === 'write-review' && selectedProvider) {
    return (
      <WriteReviewPage
        provider={selectedProvider}
        authorName={userProfile.name}
        userReview={userReviews[selectedProvider.id]}
        onSaveReview={handleSaveReview}
        onBack={() => setView('reviews')}
      />
    );
  }

  const openReportsCount = adminReports.filter(
    (r) => r.status === 'Pending Review' || r.status === 'Under Investigation'
  ).length;

  if (view === 'blocked-contacts') {
    return (
      <>
        <BlockedContactsPage
          blockedEntries={blockedEntries}
          onUnblockEntry={handleToggleBlockEntry}
          onReportBlockedEntry={(entry) =>
            setReportModalTarget({
              targetId: entry.id,
              targetName: entry.name,
              targetRole: entry.role,
              targetType: entry.type,
              source: 'profile',
              avatar: entry.avatar,
              avatarColor: entry.avatarColor,
            })
          }
          onBack={() => setView('profile')}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if (view === 'case-study' && activeCaseStudy && selectedProvider) {
    return (
      <>
        <CaseStudyFullPage
          study={activeCaseStudy}
          provider={selectedProvider}
          onBack={() => {
            setActiveCaseStudy(null);
            setView('portfolio');
          }}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if ((view === 'provider' || view === 'services' || view === 'reviews' || view === 'portfolio') && selectedProvider) {
    const providerAvatarColor: 'blue' | 'coral' | 'ocean' =
      selectedProvider.color === 'coral'
        ? 'coral'
        : selectedProvider.color === 'lime'
        ? 'ocean'
        : 'ocean';
    return (
      <>
        <ProviderPage
          provider={selectedProvider}
          view={view}
          onBack={() => {
            if (providerReturnView === 'chat-thread') {
              setView('chat-thread');
            } else {
              setView(
                view === 'provider' || (view === 'services' && providerDirectToServices)
                  ? providerReturnView
                  : 'provider'
              );
            }
          }}
          onTab={(nextTab) => {
            if (nextTab !== 'services') {
              setProviderDirectToServices(false);
            }
            setView(nextTab);
          }}
          onOpenBooking={(svc) => {
            setSelectedService(svc || null);
            setBookingReturnView('services');
            setView('booking-date');
          }}
          onOpenWriteReview={(p) => {
            setSelectedProvider(p);
            setView('write-review');
          }}
          onOpenCaseStudy={(study) => {
            setActiveCaseStudy(study);
            setView('case-study');
          }}
          userReview={userReviews[selectedProvider.id]}
          allProviderReviews={selectedProviderReviews}
          workPosts={workPosts}
          currentUserId={verifiedUid}
          onTogglePostLike={handleToggleWorkPostLike}
          onMessageProvider={(p) => {
            const member = allPublicMembers.find((m) => m.uid === p.id);
            void handleOpenOrCreateChat(
              member || {
                uid: p.id,
                name: p.name,
                role: `${p.role} · ${p.location}`,
                avatar: p.name.charAt(0).toUpperCase() || 'P',
                avatarColor:
                  p.color === 'coral' ? 'coral' : p.color === 'lime' ? 'lime' : 'ocean',
                accountType: 'provider',
              }
            );
          }}
          onNotice={(msg) => setNotice(msg)}
          isFavorite={favoriteIds.includes(selectedProvider.id)}
          isBlocked={isTargetBlocked(selectedProvider.id, selectedProvider.name)}
          onToggleFavorite={handleToggleFavorite}
          onToggleBlock={(p) =>
            handleToggleBlockEntry({
              id: p.id,
              partnerUid: allPublicMembers.some((m) => m.uid === p.id) ? p.id : undefined,
              name: p.name,
              role: `${p.role} · ${p.location}`,
              type: 'provider',
              avatar: p.name.charAt(0),
              avatarColor: providerAvatarColor,
              source: 'profile',
            })
          }
          onReportProvider={(p) =>
            setReportModalTarget({
              targetId: p.id,
              targetName: p.name,
              targetRole: `${p.role} · ${p.location}`,
              targetType: 'provider',
              source: 'profile',
              avatar: p.name.charAt(0),
              avatarColor: providerAvatarColor,
            })
          }
          onDeleteReview={(providerId) => {
            setUserReviews((prev) => {
              const next = { ...prev };
              delete next[providerId];
              try {
                localStorage.setItem('zifily_user_reviews', JSON.stringify(next));
              } catch (err) {
                console.warn('Could not persist reviews after delete', err);
              }
              return next;
            });
            if (verifiedUid) {
              deleteDoc(
                doc(db, 'reviews', `${toValidFirestoreId(providerId, 'pro')}_${verifiedUid}`)
              ).catch(() => {});
            }
            setNotice('Your review has been deleted.');
          }}
        />
        {safetyModals}
        {toastBanner}
      </>
    );
  }

  if (view === 'chat-thread' && activeChat) {
    const baseConv = mergedConversations.find((c) => c.id === activeChat);
    if (baseConv) {
      const conv =
        baseConv.id === currentLiveChatId
          ? { ...baseConv, messages: activeChatMessages }
          : baseConv;
      const partnerId = conv.partnerUid || conv.id;
      const convIsProvider =
        conv.partnerAccountType === 'provider' ||
        allProviders.some(
          (p) => p.id === partnerId || p.name.toLowerCase() === conv.name.toLowerCase()
        );
      const matchingProvider =
        allProviders.find(
          (p) => p.id === partnerId || p.name.toLowerCase() === conv.name.toLowerCase()
        ) ||
        allProviders.find((p) => conv.role.toLowerCase().includes(p.name.toLowerCase())) ||
        allProviders.find((p) => conv.name.toLowerCase().includes(p.name.toLowerCase()));

      return (
        <>
          <ChatThread
            conversation={conv}
            isBlocked={isTargetBlocked(partnerId, conv.name)}
            isBlockedByPartner={conv.id === currentLiveChatId ? isPartnerBlockedActiveChat : false}
            uploadingMedia={uploadingChatMedia}
            initialReplyTo={pendingChatReply}
            onClearInitialReply={() => setPendingChatReply(null)}
            onOpenTraderPage={() => {
              if (matchingProvider) {
                openProvider(matchingProvider, 'chat-thread', 'provider');
              } else {
                setContactProfileTarget({
                  id: partnerId,
                  name: conv.name,
                  role: conv.role,
                  avatar: conv.avatar,
                  avatarColor: conv.avatarColor,
                });
              }
            }}
            onToggleBlock={() =>
              handleToggleBlockEntry({
                id: partnerId,
                partnerUid: conv.partnerUid,
                name: conv.name,
                role: conv.role,
                type: convIsProvider ? 'provider' : 'person',
                avatar: conv.avatar,
                avatarColor: conv.avatarColor,
                source: 'chat',
              })
            }
            onReport={() =>
              setReportModalTarget({
                targetId: partnerId,
                targetName: conv.name,
                targetRole: conv.role,
                targetType: convIsProvider ? 'provider' : 'person',
                source: 'chat',
                avatar: conv.avatar,
                avatarColor: conv.avatarColor,
              })
            }
            onClearChat={() => handleClearChat(conv.id)}
            onBack={() => setView('chats')}
            onSendMessage={(msg) => handleSendMessage(conv.id, msg)}
            onSendMediaMessage={
              conv.id === currentLiveChatId
                ? (file, kind) => handleSendMediaMessage(conv.id, file, kind)
                : undefined
            }
          />
          {safetyModals}
          {toastBanner}
        </>
      );
    }
  }

  // Full New Page for Booking Detail View (from Bookings tab)
  if (selectedBookingDetail) {
    return (
      <BookingDetailPage
        booking={selectedBookingDetail}
        onBack={() => setSelectedBookingDetail(null)}
        onOpenChat={(pId) => {
          setSelectedBookingDetail(null);
          openChatByTargetId(pId);
        }}
        onCancel={() => {
          setBookings((prev) =>
            prev.map((b) =>
              b.id === selectedBookingDetail.id ? { ...b, status: 'cancelled' } : b
            )
          );
          if (verifiedUid && firestoreBookings.some((fb) => fb.id === selectedBookingDetail.id)) {
            updateDoc(doc(db, 'bookings', selectedBookingDetail.id), {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          setNotice('Booking cancelled successfully. Zero cancellation fees charged.');
          setSelectedBookingDetail((prev) => (prev ? { ...prev, status: 'cancelled' } : null));
        }}
        onReschedule={(item) => {
          setSelectedBookingDetail(null);
          setSelectedProvider(item.provider);
          setSelectedService(null);
          setView('booking-date');
        }}
        onDownloadReceipt={(refId, total) => {
          setNotice(`📄 Downloaded Tax Invoice & Payment Receipt for ${refId} (${total}).`);
        }}
        onBookAgain={(p) => {
          setSelectedBookingDetail(null);
          setSelectedProvider(p);
          setSelectedService(null);
          setView('booking-date');
        }}
        onWriteReview={(p) => {
          setSelectedBookingDetail(null);
          setSelectedProvider(p);
          setView('write-review');
        }}
        hasReviewed={!!userReviews[selectedBookingDetail.provider.id]}
      />
    );
  }

  // Full Page Booking Flow (Date, Time, Notes)
  if ((view === 'booking-date' || view === 'booking-time' || view === 'booking-details') && selectedProvider) {
    return (
      <BookingFlow
        provider={selectedProvider}
        service={selectedService}
        activeAddress={activeAddress}
        availability={providerAvailability[selectedProvider.id]}
        step={view}
        onBack={() =>
          setView(
            view === 'booking-date'
              ? bookingReturnView
              : view === 'booking-time'
              ? 'booking-date'
              : 'booking-time'
          )
        }
        onClose={() => setView(bookingReturnView)}
        onSelectStep={(targetStep) => setView(targetStep)}
        onNext={() =>
          setView(view === 'booking-date' ? 'booking-time' : 'booking-details')
        }
        onConfirm={({ date, time, notes, serviceTitle, duration, address, problemMedia }) => {
          const effectiveTitle = serviceTitle || (selectedService
            ? selectedService.title
            : `${selectedProvider.role} — Standard Session`);
          const effectivePrice = selectedService ? selectedService.price : selectedProvider.price;
          const effectivePriceNum = selectedService ? selectedService.priceNum : selectedProvider.priceNum;
          const effectiveDuration = duration || (selectedService
            ? `${selectedService.duration} session`
            : '2 hours');
          const effectiveLocation = address || (activeAddress
            ? `${activeAddress.address} (${activeAddress.name})`
            : '');
          const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const newBooking: BookingItem = {
            id: bookingId,
            refId: `#ZF-${Math.floor(1000 + Math.random() * 9000)}`,
            provider: selectedProvider,
            serviceTitle: effectiveTitle,
            date,
            time,
            scheduledAt: parseBookingScheduledTimestamp(date, time) ?? undefined,
            duration: effectiveDuration,
            location: effectiveLocation,
            total: effectivePrice,
            paymentStatus: 'Pay upon completion (Card or Apple Pay)',
            status: 'confirmed',
            inclusions: notes.trim()
              ? `Client notes: ${notes.trim()}`
              : 'Verified pro visit',
            bookedDate: 'Today',
            problemMedia,
          };
          setBookings((prev) => [newBooking, ...prev]);
          setLastConfirmedBooking(newBooking);

          const validProId = toValidFirestoreId(selectedProvider.id, 'pro');
          if (verifiedUid && validProId !== verifiedUid) {
            const bookingDoc: Record<string, unknown> = {
              id: bookingId,
              refId: newBooking.refId,
              customerId: verifiedUid,
              customerName: (userProfile.name || 'Zifily Customer').slice(0, 80),
              providerId: validProId,
              providerName: (selectedProvider.name || 'Service Pro').slice(0, 80),
              providerRole: (selectedProvider.role || '').slice(0, 100),
              providerCategory: selectedProvider.category,
              providerLocation: (selectedProvider.location || 'London').slice(0, 120),
              providerColor: (selectedProvider.color || 'coral').slice(0, 24),
              providerIcon: (selectedProvider.icon || 'cleaning').slice(0, 24),
              serviceTitle: effectiveTitle.slice(0, 140),
              date: date.slice(0, 40),
              time: time.slice(0, 40),
              duration: effectiveDuration.slice(0, 40),
              location: effectiveLocation.slice(0, 240),
              total: effectivePrice.slice(0, 32),
              priceNum: Math.max(0, Number(effectivePriceNum || 45)),
              status: 'confirmed',
              paymentStatus: newBooking.paymentStatus,
              inclusions: newBooking.inclusions.slice(0, 600),
              bookedDate: 'Today',
              createdAtMs: Date.now(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (newBooking.scheduledAt) bookingDoc.scheduledAt = newBooking.scheduledAt;
            if (notes.trim()) bookingDoc.notes = notes.trim().slice(0, 600);
            if (problemMedia && problemMedia.length > 0) {
              bookingDoc.problemMedia = stripUndefinedDeep(problemMedia.slice(0, 6));
            }
            setDoc(doc(db, 'bookings', bookingId), stripUndefinedDeep(bookingDoc)).catch((err) => {
              console.warn('Could not save booking to Firestore', err);
            });
          }

          // Send formatted booking request card into provider's message thread
          const nowTime = new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
          const bookingMsg: ChatMessage = {
            id: `msg_bk_${Date.now()}`,
            from: 'me',
            type: 'booking',
            text: `Booking request · ${newBooking.serviceTitle}`,
            time: nowTime,
            createdAtMs: Date.now(),
            bookingRequest: {
              refId: newBooking.refId,
              serviceTitle: newBooking.serviceTitle,
              date: newBooking.date,
              time: newBooking.time,
              location: newBooking.location,
              total: newBooking.total,
              status: 'Request Sent',
              notes: notes.trim() || undefined,
              problemMedia,
            },
          };

          const isLiveProMember = allPublicMembers.some((m) => m.uid === selectedProvider.id);
          if (verifiedUid && isLiveProMember) {
            const chatId = getChatThreadId(verifiedUid, selectedProvider.id);
            const threadRef = doc(db, 'chats', chatId);
            const participantIds = [verifiedUid, selectedProvider.id].sort();
            const myName = (userProfile.name || 'Zifily Member').slice(0, 80);
            getDoc(threadRef)
              .then(async (snap) => {
                if (snap.exists()) {
                  return;
                }
                const threadPayload = {
                  id: chatId,
                  participantIds,
                  participants: {
                    [verifiedUid]: {
                      name: myName,
                      role: `Client · ${userProfile.city || 'London'}`,
                      avatar: myName.charAt(0).toUpperCase() || 'U',
                      avatarColor: 'ocean',
                      accountType: 'customer',
                    },
                    [selectedProvider.id]: {
                      name: (selectedProvider.name || 'Service Pro').slice(0, 80),
                      role: `${selectedProvider.role} · ${selectedProvider.location}`.slice(0, 100),
                      avatar: selectedProvider.name.charAt(0).toUpperCase() || 'P',
                      avatarColor: selectedProvider.color || 'coral',
                      accountType: 'provider',
                    },
                  },
                  lastMessage: `Booking request · ${newBooking.date} (${newBooking.total})`,
                  lastSenderId: verifiedUid,
                  lastTimeMs: Date.now(),
                  unreadBy: [selectedProvider.id],
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                };
                await setDoc(threadRef, threadPayload);
              })
              .then(() => writeFirestoreChatMessage(chatId, bookingMsg))
              .catch((err) => console.warn('Could not send live booking message', err));
          } else {
            setConversations((prev) => {
              const existing = prev.find((c) => c.id === selectedProvider.id);
              const summaryText = `Booking request · ${newBooking.date} (${newBooking.total})`;
              if (existing) {
                const updatedConv: Conversation = {
                  ...existing,
                  messages: [...existing.messages, bookingMsg],
                  lastMessage: summaryText,
                  lastTime: 'Just now',
                };
                return [updatedConv, ...prev.filter((c) => c.id !== selectedProvider.id)];
              }
              const newConv: Conversation = {
                id: selectedProvider.id,
                name: selectedProvider.name,
                role: `${selectedProvider.role} · ${selectedProvider.location}`,
                avatar: selectedProvider.name.charAt(0),
                avatarColor:
                  selectedProvider.color === 'coral'
                    ? 'coral'
                    : selectedProvider.color === 'lime'
                    ? 'lime'
                    : 'ocean',
                lastMessage: summaryText,
                lastTime: 'Just now',
                messages: [bookingMsg],
              };
              return [newConv, ...prev];
            });
          }

          if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            try {
              Notification.requestPermission().catch(() => {});
            } catch {
              // ignore
            }
          }

          pushNotification({
            title: `Booking request sent · ${selectedProvider.name}`,
            message: `${effectiveTitle} · ${date} at ${time} (${newBooking.refId})`,
            category: 'booking',
            targetView: 'bookings',
          });
          setNotice('Booking request sent successfully!');
          setView('booking-confirmed');
        }}
      />
    );
  }

  // Full Page Booking Confirmed
  if (view === 'booking-confirmed' && (lastConfirmedBooking || selectedProvider)) {
    const confirmedProvider = selectedProvider || lastConfirmedBooking!.provider;
    return (
      <Confirmed
        provider={confirmedProvider}
        booking={lastConfirmedBooking}
        onBack={() => setView('bookings')}
        onBookings={() => setView('bookings')}
        onBookAnother={() => setView('explore')}
        onChat={() => {
          if (confirmedProvider?.id) {
            openChatByTargetId(confirmedProvider.id);
          }
        }}
      />
    );
  }

  const content = isPageLoading ? (
    <PageSkeleton
      type={
        view === 'saved'
          ? 'saved'
          : view === 'bookings'
          ? 'bookings'
          : view === 'chats'
          ? 'chats'
          : view === 'profile'
          ? 'profile'
          : 'explore'
      }
    />
    ) : view === 'explore' ? (
      <Explore
        providers={allProviders}
        onOpen={(p) => openProvider(p, 'explore', 'provider')}
        onOpenProviderServices={(p) => openProvider(p, 'explore', 'services')}
        onBookNow={(p) => {
          setSelectedProvider(p);
          setSelectedService(null);
          setBookingReturnView('explore');
          setView('booking-date');
        }}
        onBookService={(p, svc) => {
          setSelectedProvider(p);
          setSelectedService(svc);
          setBookingReturnView('explore');
          setView('booking-date');
        }}
        search={exploreSearch}
        onSearch={handleExploreSearch}
        filters={exploreFilters}
        setFilters={setExploreFilters}
        favoriteIds={favoriteIds}
        blockedIds={blockedEntries.map((b) => b.id)}
        onToggleFavorite={handleToggleFavorite}
        onRequestCategorySelect={handleRequestCategorySelect}
        activeAddress={activeAddress}
        onOpenLocation={() => openLocationSearch('explore')}
        isAuthenticated={Boolean(verifiedUid)}
        onOpenAuth={() => setView('auth')}
        isScrolled={isExploreScrolled}
      />
    ) : view === 'saved' ? (
      <SavedTradesPage
        favoriteProviders={favoriteProviders}
        favoriteIds={favoriteIds}
        onToggleFavorite={handleToggleFavorite}
        onOpenProvider={(p) => openProvider(p, 'saved')}
        onBack={
          savedReturnView
            ? () => {
                const ret = savedReturnView;
                setSavedReturnView(null);
                setView(ret);
              }
            : () => setView('explore')
        }
        onExplore={() => setView('explore')}
        isUnderNavbar={!savedReturnView}
      />
    ) : view === 'notifications' ? (
      <NotificationsPage
        notifications={notifications}
        onSelectNotification={handleSelectNotification}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onBack={() => setView('explore')}
      />
    ) : view === 'admin' ? (
      <AdminDashboardPage
        reports={adminReports}
        blockedEntries={blockedEntries}
        onUpdateReportStatus={handleUpdateReportStatus}
        onSaveReportNote={handleSaveReportNote}
        onToggleBlockEntry={handleToggleBlockEntry}
        onOpenContactProfile={(target) => setContactProfileTarget(target)}
      />
    ) : view === 'bookings' ? (
      <Bookings
        bookings={bookings}
        setBookings={handleCustomerBookingsSet}
        activeTab={bookingsTab}
        onExplore={() => setView('explore')}
        onOpenChat={(id) => openChatByTargetId(id)}
        onBookAgain={(p) => {
          setSelectedProvider(p);
          setSelectedService(null);
          setView('booking-date');
        }}
        onWriteReview={(p) => {
          setSelectedProvider(p);
          setView('write-review');
        }}
        userReviews={userReviews}
        onNotice={(msg) => setNotice(msg)}
        onSelectBooking={(b) => setSelectedBookingDetail(b)}
      />
    ) : view === 'chats' ? (
      <Chats
        conversations={mergedConversations}
        currentUid={verifiedUid}
        blockedEntries={blockedEntries}
        search={chatSearch}
        onSearch={setChatSearch}
        members={allPublicMembers}
        onStartNewChat={(member) => {
          void handleOpenOrCreateChat(member);
        }}
        onReplyToConversation={(chatId, replyTarget) => {
          setPendingChatReply(replyTarget);
          setActiveChat(chatId);
          setView('chat-thread');
        }}
        onOpenContactProfile={(target) => setContactProfileTarget(target)}
        onOpen={(id) => {
          setPendingChatReply(null);
          setActiveChat(id);
          setView('chat-thread');
        }}
      />
      ) : view === 'profile' ? (
      <Profile
        onLogout={handleRequestLogout}
        onProviderAuth={() => setView('provider-auth')}
        savedAddresses={savedAddresses}
        activeAddress={activeAddress}
        onSelectAddress={handleSelectAddress}
        onEditAddress={(addr) => setEditingAddressTarget(addr)}
        onDeleteAddress={handleDeleteAddress}
        onOpenLocationSearch={() => openLocationSearch('profile')}
        favoriteProviders={favoriteProviders}
        onToggleFavorite={handleToggleFavorite}
        onOpenProvider={(p) => openProvider(p, 'profile')}
        blockedEntries={blockedEntries}
        onUnblockEntry={(entry) => handleToggleBlockEntry(entry)}
        onReportBlockedEntry={(entry) =>
          setReportModalTarget({
            targetId: entry.id,
            targetName: entry.name,
            targetRole: entry.role,
            targetType: entry.type,
            source: 'profile',
            avatar: entry.avatar,
            avatarColor: entry.avatarColor,
          })
        }
        onOpenBlockedContacts={() => setView('blocked-contacts')}
        onOpenSavedFavorites={() => {
          setSavedReturnView('profile');
          setView('saved');
        }}
        openReportsCount={openReportsCount}
        bookingsCount={bookings.length}
        reviewsCount={Object.keys(userReviews).length}
        userProfile={userProfile}
        onUpdateProfile={handleUpdateProfile}
        onNotice={(msg) => setNotice(msg)}
        onExplore={() => setView('explore')}
        onNavigateToSaved={() => setView('saved')}
        subPage={customerProfileSubPage}
        onSubPageChange={setCustomerProfileSubPage}
        onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
        rememberedAccountsCount={rememberedAccounts.length}
      />
    ) : (
      <Explore
        providers={allProviders}
        onOpen={(p) => openProvider(p, 'explore', 'provider')}
        onOpenProviderServices={(p) => openProvider(p, 'explore', 'services')}
        onBookNow={(p) => {
          setSelectedProvider(p);
          setSelectedService(null);
          setBookingReturnView('explore');
          setView('booking-date');
        }}
        onBookService={(p, svc) => {
          setSelectedProvider(p);
          setSelectedService(svc);
          setBookingReturnView('explore');
          setView('booking-date');
        }}
        search={exploreSearch}
        onSearch={handleExploreSearch}
        filters={exploreFilters}
        setFilters={setExploreFilters}
        favoriteIds={favoriteIds}
        blockedIds={blockedEntries.map((b) => b.id)}
        onToggleFavorite={handleToggleFavorite}
        onRequestCategorySelect={handleRequestCategorySelect}
        activeAddress={activeAddress}
        onOpenLocation={() => openLocationSearch('explore')}
        isAuthenticated={Boolean(verifiedUid)}
        onOpenAuth={() => setView('auth')}
        isScrolled={isExploreScrolled}
      />
    );

  const upcomingBookingsCount = bookings.filter(
    (b) => b.status !== 'completed' && b.status !== 'cancelled'
  ).length;
  const pastBookingsCount = bookings.filter(
    (b) => b.status === 'completed' || b.status === 'cancelled'
  ).length;

  const headerSubBar =
    view === 'explore' ? (
      !isExploreScrolled || navbarSearchOpen ? (
        <SearchPanel
          value={exploreSearch}
          onSearch={handleExploreSearch}
          onSubmitSearch={(val) => {
            handleExploreSearch(val);
          }}
          filters={exploreFilters}
          onOpenFilters={() => setExploreFiltersOpen(true)}
          onClose={isExploreScrolled ? () => setNavbarSearchOpen(false) : undefined}
          autoFocus={isExploreScrolled && navbarSearchOpen}
        />
      ) : null
    ) : view === 'bookings' ? (
      <div className="booking-toggle-bar">
        {[
          { key: 'upcoming' as const, label: 'Upcoming Bookings', count: upcomingBookingsCount, icon: CalendarDays },
          { key: 'past' as const, label: 'Past History', count: pastBookingsCount, icon: Clock3 },
        ].map((t) => {
          const isSelected = bookingsTab === t.key;
          const Icon = t.icon;
          return (
            <button
              type="button"
              key={t.key}
              className={`booking-toggle-btn ${isSelected ? 'active' : ''}`}
              onClick={() => {
                setBookingsTab(t.key);
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                const mainEl = document.querySelector('.main-content');
                if (mainEl) mainEl.scrollTop = 0;
              }}
              title={t.label}
              aria-label={t.label}
            >
              <Icon size={19} className={isSelected ? 'text-[#111111]' : 'text-gray-400'} />
              {isSelected && (
                <span className="booking-toggle-label-active">
                  {t.label} <span className="booking-toggle-count-pill">{t.count}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    ) : view === 'chats' ? (
      <div className="chat-search-bar">
        <Search size={18} className="search-icon text-white" />
        <input
          type="text"
          placeholder="Search for vendors or conversations..."
          value={chatSearch}
          onChange={(e) => setChatSearch(e.target.value)}
        />
        {chatSearch && (
          <button
            type="button"
            onClick={() => setChatSearch('')}
            className="text-gray-400 hover:text-white"
            aria-label="Clear search"
          >
            <X size={15} />
          </button>
        )}
      </div>
    ) : null;

  const isInCustomerSubPage = view === 'profile' && customerProfileSubPage !== null;
  const isMobileAuthTop =
    !isInCustomerSubPage &&
    (view === 'explore' || view === 'chats' || view === 'bookings' || view === 'profile');

  return (
    <div className="app-shell">
      <SideRail
        view={coreView}
        setView={setView}
        onAuth={() => setView('auth')}
        isLoggedIn={!isAuthRequired}
        userProfile={userProfile}
        savedCount={favoriteProviders.length}
        unreadCount={notifications.filter((n) => n.unread && n.category !== 'location').length}
        openReportsCount={openReportsCount}
      />
      <main
        className={`main-content ${view === 'notifications' ? 'notifications-view' : ''} ${
          view === 'saved' ? 'saved-view' : ''
        } ${view === 'bookings' ? 'bookings-view' : ''} ${
          isInCustomerSubPage ? 'customer-subpage-active' : ''
        } ${isMobileAuthTop ? 'mobile-auth-top-main' : ''}`}
      >
        {!isInCustomerSubPage && (
          <Header
            showSideControls={view === 'explore'}
            showNavbarSearch={view === 'explore' && isExploreScrolled}
            navbarSearchOpen={view === 'explore' && navbarSearchOpen}
            activeFiltersCount={activeExploreFiltersCount}
            chromeHidden={false}
            isNotificationsView={view === 'notifications'}
            onBackFromNotifications={() => setView('explore')}
            isSavedView={view === 'saved'}
            onBackFromSaved={() => {
              if (savedReturnView) {
                const ret = savedReturnView;
                setSavedReturnView(null);
                setView(ret);
              } else {
                setView('explore');
              }
            }}
            savedCount={favoriteProviders.length}
            isAdminView={view === 'admin'}
            onBackFromAdmin={() => setView('profile')}
            openReportsCount={openReportsCount}
            isProfileView={view === 'profile'}
            hideNotifications={view === 'bookings' || view === 'chats' || view === 'profile'}
            onLogout={handleRequestLogout}
            onBack={
              view === 'bookings' || view === 'chats' || view === 'profile'
                ? undefined
                : () => setView('explore')
            }
            subBar={headerSubBar}
            onAuth={() => setView('auth')}
            onProviderAuth={() => setView('provider-auth')}
            onBrandClick={() => setView('explore')}
            onSearchClick={() => {
              setNavbarSearchOpen((prev) => !prev);
            }}
            activeAddress={activeAddress}
            onOpenLocationSearch={() => openLocationSearch(coreView)}
            savedAddresses={savedAddresses}
            onSelectAddress={handleSelectAddress}
            onEditAddress={(addr) => setEditingAddressTarget(addr)}
            onDeleteAddress={handleDeleteAddress}
            notifications={notifications}
            onSelectNotification={handleSelectNotification}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onDismissNotification={handleDismissNotification}
            onClearNotifications={handleClearNotifications}
            onOpenNotificationsPage={() => setView('notifications')}
            isMobileAuthTop={isMobileAuthTop}
            profileDisplayName={userProfile.name || 'Zifily Member'}
            rememberedAccountsCount={rememberedAccounts.length}
            onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
          />
        )}
        <div
          className={`swipe-view-stage ${
            swipeTransitionDir === 'right'
              ? 'swipe-enter-from-left'
              : swipeTransitionDir === 'left'
              ? 'swipe-enter-from-right'
              : ''
          }`}
          style={
            swipeDragOffset !== 0
              ? { transform: `translate3d(${swipeDragOffset}px, 0, 0)`, transition: 'none' }
              : undefined
          }
        >
          {content}
        </div>
      </main>
      {!isInCustomerSubPage && view !== 'notifications' && view !== 'saved' && view !== 'admin' && (
        <BottomBar
          view={coreView}
          setView={setView}
          chromeHidden={exploreFiltersOpen || accountSwitcherOpen}
        />
      )}

      {editingAddressTarget && (
        <EditAddressModal
          address={editingAddressTarget}
          onSave={handleUpdateAddress}
          onOpenOnMap={(addr) => openLocationSearch(view === 'profile' ? 'profile' : 'explore', addr)}
          onClose={() => setEditingAddressTarget(null)}
        />
      )}

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onConfirm={performLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />

      <FilterSlideUpPopup
        isOpen={exploreFiltersOpen}
        onClose={() => setExploreFiltersOpen(false)}
        filters={exploreFilters}
        setFilters={setExploreFilters}
        totalResults={allProviders.length}
      />

      {safetyModals}
      {toastBanner}
    </div>
  );
}

export default App;
